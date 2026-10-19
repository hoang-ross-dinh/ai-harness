# quarterdeck-feed Specification

## Purpose
Read the firstmate records as a read-only live feed, with a warning outside a firstmate home.
## Requirements
### Requirement: Read-only live feed
The firstmate home SHALL be the session working directory (`$.session.cwd()`, read at the session start and each time the live pane opens), and only when `bin/fm-session-start.sh` and `AGENTS.md` exist in it. A second mate home counts: WHEN it has no `data/secondmates.md`, the mod SHALL show its own records, as one deck named after the directory with the agents of its own `state/` as workers. The mod SHALL read the records of the main home and of every second-mate home listed in `data/secondmates.md` at the refresh interval (2 seconds by default, see the Refresh requirement) while the pane is open, and SHALL NOT read them while the pane is closed. The mod SHALL NOT write any record, send any message or change any tmux window. One feed module SHALL own all parsing of record formats.

#### Scenario: Pane closed
- **WHEN** the pane is closed
- **THEN** no record is read and no timer runs

#### Scenario: Not a firstmate home
- **WHEN** the live pane opens and the session working directory has no `bin/fm-session-start.sh` or no `AGENTS.md`
- **THEN** the mod SHALL NOT poll and the pane shows one line: `quarterdeck is off: <dir> is not a firstmate home`

#### Scenario: Second mate home
- **WHEN** the session working directory is a second mate home (both files, no `data/secondmates.md`)
- **THEN** the live pane works and shows the records of that home

### Requirement: Warning in a directory that is no firstmate home
WHILE `FM_QUARTERDECK` equals `1` and the session working directory is not a firstmate home, the live `/quarterdeck` SHALL stay off. The mod SHALL show the warning `quarterdeck is off: <dir> is not a firstmate home` once per session, as a toast at the session start (the mods API `$.ui.toast`), and SHALL show the same text, cut to the pane width, as the one line of the live pane. The mod SHALL NOT write to the process stdout. `/quarterdeck-demo` and `/quarterdeck-settings` SHALL work in any directory, because they read no record.

#### Scenario: Plain directory
- **WHEN** a session starts with `FM_QUARTERDECK=1` in a directory with neither marker file
- **THEN** one toast shows the warning, the live pane shows it as its one line, no record is read, and a second open of the pane shows no second toast

#### Scenario: Unreadable record
- **IF** a record file is missing or does not parse
- **THEN** the mod SHALL skip that record, show the last known state, and SHALL NOT stop the refresh

### Requirement: One data source seam
The pane SHALL take a data source and a refresh interval as arguments, and no other part of the pane SHALL know where the records come from. A data source SHALL be an object with one method, `read()`, that returns a promise of the raw records that `buildCrew` takes (the second-mate list text, the window list, and for each home the meta, status, busy-state and inbox texts), or null when nothing can be shown yet. A data source MAY have a `mode` that the pane draws in place of the stored mode. The live pane SHALL use `FileDataSource` (the reader on the firstmate home) at the refresh the settings give.

#### Scenario: Live pane unchanged
- **WHEN** the live pane opens
- **THEN** it reads the same files as before the seam, at the stored refresh, and draws the same crew

#### Scenario: Another source
- **WHEN** the pane gets another data source that returns records in the same shape
- **THEN** the pane, the feed and the drawing run with no other change

### Requirement: Refresh setting
The Motion section SHALL have a Refresh row, after the Blink row, with the choices `1s`, `2s`, `5s` and `10s`, with the saved choice marked `✓`. The mod SHALL keep the choice in `$.store` under `refresh`, and the default SHALL be `2s`. WHILE the stored value names no choice, the mod SHALL use `2s`. The choice SHALL set the interval at which the live pane reads the firstmate records. WHEN the captain presses Enter on a choice, the mod SHALL store it and close the pane, and the live pane, if open, SHALL take the new interval at its next refresh, with no reopen. The choice SHALL NOT change the 83 ms flight frames, the blink steps or the interval of the demo. The row SHALL have no note under it, and every line of the row SHALL fit the pane.

#### Scenario: Slower refresh
- **WHEN** the captain presses Enter on `10s` while the live pane is open and has read the records every 2 s
- **THEN** the store holds `10s` under `refresh`, the next read still comes at the old rhythm, and the reads after it are 10 s apart

#### Scenario: Unknown stored value
- **WHEN** the store holds `3s` under `refresh`
- **THEN** the records are read every 2 s

### Requirement: Permission marker
The plugin SHALL carry a command hook script, `scripts/attention.sh`, registered in the `hooks` block of `hooks/hooks.json`. WHEN a Claude Code `Notification` event with matcher `permission_prompt` fires and `FM_TASK_INBOX` is set, the script SHALL write the file `$FM_TASK_INBOX.attention` with three lines, `at=<epoch seconds>`, `session=<session_id>`, `agent=<agent_id>` (empty for the main agent) and `message=<one line>`, through a temp file and a rename. WHEN `PostToolUse`, `PostToolUseFailure`, `PermissionDenied`, `UserPromptSubmit`, `Stop`, `StopFailure` or `SessionEnd` fires and `FM_TASK_INBOX` is set, the script SHALL remove that file only when the `session_id` and the `agent_id` of the hook equal the `session` and the `agent` of the marker. WHILE `FM_TASK_INBOX` is unset or not an absolute path, or the directory of the marker does not exist, the script SHALL do nothing. The script SHALL write and remove only the marker, print nothing and always exit 0. The mod SHALL read `state/<id>.inbox.attention` for each agent like the other state files and SHALL NOT write it.

#### Scenario: Prompt then approval
- **WHEN** a worker with `FM_TASK_INBOX` set shows a permission prompt, and the captain approves and the tool runs
- **THEN** the marker exists while the prompt shows and is removed after the tool runs

#### Scenario: Denied prompt
- **WHEN** the captain denies the prompt and the tool fails, or a stop or an error ends the turn
- **THEN** a `PostToolUseFailure`, `PermissionDenied`, `Stop` or `StopFailure` hook of the same session removes the marker
- **AND** WHEN the captain denies the prompt and Claude Code only interrupts the turn (no clear event fires), the marker stays until the next `UserPromptSubmit` of the session

#### Scenario: Another session or agent
- **WHEN** a hook of another session, or of another agent (a subagent against the parent, or the reverse), fires while the marker waits
- **THEN** the marker stays

#### Scenario: Subagent prompt
- **WHEN** a subagent shows a permission prompt and the captain approves, and its tool runs
- **THEN** the `PostToolUse` of that subagent removes the marker

#### Scenario: Not a firstmate launch
- **WHEN** a session has no `FM_TASK_INBOX` and a permission prompt shows
- **THEN** the script writes nothing and exits 0

#### Scenario: Unreadable marker
- **IF** the marker is missing, has no numeric `at`, or cannot be read
- **THEN** the mod SHALL treat the agent as having no marker

