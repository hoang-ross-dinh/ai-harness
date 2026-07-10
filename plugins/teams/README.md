# teams

Agent orchestration system that combines a configurable ticket tracking system with parallel agent teams for implementing tickets and epics.

## Skill: orchestrate

Invoke with `/orchestrate` or trigger phrases like "orchestrate", "implement PROJ-xxxx", "work on PROJ-xxxx".

### Pipeline Modes

- **Fast path**: Orchestrator → Coder → Reviewer → QC (single ticket, quick turnaround)
- **Full pipeline**: Orchestrator → Tech Lead → Coder + QA (parallel) → Reviewer → QC → Shipper (epics, complex work)

### Agent Roles

| Role | Description |
|------|-------------|
| Tech Lead (TL) | Decomposes tickets, defines file ownership, verifies QC coverage |
| Coder (CD) | Implements on feature branch, writes unit tests, fixes review feedback |
| QA | Writes test plan (parallel with Coder) |
| Reviewer (R) | Code review with APPROVED/REJECTED verdicts |
| QC | Executes test suite, reports pass/fail |
| Shipper (SP) | Creates merge request |

### Prerequisites

- **Node 22+** — scripts use `--experimental-strip-types` for TypeScript
- **beads** (`bd` CLI) or **backlog** — ticket tracking system (configurable in config.yaml)

### Configuration

Override defaults by placing a config file at `{CWD}/.claude/orchestrate-config.yaml` or using `--config <path>`.

The config supports:
- Team role models and agent types
- Pipeline mode hints (auto/fast/full)
- Ticket system provider selection
- Skill registry for role-specific skill injection
- Convention assignments per role
