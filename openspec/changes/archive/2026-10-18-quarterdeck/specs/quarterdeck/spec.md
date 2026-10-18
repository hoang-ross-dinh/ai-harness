## ADDED Requirements

### Requirement: Activation by environment variable
The mod SHALL be active only while the environment variable `FM_QUARTERDECK` equals `1`. WHEN the variable is absent or has another value, the mod SHALL register no command, start no timer and draw nothing.

#### Scenario: Variable set
- **WHEN** a session starts with `FM_QUARTERDECK=1`
- **THEN** the `/quarterdeck` command is in the command list

#### Scenario: Variable absent
- **WHEN** a session starts without `FM_QUARTERDECK`
- **THEN** the `/quarterdeck` command is not registered and no pane opens

### Requirement: Repository setting turns the mod on
The captain's Claude Code settings SHALL set `FM_QUARTERDECK` to `1` in `env`, and SHALL enable the plugin `firstmate-quarterdeck` from the marketplace `hoang-ai-skills`.

#### Scenario: Session started in this repository
- **WHEN** the captain starts Claude Code in a trusted folder that holds the settings (pending task 1.3)
- **THEN** the mod loads and `/quarterdeck` is available without a `--plugin-dir` flag

### Requirement: Open and close the pane
WHEN the captain runs `/quarterdeck`, the mod SHALL open the live quarterdeck pane if it is closed or if the demo runs (after the demo closes), and close it if the live pane is open. The command SHALL run while Claude is working.

#### Scenario: Toggle
- **WHEN** the captain runs `/quarterdeck` twice
- **THEN** the pane opens after the first run and closes after the second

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

### Requirement: Message flight animation
WHEN a new message appears in the records, the mod SHALL animate it as a dot with a 3-cell fading trail that moves one cell per frame at about 12 frames per second along the connection between sender and receiver. A message SHALL fly exactly one hop: firstmate to or from a second mate, or a second mate to or from its worker. The lanes and junctions SHALL form one lane graph for the whole pane, and every dot SHALL walk its cells at one cell per frame with no pause, also across a junction. A hop SHALL end on the cell of its receiver and start on the cell of its sender. The cell of a second mate SHALL be the `─` right of its junction (the cell next to the mate mark), so a flight to or from a second mate, whether the other end is the firstmate or a worker, SHALL cross the `┬` and end or start there, with workers below the mate or without. The cell of a worker is the `─` of its branch and the cell of the firstmate is the first cell of the lane. WHEN a message is sent by the station that a flight of the same direction is about to reach, its dot SHALL start on the frame the flight arrives, so a relay through a second mate stands on that cell once and walks on with no pause. After arrival, the lane SHALL stay thin and gray: the mod SHALL NOT keep the path bold or colored. WHEN the layout changes during a flight, the dot SHALL follow its hop on the new lanes, and a flight whose hop is no longer drawn SHALL end.

#### Scenario: Instruction to a second mate
- **WHEN** firstmate sends a steer to gamma-mate
- **THEN** a blue dot flies down the lane of gamma-mate, round its corner, along the `─` and over the `┬`, and stops on the `─` right of the `┬`

#### Scenario: Report from a worker
- **WHEN** delta-sample appends a report line
- **THEN** a green dot flies up from the worker line, over the `┬` of gamma-mate, and stops on the `─` right of the `┬`

#### Scenario: Report from a second mate
- **WHEN** gamma-mate reports to firstmate, with workers or without
- **THEN** a green dot starts on the `─` right of the `┬`, crosses the `┬` and flies up the lane

#### Scenario: Relay through a second mate
- **WHEN** a worker report and the report of its second mate to firstmate arrive in one refresh
- **THEN** one green dot flies up the worker line, over the `┬` to the `─` right of it, back over the `┬` and up the lane, one cell per frame, and the second hop starts on the frame the first arrives

#### Scenario: Several messages at once
- **WHEN** 2 messages arrive in one refresh on different paths
- **THEN** both dots fly at the same time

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

