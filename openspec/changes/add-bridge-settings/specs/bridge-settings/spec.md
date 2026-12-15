## ADDED Requirements

### Requirement: Settings choices and defaults
The server SHALL know exactly these settings and choices, as strings:

| Setting | Choices | Default |
|---|---|---|
| `preset` | `default`, `high-contrast`, `colour-blind`, `monochrome` | `default` |
| `time` | `relative`, `clock`, `dynamic` | `dynamic` |
| `box` | `3`, `4`, `5`, `6`, `8`, `10`, `12`, `15` | `5` |
| `blink` | `off`, `1s`, `2s`, `3s`, `5s` | `2s` |
| `speed` | `250`, `500`, `1000` | `500` |
| `style` | `reverse`, `pulse`, `bold`, `dim` | `pulse` |
| `refresh` | `1s`, `2s`, `5s`, `10s` | `2s` |
| `mode` | `collapse`, `cap` | `collapse` |

The names and defaults SHALL follow the Quarterdeck pane. WHILE nothing is stored for a setting, the server SHALL answer its default.

#### Scenario: Nothing stored
- **WHEN** the database holds no setting
- **THEN** `GET /api/settings` answers the defaults of the table

#### Scenario: Stored value no longer valid
- **WHEN** the database holds a value that is not a listed choice for its key, or a key that is not a setting
- **THEN** the server answers the default for that setting and ignores the unknown key

### Requirement: Settings store
The server SHALL keep the settings in a SQLite database file `bridge.db` in its own data folder, and SHALL reach the file only through the Prisma client. The data folder SHALL be `data` of the app, or the folder that `BRIDGE_DATA_DIR` names. IF the data folder is inside a configured firstmate home, THEN the server SHALL refuse to start, because a home is read-only to Bridge. The schema SHALL come from committed migrations that the start command applies before the server runs. The store SHALL write one update in one transaction, so an update stores all of its keys or none. Stored settings SHALL survive a restart and SHALL be shared by every tab and every device. The database file SHALL be the only file that the server writes.

#### Scenario: Survives a restart
- **WHEN** a setting is stored and the server restarts with the same data folder
- **THEN** the server answers the stored value

#### Scenario: Data folder in a home
- **WHEN** the data folder is a folder inside a configured firstmate home
- **THEN** the server does not start and the error says that the data folder must be outside every firstmate home

#### Scenario: Atomic update
- **WHEN** an update holds three keys and the store fails on the second
- **THEN** none of the three keys changes

### Requirement: Settings API
The server SHALL answer `GET /api/settings` with `{ envId, settings }` and all settings. The server SHALL accept `PUT /api/settings` with a JSON object that holds any subset of the settings, and SHALL answer 200 with `{ envId, settings }` and all settings after the update. The server SHALL check the whole body before it stores anything. IF the body is not a JSON object, or is an array, or has a key that is not a setting, or has a value that is not a listed choice of its key, THEN the server SHALL answer 400 with `{ error }` that names the key and the allowed choices, and SHALL store nothing. The server SHALL NOT convert a value: the number `5` SHALL be refused where the string `"5"` is the choice. Both routes SHALL sit behind the identity gate.

#### Scenario: Valid update
- **WHEN** a client sends `{"refresh": "10s", "box": "8", "mode": "cap"}`
- **THEN** the answer is 200 with all settings, the three values changed and the others unchanged, and the database holds them

#### Scenario: Unknown key
- **WHEN** a client sends `{"colour": "red"}`
- **THEN** the answer is 400 with an error that names `colour`, and nothing is stored

#### Scenario: Value outside the choices
- **WHEN** a client sends `{"refresh": "3s"}`
- **THEN** the answer is 400 with an error that lists `1s, 2s, 5s, 10s`, and nothing is stored

#### Scenario: Number for a string
- **WHEN** a client sends `{"box": 5}`
- **THEN** the answer is 400 and nothing is stored

#### Scenario: One bad key refuses all
- **WHEN** a client sends `{"refresh": "5s", "box": "7"}`
- **THEN** the answer is 400 and `refresh` is unchanged

#### Scenario: Body is no JSON
- **WHEN** a client sends a body that is not JSON
- **THEN** the answer is 400 and nothing is stored

