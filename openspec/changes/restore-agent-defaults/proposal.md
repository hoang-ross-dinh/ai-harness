## Why

The agents `fm-coder` and `fm-reviewer` replace the default Claude Code system prompt, so a worker under them loses some default text. The captain chose to restore three rules in both bodies: a plain code reference tied to a commit, work that continues after context compaction, and no memory files.

## What Changes

1. **Code references.** Each body tells the agent to cite code as `path:line`, relative to the repository root, with `path:136-140` for several lines. The agent writes one `Code at <short sha>:` line above the references. No body holds a web link or a web link format.
2. **Compaction.** Each body tells the agent to keep going after context compaction and not to stop early.
3. **Memory.** Each body tells the agent not to write memory files.
4. **Tests.** `tests/agents.test.sh` fails when a body loses any of the three rules, or gains a web link format.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `crew-agents`: three added requirements.

## Impact

- Changed: `plugins/fm-agents/agents/fm-coder.md`, `plugins/fm-agents/agents/fm-reviewer.md`, `plugins/fm-agents/tests/agents.test.sh`.
- The repository is public. The files hold no host, company name or ticket key.
