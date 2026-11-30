## 1. Rename

- [x] 1.1 `git mv plugins/fm-agents plugins/firstmate-extensions`.
- [x] 1.2 Update the name and paths in `plugin.json`, `package.json`, `.claude-plugin/marketplace.json` and `README.md`.
- [x] 1.3 A grep of the repository for `fm-agents` finds only the archive and the `Purpose` line of the `crew-agents` spec, which names the archived change `add-fm-agents-plugin`.
- [x] 1.4 Bump the plugin version to 0.1.1.

## 2. Verification

- [x] 2.1 `npm test` in `plugins/firstmate-extensions`: 55 checks pass (agents test, setup test, `claude plugin validate .`).
- [x] 2.2 `npm test` in `plugins/firstmate-quarterdeck` and `claude plugin validate` on the repository root and on `plugins/teams` pass. The `teams` plugin has no test script.
- [x] 2.3 A scan of the whole diff for company names, hosts, ticket keys, URLs and credentials.

## 3. Naming check (Claude Code 2.1.332)

Docs: code.claude.com sub-agents, settings reference, hooks and plugin components.
- A plugin agent has the scoped name `<plugin>:<agent>`. The agents of this plugin load as `firstmate-extensions:fm-coder` and `firstmate-extensions:fm-reviewer`. The `agents` list of the session init message and the `--agent` error text show only the scoped names.
- The docs say a plugin agent must be addressed by the scoped name when two plugins provide the same bare name. The `SubagentStart` hook reports the scoped name as the agent type.
- Local check: `claude --plugin-dir plugins/firstmate-extensions --agent <name> -p ...` in a throwaway git repo with no content.
  - `--agent fm-coder`: accepted, and the session answered with the role line `You are a coder.` from the agent body.
  - `--agent firstmate-extensions:fm-coder`: accepted, with the same answer.
  - `--agent nosuch`: refused with `not found. Available agents: ... firstmate-extensions:fm-coder ...`.
- The bare name resolves while only one agent has that name. The scoped name always resolves. The `agent` settings key has the same type (a string, the agent name), so it takes the same two forms. This key was not run, because the check may not write settings files.
- The docs say the name appears as `@<name>` in the startup header. A non-interactive run does not draw the header, so the exact header text for a plugin agent was not observed.
- Advice: use `firstmate-extensions:fm-coder` at spawn. It stays correct if another plugin adds an `fm-coder`.

## 4. Delivery

- [x] 4.1 Archive the change as its own docs commit.
