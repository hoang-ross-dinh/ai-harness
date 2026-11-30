## ADDED Requirements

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
