## 1. Hook script and its tests

- [x] 1.1 Add `scripts/attention.sh` (`set`, `clear`) and register it in `hooks/hooks.json` for Notification `permission_prompt`, PostToolUse, UserPromptSubmit and Stop.
- [x] 1.2 Add `tests/attention.test.sh`: set, clear, no-op without `FM_TASK_INBOX`, other notification type, missing directory, bad input.

## 2. Feed and waiting diamond

- [ ] 2.1 Read `state/<id>.inbox.attention` in the reader and parse it in the feed.
- [ ] 2.2 Show `◆` with reason `permission` unless the marker is older than the last activity. Add tests.

## 3. Delivery and docs

- [ ] 3.1 Document the user-level setting in the README and design.
- [ ] 3.2 Run `openspec validate --all`.

## 4. Live run

- [ ] 4.1 Trigger a real permission prompt in a throwaway session with `FM_TASK_INBOX` set and show the diamond.
