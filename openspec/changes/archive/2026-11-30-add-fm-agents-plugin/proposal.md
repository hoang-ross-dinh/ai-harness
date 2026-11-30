## Why

Crew workers that code or review run on the default Claude Code system prompt plus a long instruction text. The captain wants two general agents, `fm-coder` and `fm-reviewer`, to be the main thread of those workers. Each agent holds only the core of its role and loads local convention files, so one agent definition serves every project and no private rule enters this public repository.

## What Changes

The captain released a finished grill (decisions D1 to D17) and said to start. This change covers the plugin half. The firstmate repo change (dispatch `agent` field, spawn settings, shorter briefs) is a separate task.

1. **D2, a new plugin `fm-agents`** with the agents `fm-coder` and `fm-reviewer`. Both set `model: inherit`, so the dispatch rule's model wins.
2. **D13 to D15, general bodies.** Each body holds the role, the principles, the loading rule and a default loop that names no skill. `fm-coder` has a six-step loop. `fm-reviewer` has a five-step loop that ends in a verdict of APPROVE or CHANGES with findings ranked by impact.
3. **D7, `fm-reviewer` keeps all tools** and never edits, commits or stages the reviewed code. It may write a review report file.
4. **D9, D10, D16, layered conventions.** Each agent reads every `*.md` in `~/.config/harness/agents/_common/`, then every `*.md` in `~/.config/harness/agents/<agent>/`. An extension file may replace the default loop.
5. **D12, D17, gaps and conflicts.** A missing, empty or `TODO` convention is reported and work continues. The precedence is the task instructions, the project `CLAUDE.md` or `AGENTS.md`, `<agent>/`, `_common/`, then the body. The agent reports each conflict it resolved.
6. **D11, a scaffold-only setup script** creates the three directories with template files (headings and `TODO` placeholders) and never overwrites an existing file.

## Capabilities

### New Capabilities
- `crew-agents`: the two agents, their loading and precedence rules, and the setup script.

### Modified Capabilities
None.

## Impact

- New: `plugins/fm-agents/` (plugin manifest, two agent files, `scripts/setup-agents.sh`, two shell tests, `package.json`).
- `.claude-plugin/marketplace.json` registers the plugin. `README.md` documents it.
- The repository is public. The agent bodies and the templates hold no company name, host, ticket key, branch or merge request rule, or credential. The private rules live only in `~/.config/harness/agents/` on the captain's machine.
- Not in this change: the firstmate dispatch `agent` field, the spawn settings key, read access to the conventions directory, the scratch test launch and the dispatch config update.
