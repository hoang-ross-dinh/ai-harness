## ADDED Requirements

### Requirement: Permission marker
The plugin SHALL carry a command hook script, `scripts/attention.sh`, registered in the `hooks` block of `hooks/hooks.json`. WHEN a Claude Code `Notification` event with matcher `permission_prompt` fires and `FM_TASK_INBOX` is set, the script SHALL write the file `$FM_TASK_INBOX.attention` with two lines, `at=<epoch seconds>` and `message=<one line>`. WHEN `PostToolUse`, `UserPromptSubmit` or `Stop` fires and `FM_TASK_INBOX` is set, the script SHALL remove that file. WHILE `FM_TASK_INBOX` is unset, or the directory of the marker does not exist, the script SHALL do nothing. The script SHALL write and remove only the marker, print nothing and always exit 0. The mod SHALL read `state/<id>.inbox.attention` for each agent like the other state files and SHALL NOT write it.

#### Scenario: Prompt then approval
- **WHEN** a worker with `FM_TASK_INBOX` set shows a permission prompt, and the captain approves and the tool runs
- **THEN** the marker exists while the prompt shows and is removed after the tool runs

#### Scenario: Not a firstmate launch
- **WHEN** a session has no `FM_TASK_INBOX` and a permission prompt shows
- **THEN** the script writes nothing and exits 0

#### Scenario: Unreadable marker
- **IF** the marker is missing, has no numeric `at`, or cannot be read
- **THEN** the mod SHALL treat the agent as having no marker
