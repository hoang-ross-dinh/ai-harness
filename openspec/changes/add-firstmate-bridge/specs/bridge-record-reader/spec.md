## ADDED Requirements

### Requirement: Read-only record reader
The reader SHALL read only these records of a firstmate home and SHALL write none: `data/secondmates.md`, and in `state/` the `<id>.meta`, `<id>.status`, `<id>.busy-state` and `<id>.inbox.attention` files and the `*.msg` files of `<id>.inbox/` and `<id>.inbox/handled/`. The reader SHALL take a file system object that has `read` and `list` and no write method, and its module SHALL import no write function. The reader SHALL run `tmux list-windows` with a fixed argument list and no shell, with a 1.5 second timeout, to tell a gone agent from a live one. IF the configured home is not an absolute path, or its path has a `..` part, THEN the reader SHALL refuse it. A home that a second-mate route names SHALL follow the same rule, and a remote route SHALL NOT be read.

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

### Requirement: Unreadable records keep the last state
The reader SHALL keep the last good text of every path it read. WHEN a record that exists fails to read, the reader SHALL use its last good text and SHALL list the record in `errors` as `<id>.<suffix>`, sorted. WHEN the record reads again, the reader SHALL stop listing it. A record that is not there SHALL NOT count as an error. WHEN the permission marker fails to read, the reader SHALL drop its last text, because a stale marker misleads more than a missed one. WHEN a busy-state record or a permission marker is deleted, the reader SHALL clear its last text. WHEN the second-mate list can no longer be read, or every `- ` line of it fails to parse, the reader SHALL keep the last good list.

#### Scenario: A failing status log
- **WHEN** the status log of a worker read well once and then fails to read
- **THEN** the worker keeps its last known state and `errors` lists `<id>.status`

#### Scenario: The record reads again
- **WHEN** that status log reads well at the next poll
- **THEN** `errors` no longer lists it

#### Scenario: Never read
- **WHEN** a record fails to read and was never read before
- **THEN** `errors` lists it and the agent shows without that record

#### Scenario: Failing permission marker
- **WHEN** the permission marker of an agent read well once and then fails to read
- **THEN** the agent no longer waits for that permission and `errors` lists the marker

#### Scenario: Missing optional record
- **WHEN** an agent has no busy-state record, no marker and no inbox
- **THEN** `errors` lists none of them

### Requirement: Crew structure
The model SHALL hold the firstmate, one deck for each local second mate of the list and the messages. A deck SHALL hold its second mate and its workers. A worker SHALL be an agent of the second mate's home whose meta `kind` is `ship`, `scout` or `worker`. The model SHALL order workers by dispatch time, oldest first, then by id. The dispatch time SHALL be the epoch in the meta field `spawn_gen` (`s<epoch>.<pid>.<n>`), and a worker with none SHALL come last. A remote second mate SHALL be one deck with no workers, the state `idle` and the last text `remote, not shown`. A name longer than 16 characters SHALL be cut to 15 characters and `…`. The model SHALL carry the time of the last report and SHALL NOT carry an age text, so that an idle fleet gives identical payloads at every poll.

#### Scenario: Fleet shape
- **WHEN** the model is built from the fixture environment
- **THEN** it shows the firstmate, each second mate as a deck, and each worker under the deck of its home

#### Scenario: Stable worker order
- **WHEN** the meta map is read in another order at the next poll
- **THEN** the workers keep the order oldest dispatch first, then by id

#### Scenario: Remote second mate
- **WHEN** a route names a `host`
- **THEN** the deck is one line with the last text `remote, not shown`, and its home is not read

#### Scenario: No clock text
- **WHEN** the model is built twice from the same records at two different times
- **THEN** every deck and every station is equal in the two builds, and none holds an age text