### Requirement: Message log
The pane SHALL show the 5 newest messages under the quarterdeck, newest first, each as: time, sender, `▼` or `▲`, receiver, and the first line of the text. The sender and the receiver SHALL each have their role tag in front of the name: `[fm]` for the firstmate, `[sm]` for a second mate and `[w]` for a worker. The tags SHALL be in the messages log only: a crew line SHALL have no tag. The name cut (16 characters) SHALL NOT count the tag.

#### Scenario: Log row
- **WHEN** firstmate sent "backoff option A" to gamma-mate at 23:20
- **THEN** the log shows `23:20 [fm] firstmate ▼ [sm] gamma-mate  backoff option A`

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

### Requirement: Read-only live feed
The firstmate home SHALL be the session working directory (`$.session.cwd()`, read at the session start and each time the live pane opens), and only when `bin/fm-session-start.sh` and `AGENTS.md` exist in it. A second mate home counts: WHEN it has no `data/secondmates.md`, the mod SHALL show its own records, as one deck named after the directory with the agents of its own `state/` as workers. The mod SHALL read the records of the main home and of every second-mate home listed in `data/secondmates.md` at the refresh interval (2 seconds by default, see the Refresh requirement) while the pane is open, and SHALL NOT read them while the pane is closed. The mod SHALL NOT write any record, send any message or change any tmux window. One feed module SHALL own all parsing of record formats.

#### Scenario: Pane closed
- **WHEN** the pane is closed
- **THEN** no record is read and no timer runs

#### Scenario: Not a firstmate home
- **WHEN** the live pane opens and the session working directory has no `bin/fm-session-start.sh` or no `AGENTS.md`
- **THEN** the mod SHALL NOT poll and the pane shows one line: `quarterdeck is off: <dir> is not a firstmate home`

#### Scenario: Second mate home
- **WHEN** the session working directory is a second mate home (both files, no `data/secondmates.md`)
- **THEN** the live pane works and shows the records of that home

### Requirement: Warning in a directory that is no firstmate home
WHILE `FM_QUARTERDECK` equals `1` and the session working directory is not a firstmate home, the live `/quarterdeck` SHALL stay off. The mod SHALL show the warning `quarterdeck is off: <dir> is not a firstmate home` once per session, as a toast at the session start (the mods API `$.ui.toast`), and SHALL show the same text, cut to the pane width, as the one line of the live pane. The mod SHALL NOT write to the process stdout. `/quarterdeck-demo` and `/quarterdeck-settings` SHALL work in any directory, because they read no record.

#### Scenario: Plain directory
- **WHEN** a session starts with `FM_QUARTERDECK=1` in a directory with neither marker file
- **THEN** one toast shows the warning, the live pane shows it as its one line, no record is read, and a second open of the pane shows no second toast

#### Scenario: Unreadable record
- **IF** a record file is missing or does not parse
- **THEN** the mod SHALL skip that record, show the last known state, and SHALL NOT stop the refresh

### Requirement: One data source seam
The pane SHALL take a data source and a refresh interval as arguments, and no other part of the pane SHALL know where the records come from. A data source SHALL be an object with one method, `read()`, that returns a promise of the raw records that `buildCrew` takes (the second-mate list text, the window list, and for each home the meta, status, busy-state and inbox texts), or null when nothing can be shown yet. A data source MAY have a `mode` that the pane draws in place of the stored mode. The live pane SHALL use `FileDataSource` (the reader on the firstmate home) at the refresh the settings give.

#### Scenario: Live pane unchanged
- **WHEN** the live pane opens
- **THEN** it reads the same files as before the seam, at the stored refresh, and draws the same crew

#### Scenario: Another source
- **WHEN** the pane gets another data source that returns records in the same shape
- **THEN** the pane, the feed and the drawing run with no other change

