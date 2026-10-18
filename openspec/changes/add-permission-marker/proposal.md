## Why

A Claude Code permission prompt leaves no firstmate record. A second mate that waits for the captain's permission has a busy-state of `busy` and no open `needs-decision`, so the quarterdeck draws a green `●` where the captain needs the yellow `◆`.

## What Changes

- Add a small command hook script, `scripts/attention.sh`, that the plugin carries in its standard `hooks` block beside the `modules` entry:
  - `Notification` with matcher `permission_prompt` writes the marker `$FM_TASK_INBOX.attention` (time and message).
  - `PostToolUse`, `UserPromptSubmit` and `Stop` remove the marker.
  - The script acts only when `FM_TASK_INBOX` is set, and it always exits 0.
- The feed reads `state/<id>.inbox.attention` for each agent. The agent shows the waiting mark `◆` with the reason `permission`, unless the marker is older than the last activity of the agent.
- The mod stays read only. Only the hook script writes, and only the marker file.

## Capabilities

### Modified Capabilities
- `quarterdeck-feed`: the permission marker (writer hook and reader).
- `quarterdeck-layout`: the waiting mark also means a pending permission prompt.

## Impact

- New: `plugins/firstmate-quarterdeck/scripts/attention.sh`, `tests/attention.test.sh`. Changed: `hooks/hooks.json`, `hooks/feed.js`, `hooks/reader.js`, tests, README.
- No change to firstmate scripts or record formats. The marker is a new file beside `state/<id>.inbox`.
- Delivery needs the plugin enabled at user level (see design).
