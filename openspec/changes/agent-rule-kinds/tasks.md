## 1. Script

- [x] 1.1 `scripts/load-agent-rules.sh`: order, headings, unknown-kind error, missing folders, `FM_AGENTS_ROOT` override.

## 2. Agent bodies

- [x] 2.1 `fm-coder.md` and `fm-reviewer.md`: decide kinds up front, run the script, name kinds and files in the report, keep the gap rule, add the kind folders to precedence.

## 3. Tests

- [x] 3.1 `tests/load-agent-rules.test.sh` with synthetic files in a temp folder.
- [x] 3.2 `tests/agents.test.sh` follows the new wording. `package.json` runs the new test.
- [x] 3.3 The plugin gate: `npm test` in `plugins/firstmate-extensions`.
- [x] 3.4 A scan of the added lines for company data.

## 4. Delivery

- [ ] 4.1 Archive the change as its own docs commit when it lands.
