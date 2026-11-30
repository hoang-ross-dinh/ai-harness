# ai-skills

Personal Claude Code plugin marketplace for agent orchestration and productivity workflows.

## Installation

```bash
/plugin marketplace add <repo-url>
```

Then install individual plugins:

```bash
/plugin install teams@hoang-ai-skills
```

## Plugins

### teams

Agent orchestration system combining a configurable ticket tracking system with parallel agent teams for implementing tickets and epics with a full code review pipeline.

**Roles**: Tech Lead, Coder, Reviewer, QA, QC, Shipper

**Pipelines**:
- **Fast path**: Orchestrator → Coder → Reviewer → QC
- **Full pipeline**: Orchestrator → Tech Lead → Coder + QA → Reviewer → QC → Shipper

See [plugins/teams/README.md](plugins/teams/README.md) for details.

### firstmate-extensions

General `fm-coder` and `fm-reviewer` agents for crew workers. Each agent holds only its role, principles and a default loop. It reads convention files from `~/.config/harness/agents/` (`_common/`, then its own directory) before other work, and those files extend or replace the loop.

Run `plugins/firstmate-extensions/scripts/setup-agents.sh` once to create the directories with template files. The script never overwrites an existing file. Fill the `TODO` placeholders by hand.

Run the tests with `npm test` in `plugins/firstmate-extensions`.
