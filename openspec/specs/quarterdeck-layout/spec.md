# quarterdeck-layout Specification

## Purpose
Draw the quarterdeck in 50 columns and wider: station line, names, state marks, identity colour, worker order, deck collapse and worker cap.
## Requirements
### Requirement: Quarterdeck layout in 50 columns and wider
The pane SHALL draw the firstmate station at the top and one deck per registered second mate, stacked below it. Each second mate SHALL have its own vertical lane from firstmate, and the lanes SHALL run side by side with no shared spine. Each lane SHALL turn right with a rounded corner at its second mate's line and SHALL reach a junction `┬` (left, right and down), and the line SHALL go on right with `─` into the station. The `┬` joins the lane to the worker lines below it. WHEN the deck draws no worker line, the junction SHALL be a plain `─`. Each deck SHALL hold its second mate's station and one station for each worker of that second mate. A worker line SHALL start with `├─` (the last one `└─`) under the `┬` and its text SHALL start one column right of the mate text. The quarterdeck SHALL ask for 50 columns at open and SHALL draw to the body width the host reports, from a minimum of 24 columns with no upper limit. No line SHALL be wider than the body width, and no text beside the lanes SHALL be wider than the body width less the gutter. The extra width of a wide pane SHALL go to text only: the last report of the firstmate line, the report lines of the second mates and the workers, and the text of a log row grow to fill the line, a name stays cut at 16 characters, and the lane gutter does not change.

#### Scenario: Current crew
- **WHEN** the crew is firstmate, 3 second mates and 5 workers
- **THEN** the pane shows 1 firstmate station and 3 decks with 1, 2 and 2 worker stations

#### Scenario: Lanes of three second mates
- **WHEN** the crew is firstmate and 3 second mates with no reports, the first with 2 workers, the second with 1 and the third with none
- **THEN** the lane gutter reads `│││` three times (the gap, see Gap under the firstmate line), then `││╰─┬─`, `││  ├─`, `││  └─`, `│╰──┬─`, `│   └─` and `╰─────` (the third mate has no worker, so its junction is a plain `─`), and the first mate owns the right-most lane

#### Scenario: Many second mates
- **WHEN** the lane gutter (n + 4 columns for n second mates) would leave fewer than 12 columns for a line (more than 34 mates at 50 columns)
- **THEN** the pane SHALL draw the mate and worker lines with no lanes and no flights, and SHALL NOT draw a line wider than the pane

#### Scenario: Host gives a narrower body
- **WHEN** the host reports a pane body narrower than 50 columns
- **THEN** the pane SHALL draw every line to that width, cut by display width, and SHALL NOT let the host wrap or cut a line

#### Scenario: Host gives a wider body
- **WHEN** the host reports a pane body of 140 columns
- **THEN** the pane SHALL draw the messages rule and the log text to 140 columns, the last report of the firstmate line SHALL grow to the end of the line, the report line of a second mate or a worker SHALL show more of its report, and the lanes and the flights SHALL be the same as at 50 columns

#### Scenario: Unknown worker parent
- **IF** a worker record names no known home
- **THEN** the mod SHALL leave that worker out and SHALL NOT fail the drawing

### Requirement: Station line content
The firstmate station SHALL be one line with, in order: the state mark, the short name, the age since the last report and as much of the last report as the line holds (the extra width of a wide pane goes to this text). A second mate line and a worker line SHALL hold the mark, the name and the age, and the report SHALL be on the line under it (see Second mate report line and Worker report line).

#### Scenario: Firstmate station line
- **WHEN** firstmate is working, last reported 1 minute ago with "draft is up"
- **THEN** its station reads `⎈ firstmate  1m  draft is up` with the report on the same line

#### Scenario: Second mate station line
- **WHEN** gamma-mate is working, last reported 1 minute ago with "draft is up"
- **THEN** its station reads `● gamma-mate  1m` with `●` in green and the report is on the line under it

