# Backlog.md Workflow Context

> **Install**: `npm i -g backlog.md` — binary name is `backlog`
> **Init**: `backlog init "Project Name"` (requires a git repo)

## Core Rules
- **Default**: Use `backlog` CLI for ALL task tracking — never edit task markdown files directly
- **Prohibited**: Do NOT use TodoWrite, TaskCreate, or plain markdown files for task tracking
- **Workflow**: Create task BEFORE writing code, update status when starting work
- **No `--json`**: Use `--plain` for machine-readable output — there is no JSON flag

## Essential Commands

### Finding Work
- `backlog task list --plain` — all tasks
- `backlog task list -s "In Progress" --plain` — active work
- `backlog task list --exclude-status "Done" --plain` — non-completed tasks
- `backlog task view <id> --plain` — detailed task view
- `backlog search "<query>" --plain` — keyword search

### Creating & Updating
- `backlog task create "<title>" -d "<description>" -t <type> --priority <high|medium|low> --plain` — new task
- `backlog task edit <id> -t "New title"` — update title
- `backlog task edit <id> -d "New desc"` — update description
- `backlog task edit <id> -s "In Progress"` — update status
- `backlog task edit <id> --priority medium` — update priority
- `backlog task complete <id>` — mark complete (physically moves file to completed folder)

### Comments (immutable append-only)
- `backlog task edit <id> --comment "<message>" --comment-author <role>` — add comment
- Comments are stored as `---`-delimited blocks in the task file
- Cannot be edited or deleted once added

### Dependencies
- `backlog task edit <id> --dep <depends-on-id>` — add dependency
- `backlog task edit <id> --depends-on <id1>,<id2>` — multiple deps
- `backlog sequence list --plain` — topological execution order

### Labels
- `backlog task edit <id> --add-label "<label>"` — add label
- `backlog task edit <id> --remove-label "<label>"` — remove label

### Notes
- `backlog task edit <id> --notes "<content>"` — replace notes section
- `backlog task edit <id> --append-notes "<content>"` — append to notes

### Project Health
- `backlog overview` — project statistics
- `backlog --version` — verify installation

## Priority Mapping

Backlog.md uses named priorities: `high`, `medium`, `low`. The ticket-system.ts maps numeric 0-4:

| Numeric (orchestrate) | Backlog.md | Notes |
|----------------------|------------|-------|
| 0 (critical) | high | Lossy: P0 and P1 both map to high |
| 1 (high) | high | |
| 2 (medium) | medium | |
| 3 (low) | low | |
| 4 (backlog) | low | Lossy: P3 and P4 both map to low |

Reverse mapping (for `show --json`): high→1, medium→2, low→3.

## Phase-to-Status Mapping

| Canonical Phase | Backlog Status |
|----------------|---------------|
| coding | In Progress |
| review | In Progress |
| testing | In Progress |
| done | Done |
| merging | In Progress |

Default statuses: "To Do", "In Progress", "Done" (configurable via `backlog config`).

## CLI Output Quirks

- **No `--json` flag** — use `--plain` for machine-readable (non-TUI) output
- **`task complete`** physically moves the task markdown file to a completed folder — not just a status change
- **`ready`** is approximated via `--exclude-status "Done"` — no native "unblocked" filter
- **`blocked`** is approximated via `backlog sequence list` — shows dependency execution order but no direct "blocked" filter
- **Comment timestamps**: Backlog.md may or may not stamp timestamps on comments automatically — if unavailable, ticket-system.ts uses `null` for `created_at` in JSON output

## Common Workflows

**Starting work:**
```bash
backlog task list --exclude-status "Done" --plain   # Find available tasks
backlog task view <id> --plain                       # Review task details
backlog task edit <id> -s "In Progress"              # Claim it
```

**Completing work:**
```bash
backlog task complete <id>                           # Mark complete
git add . && git commit -m "..."                     # Commit code changes
git push                                             # Push to remote
```

**Creating dependent work:**
```bash
backlog task create "Implement feature X" -d "Description" --priority high --plain
backlog task create "Write tests for X" -d "Description" --priority medium --plain
backlog task edit <tests-id> --dep <feature-id>      # Tests depend on feature
backlog sequence list --plain                         # Verify order
```

## Precheck Diagnostics

If `ticket-system.ts precheck` fails for backlog:
- `backlog --version` — verify installed
- `git rev-parse --git-dir` — verify git repo exists
- `backlog config list` — check project configuration
- `backlog init "Project Name"` — initialize if needed
