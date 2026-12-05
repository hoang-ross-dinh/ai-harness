# quarterdeck-messages Specification

## Purpose
Show messages between agents: flight animation, message log and receiver blink.
## Requirements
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

### Requirement: Message log
The pane SHALL show the newest messages in the messages box, newest first, as many as the box has message rows (N, 5 by default, see the layout requirement Messages box docked to the bottom edge), each as: time, sender, `▼` or `▲`, receiver, and the first line of the text. The time SHALL follow the Time setting (see quarterdeck-settings) and SHALL be computed from the records of the latest refresh, so it advances at each refresh. The rows shown SHALL have one time column, as wide as the widest time text of those rows. The sender and the receiver SHALL each have their role tag in front of the name: `[fm]` for the firstmate, `[sm]` for a second mate and `[w]` for a worker. The tags SHALL be in the messages log only: a crew line SHALL have no tag. The name cut (16 characters) SHALL NOT count the tag.

#### Scenario: Log row in the clock form
- **WHEN** the Time setting is `clock` and firstmate sent "backoff option A" to gamma-mate at 23:20 today
- **THEN** the log shows `23:20 [fm] firstmate ▼ [sm] gamma-mate  backoff option A`

#### Scenario: Log row in the relative form
- **WHEN** the Time setting is `relative` and the message is 3 minutes old
- **THEN** the log row starts with `3m`

#### Scenario: More messages than rows
- **WHEN** 9 messages exist and N is 5
- **THEN** the 5 newest are shown, newest first

#### Scenario: Time advances at each refresh
- **WHEN** the message was 59 seconds old at one refresh and the next refresh is 2 seconds later
- **THEN** the row reads `59s`, then `1m`

#### Scenario: A read fails
- **WHEN** a read of the records fails
- **THEN** the rows keep the times of the last good refresh until a read succeeds

### Requirement: Receiver blink
WHEN a message arrives at its receiver (the flight reaches the receiver), the mod SHALL blink the NAME of the receiver and only the name: the state mark, the age and the text SHALL stay as they are. The receiver MAY be the firstmate, a second mate or a worker. The mod SHALL draw the blink itself and SHALL NOT use the terminal blink attribute (SGR 5). WHILE the blink time has not passed, the name SHALL switch between its blink look and normal every step, starting with the blink look at the arrival. The step SHALL be the blink speed and the blink look SHALL be the blink style (see the requirements Blink speed setting and Blink style setting). The blink time SHALL NOT change with the speed or the style. WHEN the blink time has passed, the name SHALL be normal and stay normal. WHEN a new message arrives at a receiver that blinks, the blink of that receiver SHALL start again. The blink time SHALL be 2 s by default and SHALL come from `$.store` under `blink` (`off`, `1s`, `2s`, `3s` or `5s`). WHERE the blink time is `off`, no name SHALL blink. The blink SHALL work in every colour preset, including `monochrome`, and SHALL NOT change the width of any line. WHEN the pane closes, every blink SHALL stop.

#### Scenario: A worker report reaches its second mate
- **WHEN** the dot of a report from a worker reaches the line of its second mate, with the blink time at 2 s
- **THEN** with the default speed and style, the name of the second mate is in the report colour, in its own colour 500 ms later, in the report colour again 500 ms after that, and in its own colour from 2 s on

#### Scenario: Blink off
- **WHEN** the blink time is `off` and a message arrives
- **THEN** no name changes


### Requirement: Main-written status lines are no agent messages
The mod SHALL NOT draw a status line that the main firstmate wrote as a message from the agent, in the flights and in the message log. A status line SHALL count as main-written WHEN its state is `captain-held`, WHEN its state is `resolved` and its text starts with `answered:` or `pending-reply-resolved:`, or WHEN its state is `blocked` or `resolved` and its key starts with `pending-reply-` or `paused-overdue-`. The row of the agent SHALL take its last text, its age, its activity and its finished mark from the newest status line that is not main-written. A main-written line SHALL still count for the open decisions of the agent: a main-written `resolved` line SHALL close its key.

#### Scenario: One keyed answer
- **WHEN** the firstmate answers an open decision with a keyed answer, so the inbox gets the answer and the status log gets `resolved [key=default]: answered: ...` in the same second
- **THEN** the pane draws one message, the answer from the firstmate down to the mate, and no message from the mate up

#### Scenario: Main line is not the agent's activity
- **WHEN** the last line of a mate's status log is a main-written `resolved` line and the line before it is the mate's `working` report
- **THEN** the row of the mate shows the text and the age of the `working` report

#### Scenario: The close still closes the decision
- **WHEN** a mate has an open `needs-decision` and a main-written `resolved ... answered:` line with the same key follows it
- **THEN** the mate is no longer waiting

#### Scenario: A look-alike from the mate
- **WHEN** a mate writes `resolved: captain hold x: released` or a `blocked` line with a key that does not start with `pending-reply-` or `paused-overdue-`
- **THEN** the pane draws it as a message from the mate