#### Scenario: No login
- **WHEN** a request with no allowlisted login asks `GET /api/settings` or `PUT /api/settings`
- **THEN** the server answers 403 and stores nothing

### Requirement: Settings broadcast
The server SHALL answer `GET /api/settings/stream` as server-sent events. The first event SHALL be named `settings` and SHALL carry `{ envId, settings }` of the current settings. After each stored change, the server SHALL send one `settings` event with all settings to every connected client, in the order of the stored changes. The server SHALL hold the settings in memory, loaded once at start, and SHALL write each change through the store first. IF the store fails, THEN the server SHALL change nothing in memory and SHALL send no event.

#### Scenario: Current settings first
- **WHEN** a client opens the settings stream
- **THEN** the first event is `settings` with all current settings

#### Scenario: Change reaches every client
- **WHEN** one client stores `{"preset": "monochrome"}` while two clients listen
- **THEN** both clients receive a `settings` event with `preset` set to `monochrome`

#### Scenario: Failed write
- **WHEN** the store fails on an update
- **THEN** the settings in memory stay as they were and no client receives an event

### Requirement: Refresh drives the poll
The `refresh` setting SHALL set the interval of the crew poll: `1s` gives 1000 ms, `2s` gives 2000 ms, `5s` gives 5000 ms and `10s` gives 10000 ms. The feed SHALL ask for the interval before it starts each timer, so a changed `refresh` SHALL apply from the next poll, with no restart. WHILE no setting is stored, the interval SHALL be 2000 ms.

#### Scenario: Mapping
- **WHEN** `refresh` is `1s`, `2s`, `5s` and `10s` in turn
- **THEN** the interval is 1000, 2000, 5000 and 10000 ms

#### Scenario: Change applies at the next poll
- **WHEN** a client stores `{"refresh": "10s"}` while a stream is open
- **THEN** the poll after the one in progress waits 10 seconds

#### Scenario: Default
- **WHEN** no refresh setting is stored
- **THEN** the poll interval is 2 seconds

### Requirement: Settings page
The web part SHALL offer a Settings page at the URL hash `#/settings` and a link between it and the crew page. The page SHALL show one row for each setting, with every choice of that setting and a mark on the stored choice. WHEN the user picks a choice, the page SHALL send a `PUT /api/settings` with that one key at once. WHEN the server answers 200, the page SHALL show the answer as the stored settings. IF the server refuses the save or the request fails, THEN the page SHALL show an error message and SHALL keep the settings it held. The page SHALL take every other tab and device to the new settings through the settings stream, and SHALL open a new stream 3 seconds after the browser gives up on one. WHILE the first load has not answered, the page SHALL use the defaults of the table.

#### Scenario: Rows and choices
- **WHEN** the Settings page is shown
- **THEN** it has a row for each of the eight settings, each with all its choices, and the stored choice is marked

#### Scenario: Pick a choice
- **WHEN** the user picks `10s` for `refresh`
- **THEN** the page sends `{"refresh": "10s"}`, and after the 200 answer it shows `10s` as stored

#### Scenario: Refused save
- **WHEN** the server answers 400 to a save
- **THEN** the page shows an error and the stored choice does not change

#### Scenario: Other tab
- **WHEN** a second tab stores a change while this page listens
- **THEN** this page shows the changed settings with no reload

#### Scenario: Defaults before the load
- **WHEN** the first load of the settings has not answered
- **THEN** the page draws with the defaults of the table

### Requirement: Settings applied by the crew page
The crew page SHALL apply the stored `time` setting as the time format of the message times, and SHALL apply the stored `mode` setting to the quiet workers. The page SHALL NOT keep its own time format or collapse option. The server stores, validates and broadcasts every setting. This capability fixes no effect of `preset`, `box`, `blink`, `speed` and `style` on the page.

#### Scenario: Time setting
- **WHEN** the stored `time` is `clock`
- **THEN** the message times of the crew page show the clock text

#### Scenario: Mode collapse
- **WHEN** the stored `mode` is `collapse`
- **THEN** the idle and finished workers of a deck sit behind one `+N idle/done` text

#### Scenario: Mode cap
- **WHEN** the stored `mode` is `cap`
- **THEN** the crew page shows every worker of a deck and no count text
