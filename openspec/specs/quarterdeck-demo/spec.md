# quarterdeck-demo Specification

## Purpose
Play a synthetic, read-only demo scenario by command.
## Requirements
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
- WHEN the pane closes in any way (a second command, or a pane the host dropped), the mod SHALL stop the demo timer and cancel every flight.
- WHEN the captain runs `/quarterdeck-demo` while the live pane is open, the mod SHALL close the live pane and start the demo.
- WHEN the captain runs `/quarterdeck` while the demo runs, the mod SHALL close the demo first and then open the live pane.
- WHILE the demo pane is open, WHEN the captain presses Esc, the mod SHALL keep the pane open and the demo SHALL go on. The commands are the way to close it.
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

#### Scenario: Esc during the demo
- **WHEN** the demo runs and the captain presses Esc
- **THEN** Claude Code takes the Esc, and the demo pane stays open and keeps playing

