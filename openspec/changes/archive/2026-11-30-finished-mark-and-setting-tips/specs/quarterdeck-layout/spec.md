## ADDED Requirements

### Requirement: Finished mark
WHEN an agent (a second mate or a worker) is gone and the state of its last status line is `done` or `ready`, the pane SHALL draw `✓` for it in place of `✖`. An agent is gone WHEN its busy-state says `event=session-end` or its tmux window is no longer listed (the test of the stopped mark). The mark SHALL be one terminal column wide and SHALL take the `idle` colour of the preset. IF the agent is gone and its last status line is any other state (`failed`, `cancelled`, `working`, `paused`, `blocked`, `needs-decision`, `resolved`), or it has no status line, THEN the pane SHALL draw `✖` as before. WHILE the window of the agent is listed and its busy-state does not say `session-end`, a last line of `done` SHALL NOT change the mark. The mod SHALL take these facts only from the status log, the busy-state record and the window list that the feed already reads. A finished agent SHALL NOT stop a deck from collapsing, and WHERE the cap mode picks workers, a finished worker SHALL rank after an idle one. WHILE the collapse rule of a short pane applies, a finished worker SHALL NOT take an active slot and SHALL collapse with the idle workers (see collapse-inactive-workers).

#### Scenario: Done and window closed
- **WHEN** a worker's last status line is `done [at=...]: ready in branch x` and its tmux window is gone
- **THEN** its mark is `✓` in the idle colour, not `✖`

#### Scenario: Done and session ended
- **WHEN** a worker's last status line is `ready` and its busy-state says `event=session-end`
- **THEN** its mark is `✓`

#### Scenario: Gone with no done line
- **WHEN** a worker's window is gone and its last status line is `working`, or it has no status line
- **THEN** its mark is `✖`

#### Scenario: Failed and gone
- **WHEN** a worker's window is gone and its last status line is `failed` or `cancelled`
- **THEN** its mark is `✖`

#### Scenario: Done again after work
- **WHEN** a worker's window is gone and its status log reads `done`, then `working`
- **THEN** its mark is `✖`, because the last line decides

#### Scenario: Done with the window open
- **WHEN** a worker's last status line is `done` and its window is listed
- **THEN** its mark is `○` (or `●` while its busy-state is busy), never `✓`

#### Scenario: Finished mate
- **WHEN** a second mate's last status line is `done` and its window is gone
- **THEN** its mark is `✓`

#### Scenario: Deck collapse
- **WHEN** a deck has no message in the last 10 minutes and its only unusual agent is a finished worker
- **THEN** the deck is drawn as one line

## MODIFIED Requirements

### Requirement: State marks and colors
Every mark SHALL be one terminal column wide. The mod SHALL use: `⎈` for firstmate, `●` for working, `○` for idle, `◆` for waiting for your answer, `✖` for stopped, `✓` for finished, `▼` for an instruction, `▲` for a report. In the default colour preset these are green, gray, yellow, red, gray (the idle colour), blue (`#87afff`) and green, and the lane is thin gray. The header legend `▼ instruction ▲ report` SHALL be drawn in the colours of the instruction and report marks of the active preset (the `▼` and `instruction` in the instruction colour, the `▲` and `report` in the report colour), so it explains the log arrows and the colours of the flight dots.

#### Scenario: Header legend
- **WHEN** the pane draws in the `default` preset
- **THEN** `▼ instruction` is drawn in blue and `▲ report` in green, and in `monochrome` both are shades of gray

#### Scenario: Waiting second mate
- **WHEN** a second mate has an open decision for the captain
- **THEN** its station mark is a `◆`, yellow in the default preset

### Requirement: State of each agent
The mod SHALL derive the mark of each agent (firstmate excepted) from its own records and never from the sparse status log alone. The activity SHALL come from `state/<id>.busy-state`, one line `v1 gen=<token> seq=<n> state=busy|idle|unknown source=<token> event=<token> ts=<epoch>`, read in every home like the other state files, with no process and no write: `state=busy` is working, `state=idle` is idle, and `event=session-end` or a missing tmux window is stopped. IF the file is missing, empty, unreadable, deleted, or its state is `unknown`, or the record is one that firstmate's own reader calls unknown (not exactly one line, an unknown field, a token with a character outside `A-Za-z0-9._-`, a `seq` or `ts` that is no number, a `state` other than busy, idle or unknown, or a `gen` that differs from the `busy_gen` of the agent's meta), THEN the mod SHALL take the activity from the last status line (`working`, `paused` and `resolved` are working, every other line is idle). The mark `◆` SHALL mean an open `needs-decision` or a pending permission prompt, and nothing else. A permission prompt is the marker `state/<id>.inbox.attention` (see quarterdeck-feed) with a numeric `at` that is not older than the last activity of the agent (the newest of the `ts` of a valid busy-state record and the last status line time, and 0 when the agent has neither). A marker is not older when its `at` equals that time. WHERE the last status line is `done`, `failed` or `cancelled`, the mod SHALL ignore the marker, and it SHALL treat an `at` that is no safe integer as no time. The row text drops the lead `Claude needs your permission` (and ` to use `) and cuts the message at 200 characters, so the row reads `permission: Bash`, or `permission` when nothing is left. A stopped agent SHALL show `✖` also with a fresh marker. The row of a prompt SHALL show the age of the marker and the text `permission: <message>`, and an open `needs-decision` SHALL keep its own text. For a decision: a `blocked` line is work for the firstmate and SHALL NOT open a decision, a keyless `needs-decision` has the key `default`, a `resolved` line closes its key, and a `done`, `failed` or `cancelled` line closes every open key of that agent. The one mark SHALL follow the order stopped or finished (see Finished mark), waiting, working, idle. A busy agent with an open decision SHALL show `◆` only. A second mate SHALL show its own state and SHALL NOT take the `◆` of a worker. WHERE `state/firstmate.busy-state` exists and is valid, the firstmate row SHALL take its state from it (busy is working, idle is idle) and otherwise from the recency of the newest message.

#### Scenario: Done closes the decisions
- **WHEN** a worker's log holds an old `blocked` line and an open `needs-decision`, and its last line is `done`
- **THEN** its mark is `○` (or `●` while its busy-state is busy), never `◆`

#### Scenario: A mate does not copy its worker's question
- **WHEN** a worker has an open `needs-decision` and its second mate is idle, then busy on a steer
- **THEN** the worker shows `◆` and the second mate shows `○`, then `●`

#### Scenario: Deleted record
- **WHEN** firstmate deletes the busy-state of a retired worker whose last status line is `done`
- **THEN** the worker shows `○` at the next refresh, not the last value of the record

#### Scenario: Busy with a question
- **WHEN** a worker has an open `needs-decision` and its busy-state says `busy`
- **THEN** its mark is `◆`

#### Scenario: Permission prompt
- **WHEN** a worker is busy, has no open decision, and its marker is newer than its busy-state `ts`
- **THEN** its mark is `◆` and its row reads `permission` (with `: <message>` when the message names a tool)

#### Scenario: Stopped with a marker
- **WHEN** an agent has a fresh marker and its busy-state says `session-end`, or its tmux window is gone
- **THEN** its mark is `✖`

#### Scenario: Marker and decision
- **WHEN** an agent has an open `needs-decision` and a fresh marker
- **THEN** its mark is `◆` and its row keeps the text of the decision

#### Scenario: Stale marker
- **WHEN** the marker is older than the busy-state `ts` of the agent
- **THEN** the marker is ignored and the mark follows the busy-state
