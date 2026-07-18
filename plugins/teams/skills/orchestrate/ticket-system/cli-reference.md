# ticket-system.ts — CLI Reference

> For script conventions, see `scripts/CLAUDE.md`.

## Invocation

```bash
{baseDir}/scripts/ticket-system.ts --provider <beads|backlog> <command> [args] [--flags]
```

Provider can also be set via `TICKET_PROVIDER` environment variable (CLI flag takes priority).

## Output Contract

All commands output **plain text** to stdout — no JSON wrapping. This keeps output token-efficient for LLM consumption.

- **stdout**: human-readable text from the underlying CLI
- **stderr**: error messages on failure
- **Exit code**: 0 on success, 1 on failure

## Infrastructure Commands

| Command | Syntax | Purpose |
|---------|--------|---------|
| `precheck` | `precheck` | Test provider readiness (prints `ready` or diagnostics) |
| `capabilities` | `capabilities` | Print provider capability flags as key-value lines |

## Required Operations

| Command | Syntax | Purpose |
|---------|--------|---------|
| `create` | `create <title> --type <type> --priority <priority> --description <text> [--parent <id>] [--external-ref <ref>]` | Create ticket |
| `close` | `close <id> --reason <text>` | Close ticket with reason |
| `comment` | `comment <id> <message> --author <role>` | Add comment with author attribution |
| `set-state` | `set-state <id> --phase <phase> --reason <text>` | Transition to canonical phase |
| `show` | `show <id>` | Show ticket details |
| `comments` | `comments <id> [--json]` | List comments (plain text or normalized JSON array) |
| `list` | `list [--limit N]` | List tickets with tree format (default: 50) |
| `ready` | `ready [--limit N]` | List unblocked tickets (default: 20) |
| `blocked` | `blocked` | List blocked tickets with dependency info |
| `add-dep` | `add-dep <child-id> <depends-on-id>` | Declare dependency |
| `claim` | `claim <id>` | Assign ticket to current agent |

## Optional Operations (Capability-Gated)

| Command | Syntax | Required Capability | Fallback |
|---------|--------|-------------------|----------|
| `notes` | `notes <id> <content> [--rewrite]` | `separateNotes` | Use `comment` with structured header |
| `dep-tree` | `dep-tree <epic-id>` | `depTree` | Use `ready` and `blocked` |
| `tag` | `tag <id> <tag> [--remove]` | `tags` | Track in `comment` entries |

## TODO Tracking

TODOs are stored in the notes field and managed via the `todos` subcommand. Any agent role can add TODOs.

| Command | Syntax | Purpose |
|---------|--------|---------|
| `todos add` | `todos add <id> <text> --author <role>` | Append a TODO item with timestamp |
| `todos done` | `todos done <id> <N>` | Mark TODO #N as done |
| `todos list` | `todos list <id>` | List TODOs with indices and status |

**Storage format** (in notes field):
```
- [ ] Fix null guard in processor.py — @coder (2026-07-18)
- [x] Add metric counter for None-parcel calls — @reviewer (2026-07-18)
```

**Behavior**:
- `add` is append-only — new items always go at the end with stable indices
- `done` marks an item complete but does not remove it (preserves visibility)
- `list` shows numbered items with open/done counts
- TODOs persist across sessions via the ticket system's notes field

When an optional operation is called on a provider that doesn't support it, the CLI prints an error to stderr with a fallback instruction.

## Global Options

| Flag | Purpose |
|------|---------|
| `--provider <beads\|backlog>` | Provider (or `TICKET_PROVIDER` env var) |
| `--limit N` | Max items for `list`/`ready` commands |
| `--help` | Show usage help |

## Capability Gating

Run `capabilities` once at startup and read the output. Each line is `key: value`. Check flags before calling optional operations — if a capability is false, use the fallback listed in the output.

## Fixed Canonical Phases

| Phase | Meaning | When |
|-------|---------|------|
| `coding` | CD is implementing | After assigning to coder |
| `review` | R is reviewing | After CD signals done |
| `testing` | QC is running tests | After R approves + QA ready |
| `done` | All checks passed | After QC passes + TL verifies |
| `merging` | SP is creating MR | After done, before close |

## Author Roles

Valid roles for `--author`: `orchestrator`, `tech-lead`, `coder`, `reviewer`, `qc`, `qa`, `shipper`

## Fallback Guides

For direct CLI debugging when `ticket-system.ts` doesn't cover a situation:
- `ticket-system/guide-beads.md` — direct `bd` CLI usage
- `ticket-system/guide-backlog.md` — direct `backlog` CLI usage

---

## Implementing a New Provider

All providers implement the `TicketProvider` interface in `ticket-system.ts`. To add a new provider:
1. Create a class implementing `TicketProvider`
2. Add the provider name to the `ProviderName` type union
3. Register in the `providers` factory map in main

### Interface Contract

| Method | Signature | Behavior |
|--------|-----------|----------|
| `precheck` | `(): ExecResult` | Return `{ ok: true, stdout: 'ready...' }` or `{ ok: false, stderr: 'diagnostics' }` |
| `capabilities` | `(): string` | Newline-separated `key: value` capability flags |
| `create` | `(args: CreateArgs): ExecResult` | Create ticket; map numeric priority 0-4 to provider-native format |
| `close` | `(id, reason): ExecResult` | Mark ticket done/completed |
| `comment` | `(id, message, author): ExecResult` | Append comment with author attribution |
| `setState` | `(id, phase, reason): ExecResult` | Transition to canonical phase; map to provider status |
| `show` | `(id): ExecResult` | Plain text ticket details |
| `list` | `(limit): ExecResult` | Formatted ticket list |
| `ready` | `(limit): ExecResult` | Unblocked tickets |
| `blocked` | `(): ExecResult` | Blocked tickets with dependency info |
| `addDep` | `(childId, dependsOnId): ExecResult` | Declare dependency |
| `claim` | `(id): ExecResult` | Assign to current agent |
| `notes` | `(id, content, rewrite): ExecResult` | Update notes (separate from comments) |
| `readNotes` | `(id): ExecResult` | Read notes field content (stdout = notes text) |
| `depTree` | `(epicId): ExecResult` | Dependency tree visualization |
| `tag` | `(id, tag, remove): ExecResult` | Add/remove label |
| `comments` | `(id, json): ExecResult` | List comments; plain text or normalized JSON |

### `comments --json` Normalized Schema

```json
[
  {
    "author": "coder",
    "text": "full comment body...",
    "created_at": "2024-01-15T10:30:00.000Z"
  }
]
```

### Standard Capability Keys

Return as newline-separated `key: value` lines:
- `separateNotes` — provider has a notes field separate from comments
- `depTree` — provider supports dependency tree visualization
- `tags` — provider supports labels/tags
- `commentsChannel` — `immutable` (append-only) or `emulated` (body-append)

### Unsupported Operations

Return:
```typescript
{ ok: false, stdout: '', stderr: '<operation> not supported by <provider>. Fallback: <instruction>.' }
```
