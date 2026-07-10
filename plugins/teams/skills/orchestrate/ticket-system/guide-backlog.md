# Backlog.md Workflow Context

> **Install**: `npm i -g backlog.md` — binary name is `backlog`
> **Init**: `backlog init "Project Name"` (requires a git repo)

## Core Rules
- **Default**: Use `backlog` CLI for ALL task tracking — never edit task markdown files directly
- **Prohibited**: Do NOT use TodoWrite, TaskCreate, or plain markdown files for task tracking
- **Workflow**: Create task BEFORE writing code, update status when starting work
- **Plain output**: Use `--plain` for machine-readable output (non-TUI)

## Essential Commands

### Finding Work
- `backlog task list --plain` — all tasks
- `backlog task list -s "Coding" --plain` — active coding work
- `backlog task list --exclude-status "Done" --plain` — non-completed tasks
- `backlog task view <id> --plain` — detailed task view
- `backlog search "<query>" --plain` — keyword search

### Creating & Updating
- `backlog task create "<title>" -d "<description>" -t <type> --priority <high|medium|low> --plain` — new task
- `backlog task edit <id> -t "New title"` — update title
- `backlog task edit <id> -d "New desc"` — update description
- `backlog task edit <id> -s "Coding"` — update status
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

## Extended Commands

| Action | Example |
|--------|---------|
| Create with AC | `backlog task create "Feature" --ac "Must work,Must be tested"` |
| Create with plan | `backlog task create "Feature" --plan "1. Research\n2. Implement"` |
| Create with notes | `backlog task create "Feature" --notes "Initial research"` |
| Create with deps | `backlog task create "Feature" --dep task-1,task-2` |
| Create with assignee | `backlog task create "Feature" -a @sara` |
| Create with labels | `backlog task create "Feature" -l auth,backend` |
| Create sub-task | `backlog task create -p 14 "Add Login with Google"` |
| Create draft | `backlog task create "Feature" --draft` |
| Promote draft | `backlog draft promote 3.1` |
| Demote to draft | `backlog task demote <id>` |
| Add plan | `backlog task edit 7 --plan "Implementation approach"` |
| Add AC | `backlog task edit 7 --ac "New criterion,Another one"` |
| Archive | `backlog task archive 7` |
| List by parent | `backlog task list -p task-42` |
| Full create | `backlog task create "Feature" -d "Desc" -a @sara -s "To Do" -l auth --priority high --ac "Must work" --notes "Setup done" --dep task-1 -p 14` |

## Task Creation Guidelines

### Title
Clear, brief title summarizing the task in imperative form.

### Description (the "why")
Concise summary of purpose and goal — no implementation details or code snippets. Explain scope and context.

### Acceptance Criteria (the "what")
Specific, measurable outcomes defining completion. Use checkboxes (`- [ ]`).
- **Outcome-oriented**: focus on results, not methods
- **Testable**: each criterion is objectively verifiable
- **Clear**: unambiguous language

Good: `- [ ] User can successfully log in with valid credentials`
Bad: `- [ ] Add a new function handleLogin() in auth.ts`

### Recommended Task Anatomy

```markdown
# task-42 - Add GraphQL resolver

## Description (the why)
Short, imperative explanation of the goal and why it is needed.

## Acceptance Criteria (the what)
- [ ] Resolver returns correct data for happy path
- [ ] Error response matches REST
- [ ] P95 latency <= 50 ms under 100 RPS

## Implementation Plan (the how)
(Added after putting the task in progress, before implementing code)
1. Research existing patterns
2. Implement with error handling
3. Write tests
4. Benchmark performance

## Implementation Notes (for reviewers)
(Added after finishing implementation)
- Approach taken
- Technical decisions and trade-offs
- Modified files
```

### Task Breakdown Strategy
1. Identify foundational components first
2. Create tasks in dependency order (foundations before features)
3. Each task delivers value independently
4. Tasks must be **atomic** (single PR scope) and **testable**
5. Never reference future tasks — only reference tasks with lower IDs

### Quality Checklist
- [ ] Title is clear and brief
- [ ] Description explains WHY without HOW
- [ ] Each AC is outcome-focused and testable
- [ ] Task is atomic (single PR scope)
- [ ] No dependencies on future tasks

## Priority Mapping

Backlog.md uses named priorities: `high`, `medium`, `low`. The ticket-system.ts maps numeric 0-4:

| Numeric (orchestrate) | Backlog.md | Notes |
|----------------------|------------|-------|
| 0 (critical) | high | Lossy: P0 and P1 both map to high |
| 1 (high) | high | |
| 2 (medium) | medium | |
| 3 (low) | low | |
| 4 (backlog) | low | Lossy: P3 and P4 both map to low |

Reverse mapping: high->1, medium->2, low->3.

## Phase-to-Status Mapping

The orchestrate pipeline uses 6 custom statuses (auto-configured by `precheck`):

| Canonical Phase | Backlog Status |
|----------------|---------------|
| *(unstarted)* | To Do |
| coding | Coding |
| review | Review |
| testing | Testing |
| merging | Merging |
| done | Done |

## CLI Output Quirks

- **`task complete`** physically moves the task markdown file to a completed folder — not just a status change
- **`ready`** is approximated via `--exclude-status "Done"` — no native "unblocked" filter
- **`blocked`** is approximated via `backlog sequence list` — shows dependency execution order but no direct "blocked" filter
- **Comment timestamps**: Backlog.md may or may not stamp timestamps on comments automatically — if unavailable, ticket-system.ts uses `null` for `created_at` in JSON output

## Common Workflows

**Starting work:**
```bash
backlog task list --exclude-status "Done" --plain   # Find available tasks
backlog task view <id> --plain                       # Review task details
backlog task edit <id> -s "Coding"                   # Claim it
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

Precheck auto-configures the 6 custom statuses in `.backlog/config.yml`. If statuses are missing or wrong, precheck writes them.
