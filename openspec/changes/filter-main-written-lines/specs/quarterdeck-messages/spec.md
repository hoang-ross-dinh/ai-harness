## ADDED Requirements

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
