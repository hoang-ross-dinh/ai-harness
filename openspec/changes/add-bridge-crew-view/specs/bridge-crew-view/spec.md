## ADDED Requirements

### Requirement: Crew from the stream
The view SHALL load the crew once with `GET /api/crew` and SHALL then take every `crew` event of `GET /api/crew/stream` as the whole crew state. The view SHALL replace what it holds with each event and SHALL NOT merge events. The view SHALL ignore an event whose data is not valid JSON and SHALL keep what it holds. WHEN the load fails, the view SHALL show an error message only while it holds no crew.

#### Scenario: Whole state replaces
- **WHEN** a `crew` event arrives with a crew that differs from the one the view holds
- **THEN** the view shows the crew of the event and nothing of the earlier crew

#### Scenario: Garbled event
- **WHEN** an event holds data that is not valid JSON
- **THEN** the view keeps the crew it holds

#### Scenario: Load fails first
- **WHEN** the first load fails and no event has arrived
- **THEN** the view shows a message that the crew could not be loaded

#### Scenario: Load pending
- **WHEN** the first load has not ended
- **THEN** the view shows a loading indicator and no crew

### Requirement: Connection state
The view SHALL show the state of the stream as `connecting`, `live` or `reconnecting`. The state SHALL be `connecting` before the first event, `live` after an event, and `reconnecting` after an error of the stream. WHILE the browser retries a dropped stream, the view SHALL keep the crew it holds. WHEN the browser gives up on the stream, the view SHALL open a new stream after 3 seconds. WHEN the first event of a new stream arrives, the view SHALL replace what it holds with it.

#### Scenario: Stream drops and returns
- **WHEN** the stream drops, the crew changes and the browser reconnects
- **THEN** the view shows `reconnecting` while it holds the old crew, and then `live` with the crew of the first new event

#### Scenario: Browser gave up
- **WHEN** the browser closes the stream and does not retry
- **THEN** the view opens a new stream after 3 seconds

#### Scenario: Page closed
- **WHEN** the view stops
- **THEN** it closes the stream and opens no new one

### Requirement: No crew read yet
WHEN the payload holds no crew, the view SHALL show the text `No record has been read yet.` and no crew map and no messages box.

#### Scenario: Empty payload
- **WHEN** the payload holds `crew: null`
- **THEN** the view shows that no record has been read yet

### Requirement: Crew shown from the model
The view SHALL show the firstmate, each second mate as a deck and each worker under the deck of its home, in the order of the payload. Each agent SHALL show its state mark, its name, the age of its last report and the text of its last report. The view SHALL show the state, the reason and the last text that the payload holds and SHALL NOT compute them again. The full last text and the full id SHALL stay available to the user when the shown text is cut. WHEN the payload lists unreadable records, the view SHALL show the crew that the payload holds, with the last known state of those records.

#### Scenario: Fleet shape
- **WHEN** the payload holds a firstmate, two decks and three workers
- **THEN** the view shows the firstmate, both decks, and each worker under its own deck

#### Scenario: Stale permission marker
- **WHEN** the payload shows an agent as `working` because the model ignored an older permission marker
- **THEN** the view shows that agent as working and shows no permission text

#### Scenario: Current permission marker
- **WHEN** the payload shows an agent as `waiting` with the last text `permission: Bash`
- **THEN** the view shows the waiting mark and that text

#### Scenario: Missing time
- **WHEN** an agent has no time of last report
- **THEN** the view shows no age for that agent

### Requirement: State marks and legend
The view SHALL mark each state with a glyph and a label: `working` as `●`, `idle` as `○`, `waiting` as `◆` with the label `waiting for your answer`, `stopped` as `✖` and `finished` as `✓` with the label `finished (done, gone)`. The firstmate SHALL show the mark `⎈`. An unknown state SHALL show the mark of `idle`. The view SHALL show a legend that lists every mark, the firstmate mark, `▼` for an instruction and `▲` for a report, each with its meaning.

#### Scenario: Marks of the states
- **WHEN** the crew holds one agent in each state
- **THEN** each agent shows the glyph of its state

#### Scenario: Unknown state
- **WHEN** an agent holds a state that the view does not know
- **THEN** it shows the mark of `idle`

#### Scenario: Legend complete
- **WHEN** the view is shown
- **THEN** the legend lists every glyph that the map and the messages box use

### Requirement: Quiet workers collapse
WHERE the collapse rule is on, the view SHALL hide the workers whose state is `idle` or `finished` and SHALL show their count as `+N idle/done` under their deck. The view SHALL keep every worker that is `working`, `waiting` or `stopped`. WHERE the collapse rule is off, the view SHALL show every worker and no count. This requirement fixes the rule, not the layout. Where the rule is switched on or off is not part of this requirement.

#### Scenario: Collapse on
- **WHEN** a deck has one working worker, one idle worker and one finished worker, and collapse is on
- **THEN** the deck shows the working worker and the text `+2 idle/done`

#### Scenario: Collapse off
- **WHEN** the same deck is shown with collapse off
- **THEN** the deck shows all three workers and no count text

#### Scenario: Nothing quiet
- **WHEN** no worker of a deck is `idle` or `finished`
- **THEN** the deck shows no count text, with collapse on or off

### Requirement: Messages box
The view SHALL show the newest messages of the payload, newest first, 5 rows by default. Each row SHALL show the time, the direction, the sender and receiver, and the text of the message. The direction SHALL be `▼` for a message that goes down to an agent and `▲` for a report that goes up. The full text SHALL stay available WHEN the shown text is cut. WHEN the payload holds no message, the view SHALL show the text `no messages`.

#### Scenario: Newest five
- **WHEN** the payload holds 12 messages and no other row count is set
- **THEN** the view shows the 5 newest, newest first

#### Scenario: Directions
- **WHEN** the payload holds one steer down to a worker and one report up from it
- **THEN** the steer shows `▼` and the report shows `▲`

#### Scenario: No message
- **WHEN** the payload holds no message
- **THEN** the view shows `no messages`

### Requirement: Time formats
The view SHALL support the time formats `relative`, `clock` and `dynamic`, with `dynamic` as the default, and SHALL apply the format in force to the time of each message. `relative` SHALL show `now` under 10 seconds, then `45s`, `12m`, `2h40m` or `2d`, and SHALL cap the days at 99. `clock` SHALL show `10:42` for a time on the current day and `17 Oct 10:42` for another day, in the local time of the browser and with English month names. `dynamic` SHALL show the relative text under 3 hours of age and the clock text from 3 hours. A time in the future SHALL count as age 0. A missing or invalid time SHALL show `--:--`. The age of each agent in the crew map SHALL always show the relative text. The age text SHALL advance every 2 seconds.

#### Scenario: Relative
- **WHEN** the time is 12 minutes old and the format is `relative`
- **THEN** the text is `12m`

#### Scenario: Clock
- **WHEN** the format is `clock` and the time is on the current day
- **THEN** the text is the hour and minute only

#### Scenario: Dynamic switch
- **WHEN** the format is `dynamic` and the time is 2 hours old, and then 3 hours old
- **THEN** the text is relative at 2 hours and the clock at 3 hours

#### Scenario: Missing time
- **WHEN** the time is missing or not a number
- **THEN** the text is `--:--`

### Requirement: View is read-only
The view SHALL send only read requests: one `GET /api/crew` and one event stream. The view SHALL NOT offer a control that writes a firstmate record, sends a message to an agent or changes a tmux window.

#### Scenario: Requests of a page session
- **WHEN** a page session loads, listens and closes
- **THEN** every request it sent is a `GET`
