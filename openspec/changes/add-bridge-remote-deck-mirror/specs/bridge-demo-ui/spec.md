## ADDED Requirements

### Requirement: Remote deck in the demo
The demo crew SHALL hold one remote deck, mate-remote, with 2 workers. About 30 seconds after the scenario starts, its link SHALL be lost, and about 15 seconds later the link SHALL be live again. WHILE the link is live, its time SHALL follow the clock of the page, so that the deck does not turn lost by age after the scenario ends.

#### Scenario: Demo link loss
- **WHEN** the demo has played for 35 seconds
- **THEN** mate-remote shows the link mark and its workers are dim

#### Scenario: Demo link back
- **WHEN** the demo has played for 45 seconds
- **THEN** mate-remote shows no link mark and its workers are not dim

#### Scenario: Demo left open
- **WHEN** the demo page has stayed open for 10 minutes after the scenario ended
- **THEN** the link of mate-remote is live