### Requirement: Demo command
WHILE `FM_QUARTERDECK` equals `1`, the mod SHALL register the command `/quarterdeck-demo` next to `/quarterdeck`. WHEN the captain runs `/quarterdeck-demo` and no demo runs, the mod SHALL open the quarterdeck pane on a mock data source that plays an invented scenario as raw records, at a refresh of 0.1 second. The Refresh setting SHALL NOT change the demo refresh. WHEN `FM_QUARTERDECK` is absent or has another value, the mod SHALL NOT register `/quarterdeck-demo`.

#### Scenario: Demo variable set
- **WHEN** a session starts with `FM_QUARTERDECK=1`
- **THEN** both `/quarterdeck` and `/quarterdeck-demo` are in the command list

#### Scenario: Demo variable absent
- **WHEN** a session starts without `FM_QUARTERDECK`
- **THEN** `/quarterdeck-demo` is not registered

#### Scenario: Demo home not set
- **WHEN** the session working directory is not a firstmate home and the captain runs `/quarterdeck-demo`
- **THEN** the demo runs and the pane does not show the home line, because the demo needs no firstmate home

### Requirement: Demo data is synthetic and read-only
The demo SHALL draw in the colour preset the captain stored and SHALL blink the receiver name of each message that arrives for the stored blink time, like the live pane. The demo SHALL use invented names and texts only (for example `alpha-mate`, `alpha-worker-1`, `backoff option A`). The demo SHALL NOT read any firstmate record, run any command, write any record, or write the `mode` entry of the store. The demo SHALL draw through the same pane, feed and drawing path as the live pane: its data source gives raw record texts (status lines, inbox files, busy-state lines, meta lines and a window list) and never a crew object.

#### Scenario: Demo running
- **WHEN** the demo runs for one full pass
- **THEN** no file is read or listed (but the one look at the working directory at the session start), no `tmux` command runs, and no write occurs

#### Scenario: Demo blink
- **WHEN** a demo message reaches its receiver
- **THEN** the name of the receiver blinks in the stored style and speed for the stored blink time, and is normal after it

### Requirement: Demo script
The demo SHALL play a scenario of 64 seconds once, as data (a roster and events by second), and the records SHALL stay as they are after it. The records SHALL carry whole-second `at=` values like real records, and events that must keep their order SHALL be at least 1 second apart. The scenario SHALL contain, in this order:
1. One instruction from firstmate to each second mate, each as a blue flight down the lane of that second mate.
2. Each second mate relays an instruction to its workers, and workers report up as green flights. After each arrival the lane is thin and gray again.
3. Stations that cycle through working, idle, waiting and stopped: busy and idle changes by busy-state records, a worker that asks, a second mate that asks the captain, the captain's answer, and a worker whose window closes and returns.
4. One deck that goes quiet. The scenario makes what the deck sent and received 12 minutes older at second 30, and the deck collapses to one line.
5. Cap mode with 2 workers in a deck of 4 and a `+2 more` line, and then collapse mode again.
6. A message log that fills newest first.

#### Scenario: Demo opening
- **WHEN** the demo has run for 4 seconds
- **THEN** all 3 decks were open from second 0, and firstmate has sent one instruction to each of the 3 second mates, and each flew as one blue dot

#### Scenario: Demo identity colours
- **WHEN** the demo runs in the default preset
- **THEN** alpha-mate, beta-mate and gamma-mate and their junctions are magenta, orange and violet

#### Scenario: Demo lanes
- **WHEN** the demo has run for 4 seconds
- **THEN** the pane shows one lane per second mate: `│││`, then alpha-mate with its 4 workers, beta-mate with 2 and gamma-mate with 2, each mate line with a `┬` junction (a plain `─` for a mate with no worker line), and the lane gutter is 7 columns wide

#### Scenario: Demo quiet deck
- **WHEN** the demo has run for 35 seconds
- **THEN** the deck of gamma-mate shows as one line `gamma-mate ▸ 2 workers · quiet 12m`

#### Scenario: Demo quiet deck reopens
- **WHEN** firstmate sends a message to gamma-mate at 58 seconds
- **THEN** the deck of gamma-mate opens in the same refresh as the flight, and it stays open