#### Scenario: Worker station line
- **WHEN** a worker is working, last reported 1 minute ago with "draft is up"
- **THEN** its station reads `● <name>  1m` and the report is on the line under it

### Requirement: Short names
WHEN an agent name is longer than 16 characters, the mod SHALL cut it to 15 characters and add `…`. The mod SHALL NOT remove any prefix.

#### Scenario: Long worker name
- **WHEN** the worker id is `sample-endpoint-deadline-check`
- **THEN** the station shows `sample-endpoint…`

#### Scenario: Short worker name
- **WHEN** the worker id is `alpha-worker-1`
- **THEN** the station shows `alpha-worker-1`

### Requirement: State marks and colors
Every mark SHALL be one terminal column wide. The mod SHALL use: `⎈` for firstmate, `●` for working, `○` for idle, `◆` for waiting for your answer, `✖` for stopped, `✓` for finished, `▼` for an instruction, `▲` for a report. In the default colour preset these are green, gray, yellow, red, gray (the idle colour), blue (`#87afff`) and green, and the lane is thin gray. The header legend `▼ instruction ▲ report` SHALL be drawn in the colours of the instruction and report marks of the active preset (the `▼` and `instruction` in the instruction colour, the `▲` and `report` in the report colour), so it explains the log arrows and the colours of the flight dots.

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

### Requirement: Messages box docked to the bottom edge
The pane SHALL draw the messages box (the rule `── messages ───` and the message rows under it) at a fixed height of N message rows and the rule (N + 1 rows), docked to the bottom edge of the pane, WHERE N is the Box setting (3 to 15, default 5, the rule is extra). WHILE the pane is docked, the pane SHALL take its height from the rows the host gives it (`scroll.bodyRows`). An inline pane has no such height and SHALL draw no blank row. WHEN the pane opens, the mod SHALL ask the host for 30 body rows, which the dock ignores. WHILE the pane holds the header, the firstmate line, the whole agents map and the box, the pane SHALL draw blank rows between the map and the box, so the box stays on the same rows when agents come and go. The box SHALL hold the newest messages first, one row each, and SHALL leave a row blank when there is no message for it. WHEN the host gives no row count, the pane SHALL draw the map and the box of N + 1 rows with no blank row between them.

#### Scenario: Tall pane
- **WHEN** the pane is 40 rows tall, N is 5 (a box of 6 rows) and the map is 9 rows
- **THEN** the pane draws the 9 rows of the map, 25 blank rows and the box in rows 35 to 40

#### Scenario: Agents come and go
- **WHEN** a worker joins a deck and the pane height is the same
- **THEN** the box rows do not move and one blank row less sits above the box (two for a worker with a report, which takes two rows)

#### Scenario: Fewer messages than rows
- **WHEN** N is 5 and 2 messages exist
- **THEN** the rule and the 2 messages are drawn, then 3 blank rows, and the box is still 6 rows

#### Scenario: No messages
- **WHEN** no message exists
- **THEN** the box draws the rule and `no messages yet`, and is still N + 1 rows

### Requirement: Map cut with a count line
WHEN the pane is too short for the header, the firstmate line, the whole map and the box of N + 1 rows, the pane SHALL keep the N + 1 rows of the box, SHALL drop the lowest lines of the map and SHALL draw one `+N more` line in place of them, where N is the number of agents on the dropped lines. A mate or a worker counts 1, a collapsed deck counts its mate and its workers, and the cap-mode `+k more` line counts k. WHEN any dropped agent waits for the captain, the line SHALL read `+N more, W ◆` with W the count of waiting agents and the `◆` in the waiting colour. WHERE the column is too narrow for the count, the line SHALL cut the count first and SHALL keep the `◆`. The line SHALL stand one column in, like the cap-mode line. The pane SHALL cut whole units only: a second mate and its report line go together, and a worker and its report line go together, and the pane SHALL keep the units in order, so the first unit that does not fit and every unit after it are dropped. The lane gutter SHALL keep its width, the lane of a hidden second mate SHALL run down to the `+N more` line, and a flight whose hop is not drawn SHALL NOT start. IF the pane is too short even for the header, the firstmate line, the `+N more` line and the box (fewer than N + 4 rows), THEN the box SHALL shrink toward 3 message rows and the rule and the map SHALL keep the header, the firstmate line and the `+N more` line. The layout SHALL have a floor of 7 rows (the header, the firstmate line, the `+N more` line and a box of 3 message rows and the rule): below 7 rows the pane SHALL be taller than the host gives it.

