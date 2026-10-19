## ADDED Requirements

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
WHEN the pane is too short for the header, the firstmate line, the whole map and the box of N + 1 rows, the pane SHALL keep the N + 1 rows of the box, SHALL drop the lowest lines of the map and SHALL draw one `+N more` line in place of them, where N is the number of agents on the dropped lines. A mate or a worker counts 1, a collapsed deck counts its mate and its workers, and the cap-mode `+k more` line counts k. WHEN any dropped agent waits for the captain, the line SHALL read `+N more, W ◆` with W the count of waiting agents and the `◆` in the waiting colour. WHERE the column is too narrow for the count, the line SHALL cut the count first and SHALL keep the `◆`. The line SHALL stand one column in, like the cap-mode line. The pane SHALL cut whole units only: a worker and its report line go together. The lane gutter SHALL keep its width, the lane of a hidden second mate SHALL run down to the `+N more` line, and a flight whose hop is not drawn SHALL NOT start. IF the pane is too short even for the header, the firstmate line, the `+N more` line and the box (fewer than N + 4 rows), THEN the box SHALL shrink toward 3 message rows and the rule and the map SHALL keep the header, the firstmate line and the `+N more` line. The layout SHALL have a floor of 7 rows (the header, the firstmate line, the `+N more` line and a box of 3 message rows and the rule): below 7 rows the pane SHALL be taller than the host gives it.

#### Scenario: Map does not fit
- **WHEN** the pane is 16 rows, N is 5 and the map is 14 rows with 12 agents
- **THEN** the pane draws the header, the firstmate line and the lines that fit in 10 rows less one, then `+N more` with N the agents on the dropped lines, then the box

#### Scenario: Hidden agent waits
- **WHEN** the line is cut and one dropped agent shows `◆`
- **THEN** the line reads `+4 more, 1 ◆` (for 4 dropped agents) and the `◆` is yellow in the default preset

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
Each worker that has a last report SHALL have a second line under its station line, with the report indented to the column of the worker name and cut by display width to the pane width with an ellipsis. The first line of the worker SHALL keep the state mark, the short name and the age, and SHALL NOT carry the report. A worker with no report SHALL have one line. WHERE the line cuts the report, the pane SHALL draw a card with the whole report in the hover group of the report line, as the last element of the pane, so the card appears while the pointer is on the line. WHERE a message line of the box cuts its text, the pane SHALL do the same with the whole text, and the card SHALL stand above the line. The card SHALL take no row of the pane, SHALL stay inside the pane and SHALL NOT cover the header or the firstmate line. The lane gutter SHALL draw a `│` of the branch on the second line of a worker that is not the last of its deck. A second mate line SHALL keep its report at the end of its first line.

#### Scenario: Worker with a report
- **WHEN** alpha-worker-1 last reported 1 minute ago with "draft is up"
- **THEN** its first line reads `● alpha-worker-1  1m` and the line under it reads the report `draft is up`, indented under the name

#### Scenario: Long report
- **WHEN** the report is longer than the pane width
- **THEN** the second line is cut by display width and ends with `…`

#### Scenario: Tooltip card of a cut report
- **WHEN** the line of a report cuts it and the pointer is on that report line
- **THEN** a card shows the whole report, wrapped at blanks in at most 6 rows, on the rows under the line and over them, and the card leaves when the pointer leaves

#### Scenario: Tooltip card of a cut message line
- **WHEN** a message line of the box cuts its text and the pointer is on that line
- **THEN** a card shows the whole text above the line, wrapped at blanks in at most 6 rows, and the card leaves when the pointer leaves

#### Scenario: Card at the edge
- **WHEN** a card does not fit on its side of the line
- **THEN** the card goes to the other side, or is cut to the rows that the pane has there, and it never covers the header or the firstmate line

#### Scenario: Whole report
- **WHEN** the report fits its line
- **THEN** the pane draws no card for it

#### Scenario: Branch continues
- **WHEN** a deck has 2 workers with reports
- **THEN** the lane gutter draws `├─` at the first line of the first worker, `│` at its report line, and `└─` at the first line of the second worker

## MODIFIED Requirements

### Requirement: Station line content
Each station SHALL be one line with, in order: the state mark, the short name, the age since the last report, and for a firstmate or a second mate as much of the last report as the line holds (the extra width of a wide pane goes to this text). A worker line SHALL hold the mark, the name and the age, and the report SHALL be on the line under it (see Worker report line).

#### Scenario: Station line
- **WHEN** gamma-mate is working, last reported 1 minute ago with "draft is up"
- **THEN** its station reads `● gamma-mate  1m  draft is up` with `●` in green

#### Scenario: Worker station line
- **WHEN** a worker is working, last reported 1 minute ago with "draft is up"
- **THEN** its station reads `● <name>  1m` and the report is on the line under it
