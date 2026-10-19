# quarterdeck-layout Specification

## Purpose
Draw the quarterdeck in 50 columns and wider: station line, names, state marks, identity colour, worker order, deck collapse and worker cap.
## Requirements
### Requirement: Quarterdeck layout in 50 columns and wider
The pane SHALL draw the firstmate station at the top and one deck per registered second mate, stacked below it. Each second mate SHALL have its own vertical lane from firstmate, and the lanes SHALL run side by side with no shared spine. Each lane SHALL turn right with a rounded corner at its second mate's line and SHALL reach a junction `┬` (left, right and down), and the line SHALL go on right with `─` into the station. The `┬` joins the lane to the worker lines below it. WHEN the deck draws no worker line, the junction SHALL be a plain `─`. Each deck SHALL hold its second mate's station and one station for each worker of that second mate. A worker line SHALL start with `├─` (the last one `└─`) under the `┬` and its text SHALL start one column right of the mate text. The quarterdeck SHALL ask for 50 columns at open and SHALL draw to the body width the host reports, from a minimum of 24 columns with no upper limit. No line SHALL be wider than the body width, and no text beside the lanes SHALL be wider than the body width less the gutter. The extra width of a wide pane SHALL go to text only: the last report of a crew line and the text of a log row grow to fill the line, a name stays cut at 16 characters, and the lane gutter does not change.

#### Scenario: Current crew
- **WHEN** the crew is firstmate, 3 second mates and 5 workers
- **THEN** the pane shows 1 firstmate station and 3 decks with 1, 2 and 2 worker stations

#### Scenario: Lanes of three second mates
- **WHEN** the crew is firstmate and 3 second mates, the first with 2 workers, the second with 1 and the third with none
- **THEN** the lane gutter reads `│││`, `││╰─┬─`, `││  ├─`, `││  └─`, `│╰──┬─`, `│   └─` and `╰─────` (the third mate has no worker, so its junction is a plain `─`), and the first mate owns the right-most lane

#### Scenario: Many second mates
- **WHEN** the lane gutter (n + 4 columns for n second mates) would leave fewer than 12 columns for a line (more than 34 mates at 50 columns)
- **THEN** the pane SHALL draw the mate and worker lines with no lanes and no flights, and SHALL NOT draw a line wider than the pane

#### Scenario: Host gives a narrower body
- **WHEN** the host reports a pane body narrower than 50 columns
- **THEN** the pane SHALL draw every line to that width, cut by display width, and SHALL NOT let the host wrap or cut a line

#### Scenario: Host gives a wider body
- **WHEN** the host reports a pane body of 140 columns
- **THEN** the pane SHALL draw the messages rule and the log text to 140 columns, the last report of a crew line SHALL grow to the end of the line, and the lanes and the flights SHALL be the same as at 50 columns

#### Scenario: Unknown worker parent
- **IF** a worker record names no known home
- **THEN** the mod SHALL leave that worker out and SHALL NOT fail the drawing

### Requirement: Station line content
Each station SHALL be one line with, in order: the state mark, the short name, the age since the last report, and as much of the last report as the line holds (the extra width of a wide pane goes to this text).

#### Scenario: Station line
- **WHEN** gamma-mate is working, last reported 1 minute ago with "draft is up"
- **THEN** its station reads `● gamma-mate  1m  draft is up` with `●` in green

### Requirement: Short names
WHEN an agent name is longer than 16 characters, the mod SHALL cut it to 15 characters and add `…`. The mod SHALL NOT remove any prefix.

#### Scenario: Long worker name
- **WHEN** the worker id is `sample-endpoint-deadline-check`
- **THEN** the station shows `sample-endpoint…`

#### Scenario: Short worker name
- **WHEN** the worker id is `alpha-worker-1`
- **THEN** the station shows `alpha-worker-1`

### Requirement: State marks and colors
Every mark SHALL be one terminal column wide. The mod SHALL use: `⎈` for firstmate, `●` for working, `○` for idle, `◆` for waiting for your answer, `✖` for stopped, `▼` for an instruction, `▲` for a report. In the default colour preset these are green, gray, yellow, red, blue (`#87afff`) and green, and the lane is thin gray. The header legend `▼ instruction ▲ report` SHALL be drawn in the colours of the instruction and report marks of the active preset (the `▼` and `instruction` in the instruction colour, the `▲` and `report` in the report colour), so it explains the log arrows and the colours of the flight dots.

#### Scenario: Header legend
- **WHEN** the pane draws in the `default` preset
- **THEN** `▼ instruction` is drawn in blue and `▲ report` in green, and in `monochrome` both are shades of gray

#### Scenario: Waiting second mate
- **WHEN** a second mate has an open decision for the captain
- **THEN** its station mark is a `◆`, yellow in the default preset

### Requirement: Second mate identity colour
Each second mate SHALL have an identity colour, taken in the order of the decks from the palette of the active preset and repeated when the palette ends. The identity colour SHALL colour the second mate's name, its junction (the `┬` and the `─` into the station) and the branch lines of its workers (`├─`, `└─`), and nothing else. The lane from the firstmate SHALL stay in the lane colour, the state marks SHALL keep their state colours, and the message dots SHALL keep the instruction and report colours, also on a cell of an identity colour. The default palette SHALL be magenta `#d75fd7`, orange `#ff8700`, violet `#af87ff`, pink `#ff5f87` and tan `#d7af87`. Every preset SHALL define its own palette. The `colour-blind` palette SHALL hold no red-green pair, and the `monochrome` palette MAY be empty, so that a second mate keeps the plain colours.

