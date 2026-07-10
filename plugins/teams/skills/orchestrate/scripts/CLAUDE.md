# Scripts Directory

## Purpose
CLI tooling that supports the orchestrate-v10 pipeline. Each script is a standalone, zero-dependency tool that agents invoke via shell commands.

## Runtime
- Node 22+ required
- TypeScript files are directly executable via shebang (`#!/usr/bin/env -S node --experimental-strip-types`) — no build step, no tsx/ts-node
- Run scripts directly: `./ticket-system.ts` or `{baseDir}/scripts/ticket-system.ts`
- No external npm dependencies — stdlib only (child_process, fs, path)
- Global `yaml` package is resolved at runtime via npm root fallback (see merge-config.ts pattern)

## Scripts

| Script | Purpose | Invocation |
|--------|---------|------------|
| `merge-config.ts` | Deep-merge two YAML config files (base + local override) | `./merge-config.ts <base.yaml> <local.yaml>` |
| `ticket-system.ts` | Provider-agnostic ticket system CLI wrapper over beads/backlog | `./ticket-system.ts --provider beads\|backlog <command> [args]` |

## Conventions
- **Single file per tool** — no multi-file imports, no shared libs
- **All output as JSON to stdout** — agents parse the output programmatically
- **spawnSync for shell calls** — synchronous, returns full result
- **Args array over shell strings** — prevents injection, handles special chars
- **Exit code 0 on success, 1 on failure** — even if stdout contains JSON with error details

## Testing
Smoke-test each script after changes:
```bash
# merge-config.ts
scripts/merge-config.ts config.yaml /path/to/local-override.yaml

# ticket-system.ts
scripts/ticket-system.ts --provider beans capabilities
scripts/ticket-system.ts --provider beads precheck
```

## Adding New Scripts
1. Single file, zero external dependencies
2. Use `spawnSync` (not async) for shell execution
3. Output JSON to stdout for machine consumption
4. Return exit code 0/1
5. Add an entry to the Scripts table above
6. If TypeScript: stick to basic syntax compatible with `--experimental-strip-types` (no decorators, no const enum, no namespace)
7. Provider-specific constants, mappings, and helpers belong inside the provider class (e.g. `BeansProvider.PRIORITY_MAP`), not at module scope

---

## ticket-system.ts — CLI Reference

### Invocation

```bash
{baseDir}/scripts/ticket-system.ts --provider <beads|backlog> <command> [args] [--flags]
```

Provider can also be set via `TICKET_PROVIDER` environment variable (CLI flag takes priority).

### Output Contract

All commands output **plain text** to stdout — no JSON wrapping. This keeps output token-efficient for LLM consumption.

- **stdout**: human-readable text from the underlying CLI
- **stderr**: error messages on failure
- **Exit code**: 0 on success, 1 on failure

### Infrastructure Commands

| Command | Syntax | Purpose |
|---------|--------|---------|
| `precheck` | `precheck` | Test provider readiness (prints `ready` or diagnostics) |
| `capabilities` | `capabilities` | Print provider capability flags as key-value lines |

### Required Operations

| Command | Syntax | Purpose |
|---------|--------|---------|
| `create` | `create <title> --type <type> --priority <priority> --description <text> [--parent <id>] [--external-ref <ref>]` | Create ticket |
| `close` | `close <id> --reason <text>` | Close ticket with reason |
| `comment` | `comment <id> <message> --author <role>` | Add comment with author attribution |
| `set-state` | `set-state <id> --phase <phase> --reason <text>` | Transition to canonical phase |
| `show` | `show <id> [--json]` | Show ticket details (plain text or normalized JSON) |
| `comments` | `comments <id> [--json]` | List comments (plain text or normalized JSON array) |
| `list` | `list [--limit N]` | List tickets with tree format (default: 50) |
| `ready` | `ready [--limit N]` | List unblocked tickets (default: 20) |
| `blocked` | `blocked` | List blocked tickets with dependency info |
| `add-dep` | `add-dep <child-id> <depends-on-id>` | Declare dependency |
| `claim` | `claim <id>` | Assign ticket to current agent |

### Optional Operations (Capability-Gated)

| Command | Syntax | Required Capability | Fallback |
|---------|--------|-------------------|----------|
| `notes` | `notes <id> <content> [--rewrite]` | `separateNotes` | Use `comment` with "QA Test Plan" header |
| `dep-tree` | `dep-tree <epic-id>` | `depTree` | Use `ready` and `blocked` |
| `tag` | `tag <id> <tag> [--remove]` | `tags` | Track in `comment` entries |

When an optional operation is called on a provider that doesn't support it, the CLI prints an error to stderr with a fallback instruction.

### Global Options

| Flag | Purpose |
|------|---------|
| `--provider <beads\|backlog>` | Provider (or `TICKET_PROVIDER` env var). `beans` is deprecated — use `backlog` instead. |
| `--limit N` | Max items for `list`/`ready` commands |
| `--help` | Show usage help |

### Capability Gating

Run `capabilities` once at startup and read the output. Each line is `key: value`. Check flags before calling optional operations — if a capability is false, use the fallback listed in the output.

### Fixed Canonical Phases

| Phase | Meaning | When |
|-------|---------|------|
| `coding` | CD is implementing | After assigning to coder |
| `review` | R is reviewing | After CD signals done |
| `testing` | QC is running tests | After R approves + QA ready |
| `done` | All checks passed | After QC passes + TL verifies |
| `merging` | SP is creating MR | After done, before close |

### Author Roles

Valid roles for `--author`: `orchestrator`, `tech-lead`, `coder`, `reviewer`, `qc`, `qa`, `shipper`

### Fallback Guides

For direct CLI debugging when `ticket-system.ts` doesn't cover a situation:
- `ticket-system/guide-beads.md` — direct `bd` CLI usage
- `ticket-system/guide-backlog.md` — direct `backlog` CLI usage
- `ticket-system/guide-beans.md` — direct `beans` CLI usage (deprecated)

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
| `show` | `(id, json?): ExecResult` | Plain text (default) or normalized JSON |
| `list` | `(limit): ExecResult` | Formatted ticket list |
| `ready` | `(limit): ExecResult` | Unblocked tickets |
| `blocked` | `(): ExecResult` | Blocked tickets with dependency info |
| `addDep` | `(childId, dependsOnId): ExecResult` | Declare dependency |
| `claim` | `(id): ExecResult` | Assign to current agent |
| `notes` | `(id, content, rewrite): ExecResult` | Update notes (separate from comments) |
| `depTree` | `(epicId): ExecResult` | Dependency tree visualization |
| `tag` | `(id, tag, remove): ExecResult` | Add/remove label |
| `comments` | `(id, json): ExecResult` | List comments; plain text or normalized JSON |

### `show --json` Normalized Schema

```json
{
  "id": "beads-42",
  "title": "Fix sub-parcel race condition",
  "status": "in_progress",
  "phase": "review",
  "priority": 2,
  "type": "task",
  "parent": "beads-10",
  "external_ref": "PROJ-4951",
  "created_at": "2024-01-15T03:30:00.000Z",
  "updated_at": "2024-01-16T10:00:00.000Z",
  "closed_at": null,
  "assignee": "agent",
  "notes": "QA test plan text...",
  "tags": ["review-cycle:2"],
  "blocked_by": [],
  "blocking": []
}
```

Field rules:
- `priority`: always numeric 0-4 (reverse-map named priorities)
- `phase`: canonical phase (`coding`/`review`/`testing`/`done`/`merging`) or `null`
- Timestamps: ISO 8601 UTC
- Missing fields: `null` (not omitted)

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
