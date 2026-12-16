## MODIFIED Requirements

### Requirement: Read-only record reader
The reader SHALL read only these records of a firstmate home and SHALL write none: `data/secondmates.md`, and in `state/` the `<id>.meta`, `<id>.status`, `<id>.busy-state` and `<id>.inbox.attention` files and the `*.msg` files of `<id>.inbox/` and `<id>.inbox/handled/`, and for a remote route the files of its mirror. The reader SHALL take a file system object that has `read` and `list` and no write method, and its module SHALL import no write function. The reader SHALL run `tmux list-windows` with a fixed argument list and no shell, with a 1.5 second timeout, to tell a gone agent from a live one. IF the configured home is not an absolute path, or its path has a `..` part, THEN the reader SHALL refuse it. A home that a local second-mate route names SHALL follow the same rule. A remote route SHALL be read only from its mirror, `state/remote-crew/<id>/` of the main home, and SHALL NOT cause any network request: the reader holds no network client and starts no process but `tmux`. In a mirror the reader SHALL read the same records under the mirror's own `state/`, and the mirror files `.source`, `.link`, `windows` and `.omitted`.

#### Scenario: Declared paths only
- **WHEN** the reader reads the fixture environment
- **THEN** every path it touches is one of the declared record paths

#### Scenario: Records stay unchanged
- **WHEN** the reader reads the fixture tree several times
- **THEN** the tree is byte-identical to its state before the first read

#### Scenario: Unsafe home
- **WHEN** a home is a relative path or holds a `..` part
- **THEN** the reader refuses it, reports `home` in the errors and returns no crew

#### Scenario: No second-mate list
- **WHEN** `data/secondmates.md` is missing
- **THEN** the reader reports `secondmates.md` in the errors and shows no crew, because the list is required

### Requirement: Crew structure
The model SHALL hold the firstmate, one deck for each second mate of the list and the messages. A deck SHALL hold its second mate and its workers. A worker SHALL be an agent of the second mate's home whose meta `kind` is `ship`, `scout` or `worker`. The model SHALL order workers by dispatch time, oldest first, then by id. The dispatch time SHALL be the epoch in the meta field `spawn_gen` (`s<epoch>.<pid>.<n>`), and a worker with none SHALL come last. A remote second mate SHALL be one deck built like a local one: the mate from the main home records and the workers from its mirror. A name longer than 16 characters SHALL be cut to 15 characters and `…`. The model SHALL carry the time of the last report and SHALL NOT carry an age text, so that an idle fleet gives identical payloads at every poll.

#### Scenario: Fleet shape
- **WHEN** the model is built from the fixture environment
- **THEN** it shows the firstmate, each second mate as a deck, and each worker under the deck of its home

#### Scenario: Stable worker order
- **WHEN** the meta map is read in another order at the next poll
- **THEN** the workers keep the order oldest dispatch first, then by id

#### Scenario: Remote second mate
- **WHEN** a route names a `host` and its mirror holds a worker record
- **THEN** the deck holds that worker and no request goes to the host

#### Scenario: No clock text
- **WHEN** the model is built twice from the same records at two different times
- **THEN** every deck and every station is equal in the two builds, and none holds an age text

## ADDED Requirements

### Requirement: Remote deck from the mirror home
WHERE a route in `data/secondmates.md` has `host:`, the reader SHALL read that deck from the mirror home `state/remote-crew/<id>/` of the main home, with the same closed list of records as a local deck home. The reader SHALL NOT make a network request for a remote deck.

#### Scenario: Remote mate with a mirror
- **WHEN** route delta-mate has `host: example-box` and `state/remote-crew/delta-mate/state/fix-login.meta` exists with `kind=ship`
- **THEN** the deck of delta-mate holds worker fix-login, built by the same rules as a worker of a local deck

#### Scenario: Remote mate without a mirror
- **WHEN** route delta-mate has `host:` and `state/remote-crew/delta-mate/` does not exist
- **THEN** the deck shows delta-mate from the main home records with no workers, and `errors` holds `delta-mate.remote-crew`