#### Scenario: Demo cap mode
- **WHEN** the demo has run for 46 seconds
- **THEN** the deck of alpha-mate shows 2 worker stations and `+2 more`

#### Scenario: Demo question
- **WHEN** a worker or second mate asks and the question is open
- **THEN** its mark is `◆`, and it is `●` again after the answer, and no other station shows `◆`

#### Scenario: Demo order
- **WHEN** the demo runs for the whole scenario
- **THEN** the workers of every deck keep the same order at every refresh

#### Scenario: Demo end
- **WHEN** the scenario reaches its end
- **THEN** the pane keeps drawing the last records and flies nothing more, and a new `/quarterdeck-demo` starts the scenario again

### Requirement: Demo start and stop
The demo SHALL share the pane `quarterdeck` with the live view, so only one of them is open at a time.
- WHEN the captain runs `/quarterdeck-demo` while the demo runs, the mod SHALL close the pane and stop the demo.
- WHEN the pane closes in any way (Escape or a second command), the mod SHALL stop the demo timer and cancel every flight.
- WHEN the captain runs `/quarterdeck-demo` while the live pane is open, the mod SHALL close the live pane and start the demo.
- WHEN the captain runs `/quarterdeck` while the demo runs, the mod SHALL close the demo first and then open the live pane.
- WHILE the demo runs, `/quarterdeck cap` and `/quarterdeck collapse` SHALL answer that the demo is running and SHALL change nothing, because the script sets the mode.

#### Scenario: Demo repeat command
- **WHEN** the captain runs `/quarterdeck-demo` twice
- **THEN** the pane opens after the first run and closes after the second, and no demo or frame timer remains

#### Scenario: Live command during the demo
- **WHEN** the demo runs and the captain runs `/quarterdeck`
- **THEN** the demo stops, and the live pane opens and reads the firstmate records

#### Scenario: Demo command during the live pane
- **WHEN** the live pane is open and the captain runs `/quarterdeck-demo`
- **THEN** the live reads stop and the demo runs

#### Scenario: Demo leaves the stored mode
- **WHEN** the demo runs through its cap phase
- **THEN** the stored `mode` is the same value as before the demo

#### Scenario: Live pane after the demo
- **WHEN** the demo stops and the captain runs `/quarterdeck`
- **THEN** the live pane draws the stored mode, not the last mode of the script

### Requirement: State of each agent
The mod SHALL derive the mark of each agent (firstmate excepted) from its own records and never from the sparse status log alone. The activity SHALL come from `state/<id>.busy-state`, one line `v1 gen=<token> seq=<n> state=busy|idle|unknown source=<token> event=<token> ts=<epoch>`, read in every home like the other state files, with no process and no write: `state=busy` is working, `state=idle` is idle, and `event=session-end` or a missing tmux window is stopped. IF the file is missing, empty, unreadable, deleted, or its state is `unknown`, or the record is one that firstmate's own reader calls unknown (not exactly one line, an unknown field, a token with a character outside `A-Za-z0-9._-`, a `seq` or `ts` that is no number, a `state` other than busy, idle or unknown, or a `gen` that differs from the `busy_gen` of the agent's meta), THEN the mod SHALL take the activity from the last status line (`working`, `paused` and `resolved` are working, every other line is idle). The mark `◆` SHALL mean an open `needs-decision` and nothing else: a `blocked` line is work for the firstmate and SHALL NOT open a decision, a keyless `needs-decision` has the key `default`, a `resolved` line closes its key, and a `done`, `failed` or `cancelled` line closes every open key of that agent. The one mark SHALL follow the order stopped, waiting, working, idle. A busy agent with an open decision SHALL show `◆` only. A second mate SHALL show its own state and SHALL NOT take the `◆` of a worker. WHERE `state/firstmate.busy-state` exists and is valid, the firstmate row SHALL take its state from it (busy is working, idle is idle) and otherwise from the recency of the newest message.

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