#### Scenario: Map does not fit
- **WHEN** the pane is 16 rows, N is 5 and the map is 14 rows with 12 agents
- **THEN** the pane draws the header, the firstmate line and the lines that fit in 10 rows less one, then `+N more` with N the agents on the dropped lines, then the box

#### Scenario: Hidden agent waits
- **WHEN** the line is cut and one dropped agent shows `◆`
- **THEN** the line reads `+4 more, 1 ◆` (for 4 dropped agents) and the `◆` is yellow in the default preset

#### Scenario: Mate report is cut with its line
- **WHEN** the line is cut and the next unit is a second mate with a report, which takes 2 rows, with 1 row left
- **THEN** the pane drops that mate, its report line and the rest of its deck, and counts the mate and its workers in the `+N more` line

#### Scenario: No waiting agent hidden
- **WHEN** the line is cut and no dropped agent waits
- **THEN** the line reads `+4 more` with no diamond and no count of waiting agents

#### Scenario: Pane shorter than the box
- **WHEN** the pane is 7 rows and N is 5
- **THEN** the box is the rule and 3 message rows (4 rows), and the map is the header, the firstmate line and the `+N more` line, with no lanes

#### Scenario: Whole map fits
- **WHEN** the map and the box fit the pane
- **THEN** no `+N more` line is drawn for the dock

### Requirement: Worker report line
Each worker that has a last report SHALL have a second line under its station line, with the report indented to the column of the worker name and cut by display width to the pane width with an ellipsis. The first line of the worker SHALL keep the state mark, the short name and the age, and SHALL NOT carry the report. A worker with no report SHALL have one line. WHERE the line cuts the report, the pane SHALL draw a card with the whole report in the hover group of the report line, as the last element of the pane, so the card appears while the pointer is on the line. WHERE a message line of the box cuts its text, the pane SHALL do the same with the whole text, and the card SHALL stand above the line. The card SHALL take no row of the pane, SHALL stay inside the pane and SHALL NOT cover the header or the firstmate line. The lane gutter SHALL draw a `│` of the branch on the second line of a worker that is not the last of its deck. A second mate has the same report line (see Second mate report line).

#### Scenario: Worker with a report
- **WHEN** alpha-worker-1 last reported 1 minute ago with "draft is up"
- **THEN** its first line reads `● alpha-worker-1  1m` and the line under it reads the report `draft is up`, indented under the name

#### Scenario: Long report
- **WHEN** the report is longer than the pane width
- **THEN** the second line is cut by display width and ends with `…`

#### Scenario: Tooltip card of a cut report
- **WHEN** the line of a report cuts it and the pointer is on that report line
- **THEN** a card shows the whole report, wrapped at blanks in at most 6 rows, under the line (above it when the rows under it do not hold the card), and the card leaves when the pointer leaves

#### Scenario: Tooltip card of a cut message line
- **WHEN** a message line of the box cuts its text and the pointer is on that line
- **THEN** a card shows the whole text above the line, wrapped at blanks in at most 6 rows, and the card leaves when the pointer leaves

#### Scenario: Card at the edge
- **WHEN** a card does not fit on its side of the line
- **THEN** the card goes to the other side when that side holds it, otherwise to the side with more rows, cut to the rows that the pane has there, and it never covers the header or the firstmate line

#### Scenario: Whole report
- **WHEN** the report fits its line
- **THEN** the pane draws no card for it

