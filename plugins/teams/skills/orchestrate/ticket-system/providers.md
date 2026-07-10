# Ticket System Provider Reference

> On-demand reference for provider-specific operational context.
> For CLI commands, see `scripts-reference.md`. For direct CLI debugging, see `guide-beads.md` / `guide-beans.md`.

## Provider: Beads

### Pre-check Diagnostics

When `ticket-system.ts precheck` fails for beads, these manual diagnostics help:
- `bd dolt show` — connection config
- `which dolt` — verify dolt installed
- `bd dolt killall` — clean up orphan processes
- `bd dolt status` — PID, port, logs

### Setup

- Single-repo: `bd init --prefix <project-prefix>`
- Cross-repo epics: `mkdir ~/.beads-planning && cd ~/.beads-planning && git init && bd init --prefix epic`, then `export BEADS_DIR=~/.beads-planning/.beads`

### CLI Output Quirks

- `show` returns `data` as an **array** (e.g., `data: [{id, title, ...}]`), not a single object — callers index `data[0]`
- Commands `claim`, `comment`, `set-state`, `notes`, `tag`, `dep-tree`, `close` return `raw` (plain text), not `data` (parsed JSON) — `bd` doesn't output JSON for these operations
- `close` enforces dependency ordering — fails with a clear error listing open blockers if the ticket has unresolved dependencies. Close blockers first.

### Report Data Sourcing

- Activity log: `$TICKET_CLI comments <id> --json` — structured, timestamped, author-attributed
- State history: `bd show <id>` — state transitions in metadata
- Tags: `bd label list <id>` — review cycle count, handler assignments
- Notes (QA plan): `bd show <id>` — notes field
- Lead time: creation and close timestamps from `bd show <id>`

### Session Handoff

```
bd list --json              # Full state snapshot
bd dep tree <epic-id>       # Visual progress
bd ready --json             # What's unblocked?
bd show <id>                # Read notes, metadata
bd comments <id> --json     # Agent activity log
```

---

## Provider: Beans (DEPRECATED — use backlog instead)

### Pre-check Diagnostics

Beans has no server dependency. If `ticket-system.ts precheck` fails:
- `beans version` — verify installed
- `git rev-parse --git-dir` — verify git repo
- `beans init --prefix <project-prefix>` — initialize if needed

### Limitations & Workarounds

| Limitation | Workaround |
|-----------|-----------|
| No immutable comments channel | Body-append with role in header (handled by ticket-system.ts) |
| No `--author` flag | Role embedded in appended text header (handled by ticket-system.ts) |
| No tags/labels | Track review cycles in comments |
| No phase state machine | Phase-to-status mapping (handled by ticket-system.ts) |
| No `dep tree` visualization | Use ready/blocked commands |
| No `--external-ref` flag | Jira ID stored in description (handled by ticket-system.ts) |
| No `--append-notes` | QA uses comment with "QA Test Plan" header |

### CLI Output Quirks

- `ready` and `blocked` return `data: null` (not `[]`) when empty — callers should treat null as empty array
- beans requires named priorities (`critical`/`high`/`normal`/`low`/`deferred`), not numeric

### Phase-to-Status Mapping

| Canonical Phase | beans Status |
|----------------|-------------|
| coding | in-progress |
| review | in-progress |
| testing | in-progress |
| done | completed |
| merging | in-progress |

### Report Data Sourcing

- Activity log: Parse `## [role] timestamp` body sections from `beans show <id>`
- State transitions: Parse `## [Phase: X]` entries from body — less structured than beads
- Review cycles: Count "Review cycle: N" entries in body
- Notes (QA plan): Parse "## [qa] QA Test Plan" section from body
- Lead time: Created/updated timestamps from `beans show <id>`
- **Note**: Report quality degrades compared to beads — body parsing is best-effort

### Session Handoff

```
beans list --json               # Full state snapshot
beans list --json --ready       # What's unblocked?
beans list --json --is-blocked  # What's waiting?
beans show <id>                 # Ticket details + body (contains comments)
```

---

## Provider: Backlog.md (backlog)

### Pre-check Diagnostics

When `ticket-system.ts precheck` fails for backlog, these manual diagnostics help:
- `backlog --version` — verify installed
- `git rev-parse --git-dir` — verify git repo exists
- `backlog config list` — check project configuration
- `backlog init "Project Name"` — initialize if needed

### Custom Statuses

Backlog uses 6 custom statuses matching the canonical pipeline phases: `To Do`, `Coding`, `Review`, `Testing`, `Merging`, `Done`. These are auto-configured by `precheck` in `.backlog/config.yml`.

### CLI Output Quirks

- Use `--plain` for machine-readable (non-TUI) output
- `task complete` physically moves the task markdown file to a completed folder — not just a status change
- `ready` uses `--exclude-status "Done"` — no native "unblocked" filter
- `blocked` derived from `sequence list` — shows dependency execution order, best-effort

### Report Data Sourcing

- Activity log: parse comment blocks (`---`-delimited) from `backlog task view <id> --plain`
- State transitions: parse orchestrator's `[Phase: X]` comments
- Tags: labels via `--add-label` / `--remove-label`
- Notes (QA plan): separate notes section in task markdown
- Lead time: task creation timestamp from view output + completion time
- **Note**: Comment timestamps may not be available natively — report quality depends on Backlog.md's comment format. Use `$TICKET_CLI comments <id> --json` for normalized extraction.

### Session Handoff

```
backlog task list --plain               # Full state snapshot
backlog task list --exclude-status "Done" --plain  # What's unblocked?
backlog task view <id> --plain          # Ticket details + comments
backlog sequence list --plain           # Dependency execution order
```