#### Scenario: Three second mates
- **WHEN** the default preset draws 3 second mates
- **THEN** alpha-mate, beta-mate and gamma-mate are drawn in magenta, orange and violet, and so are their junctions and their workers' branch lines, while the lanes above the corners stay gray

#### Scenario: More mates than colours
- **WHEN** the default preset draws 6 second mates
- **THEN** the sixth takes the first colour of the palette again

#### Scenario: A dot on an identity cell
- **WHEN** a blue dot crosses the junction of a magenta second mate
- **THEN** the dot on that cell is blue, and its trail fades into the magenta, and the cell is magenta again after the trail has left

#### Scenario: Quiet deck
- **WHEN** a deck is collapsed to one line
- **THEN** the second mate name in that line keeps its identity colour, as when the deck is open

#### Scenario: Monochrome
- **WHEN** the `monochrome` preset draws second mates
- **THEN** no second mate has a colour of its own

### Requirement: Stable order of workers
The mod SHALL draw the workers of a deck in one order that does not change between polls: oldest dispatch first, then by id. The dispatch time SHALL be the epoch in the `spawn_gen` field of the worker's `state/<id>.meta` (`s<epoch>.<pid>.<n>`). A worker whose meta has no usable `spawn_gen` SHALL come after the workers that have one, ordered by id. The decks SHALL keep the order of the second-mate list. The order SHALL NOT depend on the order in which the files were read.

#### Scenario: Same workers, other read order
- **WHEN** the reader finishes the reads of the same workers in a different order on the next poll
- **THEN** the worker lines are in the same order as before

### Requirement: Deck collapse by default
WHILE a deck has no message in the last 10 minutes and none of its agents is waiting or stopped, the mod SHALL draw that deck as one line with its name and worker count. WHEN a message flies into the deck or one of its agents becomes waiting or stopped, the mod SHALL expand the deck.

#### Scenario: Quiet deck
- **WHEN** alpha-mate has had no message for 12 minutes and all its agents are idle
- **THEN** the deck shows as `alpha-mate ▸ 1 worker · quiet 12m`

### Requirement: Cap workers per deck option
WHERE the captain selects the cap mode, the mod SHALL show at most 2 worker stations per deck, choosing the waiting, stopped and working workers first, and one `+N more` line for the rest, and SHALL NOT collapse decks. The chosen workers SHALL be drawn in the stable order of the feed, so a change of state SHALL NOT move a worker.

#### Scenario: Deck with 4 workers in cap mode
- **WHEN** a deck has 4 idle workers and cap mode is on
- **THEN** the deck shows 2 worker stations and `+2 more`

### Requirement: State of each agent
The mod SHALL derive the mark of each agent (firstmate excepted) from its own records and never from the sparse status log alone. The activity SHALL come from `state/<id>.busy-state`, one line `v1 gen=<token> seq=<n> state=busy|idle|unknown source=<token> event=<token> ts=<epoch>`, read in every home like the other state files, with no process and no write: `state=busy` is working, `state=idle` is idle, and `event=session-end` or a missing tmux window is stopped. IF the file is missing, empty, unreadable, deleted, or its state is `unknown`, or the record is one that firstmate's own reader calls unknown (not exactly one line, an unknown field, a token with a character outside `A-Za-z0-9._-`, a `seq` or `ts` that is no number, a `state` other than busy, idle or unknown, or a `gen` that differs from the `busy_gen` of the agent's meta), THEN the mod SHALL take the activity from the last status line (`working`, `paused` and `resolved` are working, every other line is idle). The mark `◆` SHALL mean an open `needs-decision` or a pending permission prompt, and nothing else. A permission prompt is the marker `state/<id>.inbox.attention` (see quarterdeck-feed) with a numeric `at` that is not older than the last activity of the agent (the newest of the `ts` of a valid busy-state record and the last status line time, and 0 when the agent has neither). A marker is not older when its `at` equals that time. WHERE the last status line is `done`, `failed` or `cancelled`, the mod SHALL ignore the marker, and it SHALL treat an `at` that is no safe integer as no time. The row text drops the lead `Claude needs your permission` (and ` to use `) and cuts the message at 200 characters, so the row reads `permission: Bash`, or `permission` when nothing is left. A stopped agent SHALL show `✖` also with a fresh marker. The row of a prompt SHALL show the age of the marker and the text `permission: <message>`, and an open `needs-decision` SHALL keep its own text. For a decision: a `blocked` line is work for the firstmate and SHALL NOT open a decision, a keyless `needs-decision` has the key `default`, a `resolved` line closes its key, and a `done`, `failed` or `cancelled` line closes every open key of that agent. The one mark SHALL follow the order stopped, waiting, working, idle. A busy agent with an open decision SHALL show `◆` only. A second mate SHALL show its own state and SHALL NOT take the `◆` of a worker. WHERE `state/firstmate.busy-state` exists and is valid, the firstmate row SHALL take its state from it (busy is working, idle is idle) and otherwise from the recency of the newest message.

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

