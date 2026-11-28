# quarterdeck-activation Specification

## Purpose
Turn the Quarterdeck mod on by environment variable or repository setting, and open or close its pane.
## Requirements
### Requirement: Activation by environment variable
The mod SHALL be active only while the environment variable `FM_QUARTERDECK` equals `1`. WHEN the variable is absent or has another value, the mod SHALL register no command, start no timer and draw nothing.

#### Scenario: Variable set
- **WHEN** a session starts with `FM_QUARTERDECK=1`
- **THEN** the `/quarterdeck` command is in the command list

#### Scenario: Variable absent
- **WHEN** a session starts without `FM_QUARTERDECK`
- **THEN** the `/quarterdeck` command is not registered and no pane opens

### Requirement: Repository setting turns the mod on
The captain's Claude Code settings SHALL set `FM_QUARTERDECK` to `1` in `env`, and SHALL enable the plugin `firstmate-quarterdeck` from the marketplace `hoang-ai-skills`.

#### Scenario: Session started in this repository
- **WHEN** the captain starts Claude Code in a trusted folder that holds the settings (pending task 1.3)
- **THEN** the mod loads and `/quarterdeck` is available without a `--plugin-dir` flag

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