### Requirement: Stable order of workers
The mod SHALL draw the workers of a deck in one order that does not change between polls: oldest dispatch first, then by id. The dispatch time SHALL be the epoch in the `spawn_gen` field of the worker's `state/<id>.meta` (`s<epoch>.<pid>.<n>`). A worker whose meta has no usable `spawn_gen` SHALL come after the workers that have one, ordered by id. The decks SHALL keep the order of the second-mate list. The order SHALL NOT depend on the order in which the files were read.

#### Scenario: Same workers, other read order
- **WHEN** the reader finishes the reads of the same workers in a different order on the next poll
- **THEN** the worker lines are in the same order as before

### Requirement: Refresh setting
The Motion section SHALL have a Refresh row, after the Blink row, with the choices `1s`, `2s`, `5s` and `10s`, with the saved choice marked `✓`. The mod SHALL keep the choice in `$.store` under `refresh`, and the default SHALL be `2s`. WHILE the stored value names no choice, the mod SHALL use `2s`. The choice SHALL set the interval at which the live pane reads the firstmate records. WHEN the captain presses Enter on a choice, the mod SHALL store it and close the pane, and the live pane, if open, SHALL take the new interval at its next refresh, with no reopen. The choice SHALL NOT change the 83 ms flight frames, the blink steps or the interval of the demo. The row SHALL have no note under it, and every line of the row SHALL fit the pane.

#### Scenario: Slower refresh
- **WHEN** the captain presses Enter on `10s` while the live pane is open and has read the records every 2 s
- **THEN** the store holds `10s` under `refresh`, the next read still comes at the old rhythm, and the reads after it are 10 s apart

#### Scenario: Unknown stored value
- **WHEN** the store holds `3s` under `refresh`
- **THEN** the records are read every 2 s

### Requirement: Receiver blink
WHEN a message arrives at its receiver (the flight reaches the receiver), the mod SHALL blink the NAME of the receiver and only the name: the state mark, the age and the text SHALL stay as they are. The receiver MAY be the firstmate, a second mate or a worker. The mod SHALL draw the blink itself and SHALL NOT use the terminal blink attribute (SGR 5). WHILE the blink time has not passed, the name SHALL switch between its blink look and normal every step, starting with the blink look at the arrival. The step SHALL be the blink speed and the blink look SHALL be the blink style (see the requirements Blink speed setting and Blink style setting). The blink time SHALL NOT change with the speed or the style. WHEN the blink time has passed, the name SHALL be normal and stay normal. WHEN a new message arrives at a receiver that blinks, the blink of that receiver SHALL start again. The blink time SHALL be 2 s by default and SHALL come from `$.store` under `blink` (`off`, `1s`, `2s`, `3s` or `5s`). WHERE the blink time is `off`, no name SHALL blink. The blink SHALL work in every colour preset, including `monochrome`, and SHALL NOT change the width of any line. WHEN the pane closes, every blink SHALL stop.

#### Scenario: A worker report reaches its second mate
- **WHEN** the dot of a report from a worker reaches the line of its second mate, with the blink time at 2 s
- **THEN** with the default speed and style, the name of the second mate is in the report colour, in its own colour 500 ms later, in the report colour again 500 ms after that, and in its own colour from 2 s on

#### Scenario: Blink off
- **WHEN** the blink time is `off` and a message arrives
- **THEN** no name changes

### Requirement: Colour presets
The mod SHALL offer 4 colour presets: `default`, `high-contrast`, `colour-blind` (shown as "colour-blind safe") and `monochrome`. A preset SHALL colour the 4 state marks, the instruction and report marks and flights, the lane and the identity palette of the second mates. A preset SHALL draw instructions and reports in different colours, apart also for a person with deuteranopia. A preset SHALL NOT change a mark's glyph or its one-column width. The `colour-blind` preset SHALL give the 4 states and the 2 directions 6 distinct colours. The `monochrome` preset SHALL use shades of gray only. WHILE no choice is stored, or the stored value names no preset, the mod SHALL use `default`.