### Requirement: Mirror identity
IF the `.source` of a mirror is missing or does not equal `<id> <host> <home>` of its route, THEN the reader SHALL read no worker from that mirror and SHALL report `<id>.remote-crew` in `errors`. The reader SHALL read no other record of that mirror.

#### Scenario: Mirror from another host
- **WHEN** the route of delta-mate has `host: example-box` and its `.source` reads `delta-mate other-box /srv/fm/homes/delta`
- **THEN** the deck of delta-mate has no workers and `errors` holds `delta-mate.remote-crew`

### Requirement: Safe route ids
IF a route id is `.` or `..` or does not match `^[A-Za-z0-9][A-Za-z0-9._-]*$`, THEN the reader SHALL skip the route and SHALL report `<id>.route` in `errors`.
IF two routes have the same id, THEN the reader SHALL keep the first route and SHALL report `<id>.duplicate` in `errors`. The model SHALL build its decks from the same routes, so a skipped route has no deck.

#### Scenario: Dot-dot id
- **WHEN** `data/secondmates.md` holds a route with id `..` and `host: example-box`
- **THEN** the reader reads nothing under `state/remote-crew/..` and `errors` holds `...route`

#### Scenario: Duplicate id
- **WHEN** `data/secondmates.md` holds delta-mate as a local route and again as a remote route
- **THEN** the crew has one delta-mate deck, built from the first route, and `errors` holds `delta-mate.duplicate`

### Requirement: Remote liveness
WHERE a worker belongs to a remote deck, the model SHALL judge it gone by the `windows` file of its mirror, not by the local window list. IF the `windows` file is missing, THEN no worker of that deck SHALL count as gone. The mate of a remote deck SHALL NOT count as gone by the local window list. Its main-home meta holds `window=remote:<id>`, which is never a local window.

#### Scenario: Remote mate line
- **WHEN** the main-home meta of delta-mate holds `window=remote:delta-mate` and its last status line is `working`
- **THEN** delta-mate shows working, not stopped

#### Scenario: Remote worker window on the remote host
- **WHEN** worker fix-login of delta-mate has `window=fm-remote:w3` and the mirror `windows` lists `fm-remote:w3`
- **THEN** fix-login is not gone, although the local window list does not hold `fm-remote:w3`

### Requirement: Omitted records
WHEN the `.omitted` file of a mirror lists a record path, the reader SHALL report `<worker>.<suffix>` in `errors`. The worker SHALL keep its last known state. The reader SHALL ignore a line of `.omitted` that is not a record path of the closed list.

#### Scenario: Status over the limit
- **WHEN** `.omitted` of delta-mate lists `state/fix-login.status`
- **THEN** `errors` holds `fix-login.status`

### Requirement: Remote link state
The model SHALL give each remote deck a link state from its `.link` file: `live`, or `lost` with a time and a reason. WHILE `.link` reads `lost`, or reads `live` with an epoch more than 120 seconds old, the deck SHALL have link state `lost`. IF `.link` is missing or does not parse, THEN the deck SHALL have link state `lost` with reason `no link record`. A live record that has gone silent SHALL have the reason `no update`.

#### Scenario: Live link
- **WHEN** `.link` of delta-mate reads `live <now − 30 s>`
- **THEN** the deck of delta-mate has link state `live`

#### Scenario: Silent link
- **WHEN** `.link` of delta-mate reads `live <now − 200 s>`
- **THEN** the deck of delta-mate has link state `lost` with the time of that record, so the page reads an age of 3m

#### Scenario: Deleted link record
- **WHEN** `.link` of delta-mate read well once and is deleted
- **THEN** the deck of delta-mate has link state `lost` with reason `no link record`

### Requirement: Link state carries no age
The model SHALL carry the time of the last event or of the loss and SHALL NOT carry an age text, so that the payload changes only when the link state changes.

#### Scenario: Time passes
- **WHEN** the model is built twice from the same records, 1 second apart, and the link is live both times
- **THEN** the two crews are equal
