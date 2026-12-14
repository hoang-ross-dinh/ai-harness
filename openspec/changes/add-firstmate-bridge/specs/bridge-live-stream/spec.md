## ADDED Requirements

### Requirement: Crew snapshot
The server SHALL answer `GET /api/crew` with one JSON object `{ envId, crew, errors }`. `crew` SHALL be the crew model, or null until a first read has shown something. `errors` SHALL list the records that could not be read, as `<id>.<suffix>`. WHEN no client listens, the server SHALL read the records before it answers, because nothing keeps the payload fresh. WHEN a client listens, the server SHALL answer with the payload it holds.

#### Scenario: One request
- **WHEN** a client asks `GET /api/crew` and no stream is open
- **THEN** the server reads the records and answers the current payload

#### Scenario: Same payload as the stream
- **WHEN** a client asks `GET /api/crew` and a stream is open with no change since
- **THEN** the answer equals the payload of the last event of the stream

### Requirement: First event
The server SHALL answer `GET /api/crew/stream` as server-sent events. The first event SHALL be named `crew`, SHALL carry the current payload as JSON in `data` and SHALL be sent before any other event. The server SHALL send the first event even WHEN the read that made it ran while the client was connecting. WHEN the client has left before the first read ends, the server SHALL release the subscription.

#### Scenario: Current crew first
- **WHEN** a client opens the stream
- **THEN** the first event is `crew` and its data is `{ envId, crew, errors }` of the current records

#### Scenario: Client leaves early
- **WHEN** a client opens the stream and closes it before the first read ends
- **THEN** the server holds no listener for that client afterwards

### Requirement: Change-only pushes
The server SHALL read the records at the refresh interval while at least one client listens, and SHALL send a `crew` event to every client only WHEN the payload, compared as JSON text, differs from the last payload it sent. An unchanged fleet SHALL send no event, however many polls pass. Only one read SHALL run at a time: a poll that starts while a read runs SHALL join that read. WHEN the last client leaves, the server SHALL stop the timer. WHEN a client arrives after an idle period, the server SHALL read again before the first event. The timer SHALL NOT keep the process alive.

#### Scenario: Idle fleet
- **WHEN** a client is connected and the records do not change for ten polls
- **THEN** the client receives the first event and no other

#### Scenario: A record changes
- **WHEN** a status log gains a line while two clients are connected
- **THEN** both clients receive one `crew` event with the new payload

#### Scenario: Overlapping polls
- **WHEN** a poll starts while a slow read is still running
- **THEN** the two polls share that one read

#### Scenario: Last client leaves
- **WHEN** the last client closes its stream
- **THEN** the server reads no more records until a client arrives

### Requirement: Unreadable record keeps the last state
WHEN a record cannot be read, the payload SHALL keep the last known state of its agent and SHALL list the record in `errors`. WHEN the home becomes unreadable, so that a read shows nothing, the payload SHALL keep the last crew and SHALL list the errors. WHEN a read throws, the payload SHALL keep the last crew and SHALL list `read` in `errors`. The server SHALL NOT end the stream for a failed read.

#### Scenario: A record fails
- **WHEN** one status log fails to read at a poll
- **THEN** the next event shows the agent as before and lists the record in `errors`

#### Scenario: The home fails
- **WHEN** the home cannot be read at a poll
- **THEN** the next event keeps the last crew and lists the errors

#### Scenario: The read throws
- **WHEN** the read of a poll throws
- **THEN** the payload keeps the last crew, `errors` is `["read"]` and the stream stays open

### Requirement: Whole-state events and reconnect
Each `crew` event SHALL carry the whole crew state, not a change. The server SHALL keep no event id and no replay buffer. A client that reconnects SHALL replace what it holds with the first event of the new stream. The web part SHALL write each event into its cache, SHALL ignore a garbled event and keep its cache, SHALL keep the reconnect of the browser while the source retries, and SHALL open a new source when the browser gave up.

#### Scenario: Reconnect
- **WHEN** the stream drops and the client reconnects after the crew changed
- **THEN** the first event of the new stream holds the current crew and the client replaces its state with it

#### Scenario: Garbled event
- **WHEN** an event holds data that is not valid JSON
- **THEN** the client keeps the state it holds

#### Scenario: Browser gave up
- **WHEN** the source is closed by the browser and not retried
- **THEN** the client opens a new source
