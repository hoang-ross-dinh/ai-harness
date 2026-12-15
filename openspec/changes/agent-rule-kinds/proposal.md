## Why

The agents `fm-coder` and `fm-reviewer` read every rule file of two folders before each task. Most files do not apply to the work at hand. The captain chose to load rule files by kind of work.

## What Changes

1. **Script.** `scripts/load-agent-rules.sh <agent> <kind>...` prints the rule files in a fixed order: `_common`, then each kind folder in the order given, then the agent folder. Each file follows a heading with its path.
2. **Kinds.** A kind is a folder under `_common/kinds/`. A new kind is a new folder and needs no script change. An unknown kind is an error that lists the known kinds.
3. **Agent bodies.** Each agent decides the kinds up front, runs the script before other work, and names the kinds and the rule files in its report. The gap rule stays.
4. **Precedence.** Kind folders rank between the agent folder and `_common`.
5. **Tests.** `tests/load-agent-rules.test.sh` covers the script. `tests/agents.test.sh` covers the agent wording.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `crew-agents`: rule loading by kind, and precedence with kind folders.

## Impact

- Added: `plugins/firstmate-extensions/scripts/load-agent-rules.sh`, `plugins/firstmate-extensions/tests/load-agent-rules.test.sh`.
- Changed: both agent bodies, `tests/agents.test.sh`, `package.json`.
- The rule content files live outside the repository and are not part of this change.