#### Scenario: Default preset
- **WHEN** no preset was ever chosen
- **THEN** the pane draws working in green, idle in gray, waiting in yellow, stopped in red, instructions in blue and reports in green

### Requirement: Settings pane
WHILE `FM_QUARTERDECK` equals `1`, the mod SHALL register the command `/quarterdeck-settings`, and SHALL NOT register it otherwise. WHEN the captain runs `/quarterdeck-settings` with no argument and the pane is closed, the mod SHALL open a small focused pane titled `⎈ QUARTERDECK SETTINGS`. The pane SHALL have labelled sections, in this order: `Colours`, which has one Preset row with the 4 presets (`default`, `contrast`, `colour-blind` and `mono`), and `Motion`, which has the Blink, Speed, Style and Refresh rows. Every row of choices SHALL be one row at 50 columns and wider, with the saved choice marked `✓`. Below the sections the pane SHALL draw the sample, and then the legend. The sample SHALL be 4 lines under a rule that names the highlighted choices: the firstmate, one second mate, one of its workers and one log line (an invented instruction with its role tags), drawn by the same classes as the live pane in the highlighted preset, with the lanes beside the first three lines, a flight dot of each direction on the lanes, and the name of the second mate blinking as the Blink row says. Under the sample the pane SHALL have one button, `Legend…`, and no legend of its own. The pane SHALL be 15 rows at 49 columns and wider (title, hint, Colours rule and Preset row, Motion rule and 4 rows, sample rule and 4 lines, the button), so that the arrows walk the ring in a window of about 16 rows. From 40 to 48 columns the Preset and Style rows wrap and the pane is 17 rows, and below 40 columns each label takes its own line and the rows wrap (24 rows at 24 columns), so the pane is taller than the window there and the arrows scroll it (the hint says so). A later setting SHALL be added as a row in a section, or as a new section, with no change to the title. The pane SHALL be walked with the focus ring: the engine moves the ring to the next or previous choice, in the order of the pane (the Preset row, the Blink, Speed, Style and Refresh rows, then the `Legend…` button), for Up, Down, Tab and Shift+Tab alike, because the mods API gives a pane no key name. The ring SHALL wrap at both ends (Down on the last choice goes to the first, Up on the first goes to the last). The pane SHALL NOT claim Left or Right: the host ignores Right in the pane and takes Left for its own list of sessions. The hint under the title SHALL read `↑↓ Tab move · Enter save · Esc close` WHILE the whole pane is in view, and `Tab move · ↑↓ scroll · Enter save · Esc close` WHILE the pane is taller than the rows the host shows (the host then scrolls the pane with the arrows and walks the ring with Tab only). The hint SHALL take two lines when the pane is too narrow for one and SHALL NOT promise Left, Right or a section jump. WHEN the ring moves onto a choice, the sample SHALL show that choice at once (the colours, the blink time, the speed or the style). WHEN the ring leaves a row without Enter, that row SHALL go back to its saved value, and the sample with it. A marker `▸` SHALL stand before the label of the row of choices that holds the ring, the Preset row included. WHEN the captain presses Enter on a preset or a setting value, the mod SHALL store it, apply it and close the pane. WHEN the pane is open and the captain runs the command with no argument, or presses Escape, the pane SHALL close and change nothing.

#### Scenario: Pick a preset
- **WHEN** the captain runs `/quarterdeck-settings`, moves to `monochrome` and presses Enter
- **THEN** the store holds `monochrome`, the pane is closed and the quarterdeck draws in `monochrome` from then on

#### Scenario: Sample follows the highlight
- **WHEN** the highlight moves from `default` to `high-contrast`
- **THEN** the sample line reads `sample: high-contrast` and every mark and the lane of the sample use that preset's colours

#### Scenario: A row left without Enter
- **WHEN** the ring moves onto `1s` of the Blink row (saved `3s`) and then onto a choice of the Speed row, without Enter
- **THEN** the Blink row is back to `3s` in the sample line and the store is unchanged