#### Scenario: Branch continues
- **WHEN** a deck has 2 workers with reports
- **THEN** the lane gutter draws `├─` at the first line of the first worker, `│` at its report line, and `└─` at the first line of the second worker

### Requirement: Second mate report line
WHERE a second mate has a last report, the pane SHALL draw the report on a second line under the station line of the second mate. The report SHALL be indented to the column of the mate name (two columns), drawn dim and cut by display width to the pane width less the gutter with an ellipsis. The first line of the second mate SHALL keep the state mark, the short name and the age, and SHALL NOT carry the report. IF the report is empty or blank after trimming, THEN the second mate SHALL have one line. The report line SHALL follow the same rules in the open deck of the collapse mode and in every deck of the cap mode. A remote deck SHALL show its text `remote, not shown` as its report line. The firstmate station SHALL keep its report at the end of its line.

#### Scenario: Open deck with a report
- **WHEN** alpha-mate is working, last reported 1 minute ago with "Round 6 archived" and its deck is open
- **THEN** its first line reads `● alpha-mate  1m` and the line under it reads `Round 6 archived`, indented under the name, in dim

#### Scenario: Cap mode
- **WHEN** cap mode is on and a deck has a mate with a report and 4 workers
- **THEN** the mate has its report line, then 2 worker stations with their report lines and `+2 more`

#### Scenario: Remote deck
- **WHEN** a second mate lives on a remote host
- **THEN** its first line holds the mark and the name, and the line under it reads `remote, not shown`

#### Scenario: Empty report
- **WHEN** a second mate has no last report or a blank one
- **THEN** the mate has one line, takes one row and has no card

#### Scenario: Long report
- **WHEN** the report is longer than the pane width less the gutter and the indent
- **THEN** the report line is cut by display width, wide characters counted as two columns, and ends with `…`

#### Scenario: Firstmate line unchanged
- **WHEN** firstmate has a report
- **THEN** the report stays at the end of the firstmate line, which takes one row

### Requirement: Collapsed deck shows no mate report
WHILE a deck is collapsed, the pane SHALL draw its one summary line (`alpha-mate ▸ 1 worker · quiet 12m`) with no report and no second line. WHEN the deck expands, the pane SHALL draw the report line of its second mate.

#### Scenario: Collapsed deck
- **WHEN** a deck is collapsed and its mate has a report
- **THEN** the deck shows the one summary line `alpha-mate ▸ 1 worker · quiet 12m` and no report line, and the report line shows when the deck expands

### Requirement: Second mate report rows
A second mate with a report SHALL take two rows of the map. The cut with `+N more`, the blank rows above the box and the rows of the lanes SHALL count the report row. WHEN the pane cuts the map, it SHALL drop a second mate, its report line and its deck together.

#### Scenario: Rows of the map
- **WHEN** a deck has a mate with a report and 2 workers with reports
- **THEN** the deck takes 6 rows, and one blank row less sits above the box than for a mate with no report

### Requirement: Second mate report card
WHERE the report line of a second mate cuts the report, the pane SHALL draw a card with the whole report in the hover group of the report line. The card SHALL follow the rules of the worker report card (see Worker report line): under the line first, the other side or the side with more rows when it does not fit, and never over the header or the firstmate line.

#### Scenario: Hover card of a cut mate report
- **WHEN** the report line of a mate cuts its report and the pointer is on that line
- **THEN** a card shows the whole report, wrapped at blanks in at most 6 rows, under the line, and the card leaves when the pointer leaves

#### Scenario: Card of a mate at the bottom
- **WHEN** the card does not fit under the report line of a mate
- **THEN** the card goes over the line or is cut to the rows that the pane has there, and it never covers the header or the firstmate line

### Requirement: Second mate report lane gutter
WHEN a deck draws a worker line or a `+N more` line, the lane gutter SHALL draw a `│` in the identity colour of the second mate on its report row, under the junction `┬`. IF the deck draws no worker line, THEN the gutter SHALL draw a blank on the report row.

