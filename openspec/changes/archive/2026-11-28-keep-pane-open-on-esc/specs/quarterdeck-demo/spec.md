## MODIFIED Requirements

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
