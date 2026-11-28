## MODIFIED Requirements

### Requirement: Open and close the pane
WHEN the captain runs `/quarterdeck`, the mod SHALL open the live quarterdeck pane if it is closed or if the demo runs (after the demo closes), and close it if the live pane is open. The command SHALL run while Claude is working. WHILE the live pane is open, WHEN the captain presses Esc, the mod SHALL keep the pane open, because the pane takes no focus and that Esc is meant for Claude Code. The captain closes the live pane with `/quarterdeck`.

#### Scenario: Toggle
- **WHEN** the captain runs `/quarterdeck` twice
- **THEN** the pane opens after the first run and closes after the second

#### Scenario: Esc while the live pane is open
- **WHEN** the live pane is open and the captain presses Esc
- **THEN** Claude Code takes the Esc (it stops the work in progress) and the live pane stays open

#### Scenario: Command closes the live pane
- **WHEN** the live pane is open and the captain runs `/quarterdeck`
- **THEN** the live pane closes and the polling stops