#### Scenario: Junction continues
- **WHEN** a deck has a mate with a report and a worker
- **THEN** the lane gutter draws `┬` at the first line of the mate, `│` at its report line, and `└─` at the first line of the worker

#### Scenario: Mate with no worker
- **WHEN** a deck has a mate with a report and no worker
- **THEN** the junction at the first line of the mate is a plain `─` and the gutter at the report line is blank

### Requirement: Flights through the mate report row
A message flight to or from a second mate SHALL keep its cells on the first line of the mate. WHEN a message flies between a second mate and one of its workers, the dot SHALL cross the cell of the report row, one cell per frame.

#### Scenario: Flight to a worker
- **WHEN** a message flies from a second mate with a report to one of its workers
- **THEN** the dot walks the stub of the mate, the junction, the cell of the report row and the cells of the worker branch, one cell per frame, with no gap

#### Scenario: Flight to the mate
- **WHEN** a message flies from firstmate to a second mate with a report
- **THEN** the dot ends beside the mark on the first line of the mate, as it does for a mate with no report

### Requirement: Gap under the firstmate line
WHEN the pane shows the firstmate line and at least one second mate line, the pane SHALL leave 3 blank rows between them. The lane lines SHALL run through the 3 rows, so each lane stays connected from the firstmate to its second mate. WHEN the pane is too short for the 3 rows, THEN the pane SHALL reduce the gap (3 to 2 to 1 to 0), one row for each row that the pane lacks, before it cuts a mate line. IF the map does not fit with no gap, THEN the pane SHALL draw no gap and SHALL cut whole units as the map cut says. WHEN no second mate is shown, the pane SHALL draw no gap. WHEN the lane gutter is dropped (more than 34 second mates at 50 columns), the pane SHALL draw no gap, because the gap belongs to the lanes.

#### Scenario: Lane gutter drawn
- **WHEN** the lane gutter is drawn
- **THEN** the lane lines stay connected across the 3 rows: each of the 3 rows reads `│` in every lane, and the first mate line is the fourth row under the firstmate line

#### Scenario: Pane too short for 3 rows
- **WHEN** the pane is too short for 3 rows
- **THEN** the pane reduces the gap before it cuts a mate line: it draws a gap of 2, 1 or 0 rows, and draws every mate line and worker line that it drew with a gap of 3

#### Scenario: No gap while a mate line is cut
- **WHEN** the map does not fit even with no gap and the pane cuts a unit
- **THEN** the gap is 0 and the `+N more` line stands in the place of the dropped units

#### Scenario: Lane gutter dropped
- **WHEN** the crew has more second mates than the lanes keep (35 at 50 columns)
- **THEN** the pane draws the mate and worker lines with no lanes and no gap

#### Scenario: No second mate
- **WHEN** no second mate is shown
- **THEN** the pane draws no gap, and the messages box follows the firstmate line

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

### Requirement: Active workers of the collapse rule
The mod SHALL call a worker active WHEN its state is waiting, stopped or working, and inactive WHEN its state is idle or finished (the `✓` mark). A stopped worker SHALL stay among the active workers, because a dead worker with an open task needs attention. WHEN the collapse rule hides workers, the mod SHALL hide the inactive workers first. A finished worker SHALL NOT take an active slot and SHALL collapse with the idle workers.

#### Scenario: Stopped worker stays
- **WHEN** a deck has 1 stopped worker and 5 idle workers and the collapse rule applies
- **THEN** the stopped worker stays drawn and the 5 idle workers are hidden

#### Scenario: Finished worker collapses
- **WHEN** a deck has 3 working workers and 2 finished workers and the collapse rule applies
- **THEN** the 3 working workers stay drawn and the line reads `+2 idle/done`

#### Scenario: Idle workers go first
- **WHEN** a deck has 2 working workers and 3 idle workers and the collapse rule applies
- **THEN** the 2 working workers stay drawn and the 3 idle workers are hidden

