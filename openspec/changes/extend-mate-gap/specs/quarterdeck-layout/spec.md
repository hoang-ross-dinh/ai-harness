## ADDED Requirements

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

## MODIFIED Requirements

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