### Requirement: Agent state marks
The model SHALL give each agent one state, chosen in this order. An agent SHALL be gone WHEN its busy-state record is a session end, or WHEN its meta names a window that the tmux window list does not hold. WHEN the window list is unknown, the model SHALL count no agent as gone. A gone agent SHALL be `finished` WHEN the last status line that is not main-written has the state `done` or `ready`, and `stopped` otherwise. A live agent SHALL be `waiting` WHEN it has an open decision or a current permission marker. Any other live agent SHALL be `working` or `idle`. The busy-state record SHALL decide between them. WHEN no busy-state record applies, the last status line SHALL decide: `working`, `paused` or `resolved` mean `working`, any other line or none means `idle`. A busy-state record applies only WHEN it is exactly one line of the form `v1 gen=<token> seq=<n> state=<busy|idle|unknown> source=<token> event=<token> ts=<epoch>`, and its `gen` equals the `busy_gen` of the agent's meta, WHEN the meta has one.

#### Scenario: Unexpected stop
- **WHEN** the window of an agent is gone and its last status line is `working`
- **THEN** its state is `stopped`

#### Scenario: Finished
- **WHEN** the window of an agent is gone and its last status line is `done`, or `ready`
- **THEN** its state is `finished`

#### Scenario: Window list unknown
- **WHEN** the tmux window list cannot be read
- **THEN** no agent is stopped or finished because of its window

#### Scenario: Busy-state over status log
- **WHEN** the busy-state record says `idle` and the last status line is `working`
- **THEN** the state is `idle`

#### Scenario: Status log fallback
- **WHEN** an agent has no busy-state record
- **THEN** the last status line decides, and a final `working` line gives `working`

#### Scenario: Record of another incarnation
- **WHEN** the `gen` of the busy-state record differs from the `busy_gen` of the meta
- **THEN** the record is ignored and the status log decides

#### Scenario: Session end
- **WHEN** the busy-state record carries the event `session-end`
- **THEN** the agent counts as gone

### Requirement: Open decisions
The model SHALL treat a status line with the state `needs-decision` as an open decision, keyed by its `[key=<slug>]` tag, or by `default` when it has none. A `resolved` line SHALL close the decision of its own key, and a keyless `resolved` line SHALL close only `default`. A line with the state `done`, `failed` or `cancelled` SHALL close every decision. A `blocked` line SHALL NOT open a decision, because it is work for the firstmate. An agent with an open decision SHALL be `waiting` with the reason `decision`.

#### Scenario: Same key closes
- **WHEN** a `needs-decision [key=a]` line is followed by `resolved [key=a]`
- **THEN** the agent is not waiting

#### Scenario: Another key does not close
- **WHEN** a `needs-decision [key=a]` line is followed by `resolved [key=b]`
- **THEN** the agent is waiting with the reason `decision`

#### Scenario: Blocked is not a decision
- **WHEN** the status log holds a `blocked` line and no `needs-decision` line
- **THEN** the agent is not waiting

### Requirement: Stale permission marker
The model SHALL read the permission marker `state/<id>.inbox.attention` as the lines `at=<epoch>` and `message=<one line>`. A marker SHALL count as a current permission prompt only WHEN it has a numeric `at`, WHEN its `at` is not older than the last activity of the agent, and WHEN the last status line is not `done`, `failed` or `cancelled`. The last activity SHALL be the newest of the busy-state record time and the status line times. A current marker SHALL make the agent `waiting` with the reason `permission`, and its last text SHALL be `permission` followed by `: <tool>` WHEN the message names a tool. The model SHALL cut the message to 200 characters and remove the leading `Claude needs your permission` and `to use`, and the text `permission needed` SHALL give no tool.

#### Scenario: Current marker
- **WHEN** the marker is newer than the last activity of a live agent
- **THEN** the agent is `waiting` with the reason `permission`

#### Scenario: Older marker
- **WHEN** the agent reported or became busy after the time in the marker
- **THEN** the marker is ignored

#### Scenario: Marker after a final line
- **WHEN** the last status line is `done`, `failed` or `cancelled`
- **THEN** the marker is ignored

