## 1. Plugin

- [x] 1.1 `plugins/fm-agents/.claude-plugin/plugin.json` and the entry in `.claude-plugin/marketplace.json`.
- [x] 1.2 `agents/fm-coder.md` and `agents/fm-reviewer.md`: `model: inherit`, general body, loading rule, precedence, default loop, no skill name.
- [x] 1.3 `scripts/setup-agents.sh`: scaffold only, never overwrites, one `created` or `kept` line per file.
- [x] 1.4 README section for the plugin.

## 2. Tests

- [x] 2.1 `tests/setup.test.sh`: temporary `HOME`, creates the directories and templates, re-run keeps filled files and a dangling symlink, no internal data in templates.
- [x] 2.2 `tests/agents.test.sh`: the agent files against the requirements (model, tools, loop steps, precedence, loading rule, no skill name, no internal data).
- [x] 2.3 The plugin gate: `claude plugin validate .` in the plugin directory and in the repository root, and `npm test` in the plugin directory.
- [x] 2.4 A scan of the whole diff for company names, hosts, ticket keys, URLs and credentials.
- [ ] 2.5 A live run of an `fm-coder` or `fm-reviewer` session under `claude --agent`. Not run in this task: the scratch test launch (the system-prompt effect, the model precedence, the read of `_common/`) belongs to the firstmate change.

## 3. Delivery

- [x] 3.1 Archive the change as its own docs commit.
