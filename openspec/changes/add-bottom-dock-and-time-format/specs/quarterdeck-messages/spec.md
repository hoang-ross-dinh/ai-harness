## MODIFIED Requirements

### Requirement: Message log
The pane SHALL show the newest messages in the messages box, newest first, as many as the box has message rows (N less the rule, 4 by default, see the layout requirement Messages box docked to the bottom edge), each as: time, sender, `▼` or `▲`, receiver, and the first line of the text. The time SHALL follow the Time setting (see quarterdeck-settings) and SHALL be computed from the records of the latest refresh, so it advances at each refresh. The rows shown SHALL have one time column, as wide as the widest time text of those rows. The sender and the receiver SHALL each have their role tag in front of the name: `[fm]` for the firstmate, `[sm]` for a second mate and `[w]` for a worker. The tags SHALL be in the messages log only: a crew line SHALL have no tag. The name cut (16 characters) SHALL NOT count the tag.

#### Scenario: Log row in the clock form
- **WHEN** the Time setting is `clock` and firstmate sent "backoff option A" to gamma-mate at 23:20 today
- **THEN** the log shows `23:20 [fm] firstmate ▼ [sm] gamma-mate  backoff option A`

#### Scenario: Log row in the relative form
- **WHEN** the Time setting is `relative` and the message is 3 minutes old
- **THEN** the log row starts with `3m`

#### Scenario: More messages than rows
- **WHEN** 9 messages exist and the box has 4 message rows
- **THEN** the 4 newest are shown, newest first

#### Scenario: Time advances at each refresh
- **WHEN** the message was 59 seconds old at one refresh and the next refresh is 2 seconds later
- **THEN** the row reads `59s`, then `1m`

#### Scenario: A read fails
- **WHEN** a read of the records fails
- **THEN** the rows keep the times of the last good refresh until a read succeeds
