## 1. Agent bodies

- [x] 1.1 `fm-coder.md`: add the path:line rule with the `Code at <short sha>:` line, the compaction line and the no-memory-files line.
- [x] 1.2 `fm-reviewer.md`: the same section, with the reviewed head as the hash source.

## 2. Tests

- [x] 2.1 `tests/agents.test.sh`: fail when a body loses the path:line rule, the range form, the `Code at <short sha>:` line, the short hash derivation, the compaction line or the no-memory-files line, or gains a web link format. A negative run on a copy of `fm-coder.md` failed the matching checks.
- [x] 2.2 The plugin gate: `npm test` in `plugins/fm-agents` (agents test, setup test, `claude plugin validate .`).
- [x] 2.3 A scan of the whole diff for company names, hosts, ticket keys, URLs and credentials.
- [ ] 2.4 A live run under `claude --agent` to see a worker obey the rules. Not run: it belongs to the firstmate scratch test.
- [ ] 2.5 Tests of the other plugins. Not run: this change does not touch them.

## 3. Delivery

- [x] 3.1 Archive the change as its own docs commit.