#### Scenario: Escape after a walk
- **WHEN** the ring has walked over several choices and the captain presses Escape
- **THEN** the pane closes, the store is unchanged and the sample timer stops

#### Scenario: Title and sections
- **WHEN** the pane opens
- **THEN** the first line is `⎈ QUARTERDECK SETTINGS`, followed by the hint, the section `Colours` with the Preset row, the section `Motion` with the Blink, Speed, Style and Refresh rows, the sample and the `Legend…` button

### Requirement: Blink setting
The Motion section SHALL have a Blink row with the choices `off`, `1s`, `2s`, `3s` and `5s`, with the saved choice marked `✓`. The mod SHALL keep the choice in `$.store` under `blink`, and the default SHALL be `2s`. WHILE the stored value names no choice, the mod SHALL use `2s`. WHEN the captain presses Enter on a choice, the mod SHALL store it, apply it to the live blink at once and close the pane. WHEN the pane opens, and WHEN the highlight moves onto a choice, the sample SHALL blink its receiver `alpha-mate` for that choice, at the highlighted speed and in the highlighted style. The sample line SHALL name the highlighted choices (`sample: <preset> · blink <choice> <speed>ms <style>`). The sample blink SHALL stop when the pane closes.

#### Scenario: Pick 5s
- **WHEN** the captain moves the highlight to `5s` and presses Enter
- **THEN** the store holds `5s` under `blink`, the pane is closed and the next arrival blinks for 5 s

#### Scenario: Live sample
- **WHEN** the pane opens with the saved blink `1s`
- **THEN** with the speed 250 and the style reverse, the sample name is in reverse video for 250 ms, normal for 250 ms, in reverse video for 250 ms, and normal from 500 ms on

### Requirement: Blink speed setting
The Motion section SHALL have a Speed row, after the Blink row, with the choices `250`, `500` and `1000` (milliseconds per step, drawn `250 ms`, `500 ms` and `1000 ms`), with the saved choice marked `✓`. The mod SHALL keep the choice in `$.store` under `blinkSpeed`, and the default SHALL be `500`. IF the stored value names no choice, or the store has no such key (a store saved by an earlier round), THEN the mod SHALL use `500`. WHEN the captain presses Enter on a choice, the mod SHALL store it, apply it to the live blink at once and close the pane. The speed SHALL set the length of one step (on, then off) and SHALL NOT change the blink time.

#### Scenario: Pick 1000 ms
- **WHEN** the captain presses Enter on `1000 ms`
- **THEN** the store holds `1000` under `blinkSpeed` and the next blink keeps each look for 1000 ms and ends normal at the blink time

### Requirement: Blink style setting
The Motion section SHALL have a Style row, after the Speed row, with the choices `reverse`, `colour pulse`, `underline` and `dim`, with the saved choice marked `✓`. The mod SHALL keep the choice in `$.store` under `blinkStyle` (`reverse`, `pulse`, `bold` or `dim`), and the default SHALL be `pulse`. IF the stored value names no choice, or the store has no such key, THEN the mod SHALL use `pulse`. WHEN the captain presses Enter on a choice, the mod SHALL store it, apply it to the live blink at once and close the pane. The style SHALL change the name only, in the same colour unless it says otherwise: `reverse` switches the name between reverse video and normal. `colour pulse` switches the name between its normal colour and the colour of the arrow of the arriving message (the instruction colour of the preset for an instruction, the report colour for a report), with no reverse video. `underline` switches the name between bold with underline and normal. `dim` switches the name between dim and normal brightness. WHERE the preset is `monochrome`, `colour pulse` SHALL draw as `underline`, because the arrow colours of that preset are shades of gray. In every style and every preset the blink SHALL end on the normal state.

#### Scenario: Colour pulse of a report
- **WHEN** a report reaches the line of its second mate, with the style `colour pulse`
- **THEN** the name of the second mate takes the report colour for one step, its own colour for the next step, and has no reverse video