#### Scenario: Tool name
- **WHEN** the marker message reads `Claude needs your permission to use Bash`
- **THEN** the last text is `permission: Bash`

### Requirement: Main-written lines are no agent messages
The model SHALL NOT count a status line that the main firstmate wrote as a message, as the last text, as the activity or as the finished test of the agent. A status line SHALL count as main-written WHEN its state is `captain-held`, WHEN its state is `resolved` and its text starts with `answered:` or `pending-reply-resolved:`, or WHEN its state is `blocked` or `resolved` and its key starts with `pending-reply-` or `paused-overdue-`. A main-written `resolved` line SHALL still close its decision key.

#### Scenario: One keyed answer
- **WHEN** the firstmate answers an open decision, so the inbox gets the answer and the status log gets `resolved [key=default]: answered: ...`
- **THEN** the model holds one message, from the firstmate down to the agent, and none from the agent up

#### Scenario: Last text skips the main line
- **WHEN** the newest line is a main-written `resolved` line and the line before it is a `working` report
- **THEN** the last text and its time are those of the `working` report

#### Scenario: Look-alike from the agent
- **WHEN** an agent writes a `blocked` line with the key `other`
- **THEN** the model counts it as a message from the agent

### Requirement: Messages
The model SHALL build one message from each status line that has an `at` time, from the agent up to the owner of its home (`firstmate` for a second mate, the second mate for a worker). The model SHALL build one message from each inbox message that has an `at` time, from the owner down to the agent. A message SHALL hold an id, the time, the sender, the receiver, their roles (`fm`, `sm` or `w`), the direction (`down` or `up`) and the first line of its text. A message that is in `handled/` SHALL count once, under the id it had in the inbox. The model SHALL list messages newest first and SHALL keep at most 15 of them. The deck SHALL carry the time of the newest message that names its second mate or one of its workers.

#### Scenario: Directions
- **WHEN** a worker writes a status line and its second mate sends it a steer
- **THEN** the report is `up`, from the worker to the second mate, and the steer is `down`, from the second mate to the worker

#### Scenario: Handled steer
- **WHEN** a steer moves from the inbox to `handled/`
- **THEN** the model holds one message for it, with the same id as before the move

#### Scenario: First line only
- **WHEN** an inbox message body has several lines
- **THEN** the message text is the first line of the body

#### Scenario: Cap
- **WHEN** the records hold more than 15 stamped messages
- **THEN** the model keeps the 15 newest

### Requirement: Firstmate state
The firstmate SHALL be `working` WHEN its busy-state record says `busy`, and `idle` WHEN it says `idle`. WHEN no busy-state record applies, the firstmate SHALL be `working` while its newest message is under 2 minutes old, and `idle` otherwise.

#### Scenario: Busy-state record
- **WHEN** the busy-state record of the firstmate says `busy` and its newest message is an hour old
- **THEN** the firstmate is `working`

#### Scenario: Recent message
- **WHEN** the firstmate has no busy-state record and its newest message is 30 seconds old
- **THEN** the firstmate is `working`

### Requirement: Collapse of quiet workers
WHERE the collapse setting is on, the crew view SHALL hide the workers whose state is `idle` or `finished` and SHALL show their count on one line `+N idle/done` under the deck. The view SHALL keep every worker that is `working`, `waiting` or `stopped`, because the captain must see them. WHERE the collapse setting is off, the view SHALL show every worker and no count line. This requirement fixes the rule, not the layout.

#### Scenario: Collapse on
- **WHEN** a deck has one working worker, one idle worker and one finished worker, and collapse is on
- **THEN** the deck shows the working worker and the line `+2 idle/done`

#### Scenario: Collapse off
- **WHEN** the same deck is shown with collapse off
- **THEN** the deck shows all three workers and no count line

#### Scenario: Nothing quiet
- **WHEN** no worker of a deck is `idle` or `finished`
- **THEN** the deck shows no count line, with collapse on or off
