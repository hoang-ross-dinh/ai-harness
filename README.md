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