#### Scenario: Colour pulse in monochrome
- **WHEN** the preset is `monochrome` and the style is `colour pulse`
- **THEN** the name switches between underlined (the name is bold at rest, so the underline is the visible change) and normal

#### Scenario: Round 3 settings
- **WHEN** the store holds `colours`, `blink` and `refresh` but no `blinkSpeed` and no `blinkStyle`
- **THEN** the mod keeps the saved values and uses 500 ms and `colour pulse`

### Requirement: Legend of the symbols in its own pane
WHEN the captain presses Enter on the `Legend…` button of the settings pane, the mod SHALL open the legend in a pane of its own and SHALL close the settings pane, and SHALL start the close and the open together so that the new pane holds the keyboard. The legend pane SHALL be drawn in the saved preset, with a title, a hint, the legend rows and a `← Back` button that holds the ring. WHEN the captain presses Esc on the legend pane, or Enter on `← Back`, the legend pane SHALL close and the settings pane SHALL open again with the ring on `Legend…`, and nothing SHALL be saved. IF the host does not place the settings pane that comes back (Esc below 110 columns: the host places an open that answers a press at any width, and one that answers Esc only from 110), THEN the mod SHALL close it again, so that no hidden pane is left, and `← Back` is the way back below that width. WHEN the captain runs `/quarterdeck-settings` while the legend pane is open, the legend pane SHALL close and the settings pane SHALL NOT open. The legend SHALL have one row per symbol, the mark first and then its meaning, in this order: `⎈` firstmate, `●` working, `○` idle, `◆` waiting for your answer, `✖` stopped, `▼` instruction (log), `▲` report (log), the flight dot with its trail `●•∙·` in the instruction colour (an instruction moving down), the same in the report colour (a report moving up), the junction `┬─` of a second mate in the identity colour, the lane in the lane colour, and a second mate name in the identity colour of its deck. WHERE the preset has no identity palette, the name SHALL be drawn plain and say so. No legend row SHALL be wider than the pane. The legend SHALL use invented text only.

#### Scenario: Legend follows the saved preset
- **WHEN** the saved preset is `monochrome` and the captain presses Enter on `Legend…`
- **THEN** every mark of the legend is drawn in a shade of gray, and the identity row reads `alpha-mate  no colour of its own here`

#### Scenario: Back from the legend
- **WHEN** the legend is open and the captain presses Esc, or Enter on `← Back`
- **THEN** the legend closes, the settings pane is open again with the ring on `Legend…`, and the store is unchanged

#### Scenario: Legend rows
- **WHEN** the legend pane opens in the `default` preset
- **THEN** the legend pane shows 12 rows, from `⎈  firstmate` to `alpha-mate  name colour = its deck`

### Requirement: Set a preset by name
WHEN the captain runs `/quarterdeck-settings <name>` with the name of a preset (any letter case, and the aliases `colour-blind-safe`, `color-blind` and `mono`), the mod SHALL store it, redraw in it at once and answer `quarterdeck: colours set to <label>`. IF the name names no preset, THEN the mod SHALL answer with the usage line and SHALL change nothing, and SHALL NOT open the pane.

#### Scenario: Wrong name
- **WHEN** the captain runs `/quarterdeck-settings neon`
- **THEN** the answer is `usage: /quarterdeck-settings [default|high-contrast|colour-blind|monochrome]` and the stored choice is the same as before

### Requirement: The choice is kept per user
The mod SHALL keep the chosen preset in `$.store` under `colours`. A new session SHALL read it and draw in it. A flight in the air SHALL take the new colour when the preset changes. The demo and the live pane SHALL both draw in the stored preset. The store entries `colours`, `blink` and `refresh` SHALL be the only things the mod writes, and the mod SHALL still write no record, send no message and change no tmux window.

#### Scenario: Restart
- **WHEN** the captain chose `high-contrast` and starts a new session
- **THEN** the quarterdeck and the demo draw in `high-contrast`