### Requirement: Height limit of the collapse rule
WHERE the host gives the pane a height, WHEN the map does not fit that height with no gap under the firstmate line, the mod SHALL apply the collapse rule to every open deck before it cuts the map. WHILE the map fits, the mod SHALL NOT apply the collapse rule. The pane height SHALL be the rows that the host reports for the docked pane. IF the host gives no pane height, THEN the mod SHALL NOT apply the collapse rule and SHALL draw the decks as it did before this requirement. IF the map still does not fit after the collapse rule, THEN the mod SHALL cut whole units as the map cut says.

#### Scenario: Map fits
- **WHEN** the map fits the pane rows and a deck has 5 idle workers
- **THEN** the deck draws all 5 idle workers and no `+N idle/done` line

#### Scenario: Map does not fit
- **WHEN** the map does not fit the pane rows with no gap and an open deck has idle workers
- **THEN** the deck draws its idle workers behind one `+N idle/done` line

#### Scenario: No pane height
- **WHEN** the host gives no pane height and the crew has many open decks with idle workers
- **THEN** the pane draws every worker of every open deck and no `+N idle/done` line

#### Scenario: Still too tall after the rule
- **WHEN** the map does not fit after the collapse rule
- **THEN** the pane cuts whole units from the bottom behind a `+N more` line

### Requirement: Collapse rule in collapse mode only
The collapse rule SHALL apply WHERE the captain selects the collapse mode. WHERE the captain selects the cap mode, the mod SHALL keep the cap rule (at most 2 workers per deck and a `+N more` line) and SHALL NOT apply the collapse rule.

#### Scenario: Cap mode under a height limit
- **WHEN** cap mode is on and the map does not fit the pane rows
- **THEN** each deck draws at most 2 workers and a `+N more` line, as before, and no `+N idle/done` line

### Requirement: Open deck form under the height limit
WHILE the collapse rule applies, the mod SHALL keep a quiet second mate in its one-line form. For each open deck, the mod SHALL draw the second mate line, then at most 3 active workers, and then one line for the hidden workers. The mod SHALL choose the 3 active workers by urgency (waiting, stopped, working) and SHALL draw them in the stable feed order, so a change of state SHALL NOT move a worker. WHEN only inactive (idle or finished) workers are hidden, the line SHALL read `+N idle/done` with N the hidden workers. WHEN an active worker is hidden too, the line SHALL read `+N more` with N all hidden workers. WHEN the hidden workers include waiting workers, the line SHALL read `+N more, W ◆` with W the count of waiting workers among them and the `◆` in the waiting colour, as the line of the map cut does. WHEN a deck has no hidden worker, the mod SHALL draw no such line. A remote deck SHALL stay open and SHALL follow this requirement.

#### Scenario: Open deck with 2 active and 4 idle workers
- **WHEN** an open deck has 2 working workers and 4 idle workers and the collapse rule applies
- **THEN** the deck draws its mate line, the 2 working workers and the line `+4 idle/done`

#### Scenario: At most 3 active workers
- **WHEN** an open deck has 1 waiting worker, 1 stopped worker and 3 working workers and the collapse rule applies
- **THEN** the deck draws the waiting worker, the stopped worker and 1 working worker, in feed order, and the line `+2 more`

#### Scenario: Hidden workers wait
- **WHEN** an open deck has 5 waiting workers and the collapse rule applies
- **THEN** the deck draws 3 waiting workers and the line `+2 more, 2 ◆`, with the `◆` in the waiting colour, and a map cut that drops the line counts the 2 workers

#### Scenario: Quiet deck stays one line
- **WHEN** a deck is quiet and the collapse rule applies
- **THEN** the deck draws its one summary line, as before

#### Scenario: No hidden worker
- **WHEN** an open deck has 3 active workers and no idle worker and the collapse rule applies
- **THEN** the deck draws its mate line and the 3 workers and no hidden-workers line

