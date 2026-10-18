## 1. Hook script and its tests

- [x] 1.1 Add `scripts/attention.sh` (`set`, `clear`) and register it in `hooks/hooks.json` for Notification `permission_prompt`, PostToolUse, UserPromptSubmit and Stop.
- [x] 1.2 Add `tests/attention.test.sh`: set, clear, no-op without `FM_TASK_INBOX`, other notification type, missing directory, bad input.
- [x] 1.3 Review fixes F1 to F9: session-keyed clear, more clear events, escaped quotes, absolute path only, quiet stderr, temp file and rename, full test guards, `npm test` runs both tests, no spawn on a clear with no marker.

## 2. Feed and waiting diamond

- [x] 2.1 Read `state/<id>.inbox.attention` in the reader and parse it in the feed.
- [x] 2.2 Show `◆` with reason `permission` unless the marker is older than the last activity. Add tests.
- [x] 2.3 Review fixes of group 2: agent-keyed clear, newest status time, safe integers, marker dropped on a failed read, more tests, row text `permission: Bash`.

## 3. Delivery and docs

- [x] 3.1 Document the user-level setting and the tests in the README and design. Bump `plugin.json` to 0.2.0.
- [x] 3.2 Run `openspec validate --all`.

## 4. Live run

- [x] 4.1 Trigger a real permission prompt in a throwaway session with `FM_TASK_INBOX` set and show the diamond. Done: see the live-run notes in design.md.
