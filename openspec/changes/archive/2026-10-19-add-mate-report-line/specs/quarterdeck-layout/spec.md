## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Quarterdeck layout in 50 columns and wider
The pane SHALL draw the firstmate station at the top and one deck per registered second mate, stacked below it. Each second mate SHALL have its own vertical lane from firstmate, and the lanes SHALL run side by side with no shared spine. Each lane SHALL turn right with a rounded corner at its second mate's line and SHALL reach a junction `┬` (left, right and down), and the line SHALL go on right with `─` into the station. The `┬` joins the lane to the worker lines below it. WHEN the deck draws no worker line, the junction SHALL be a plain `─`. Each deck SHALL hold its second mate's station and one station for each worker of that second mate. A worker line SHALL start with `├─` (the last one `└─`) under the `┬` and its text SHALL start one column right of the mate text. The quarterdeck SHALL ask for 50 columns at open and SHALL draw to the body width the host reports, from a minimum of 24 columns with no upper limit. No line SHALL be wider than the body width, and no text beside the lanes SHALL be wider than the body width less the gutter. The extra width of a wide pane SHALL go to text only: the last report of the firstmate line, the report lines of the second mates and the workers, and the text of a log row grow to fill the line, a name stays cut at 16 characters, and the lane gutter does not change.

#### Scenario: Current crew
- **WHEN** the crew is firstmate, 3 second mates and 5 workers
- **THEN** the pane shows 1 firstmate station and 3 decks with 1, 2 and 2 worker stations

#### Scenario: Lanes of three second mates
- **WHEN** the crew is firstmate and 3 second mates with no reports, the first with 2 workers, the second with 1 and the third with none
- **THEN** the lane gutter reads `│││`, `││╰─┬─`, `││  ├─`, `││  └─`, `│╰──┬─`, `│   └─` and `╰─────` (the third mate has no worker, so its junction is a plain `─`), and the first mate owns the right-most lane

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
