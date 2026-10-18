## ADDED Requirements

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
