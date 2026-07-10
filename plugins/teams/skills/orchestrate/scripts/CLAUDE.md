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
| `team-journal.ts` | Format comments JSON into Teams Journal plain text | `$TICKET_CLI comments <id> --json \| ./team-journal.ts` |

## Conventions
- **Single file per tool** — no multi-file imports, no shared libs
- **All output as JSON to stdout** — agents parse the output programmatically. Applies to utility scripts (merge-config.ts, team-journal.ts). ticket-system.ts has its own output contract — see `ticket-system/cli-reference.md`.
- **spawnSync for shell calls** — synchronous, returns full result
- **Args array over shell strings** — prevents injection, handles special chars
- **Exit code 0 on success, 1 on failure** — even if stdout contains JSON with error details

## Testing
Smoke-test each script after changes:
```bash
# merge-config.ts
scripts/merge-config.ts config.yaml /path/to/local-override.yaml

# ticket-system.ts
scripts/ticket-system.ts --provider beads precheck
scripts/ticket-system.ts --provider backlog capabilities

# team-journal.ts
scripts/ticket-system.ts --provider beads comments <id> --json | scripts/team-journal.ts
```

## Adding New Scripts
1. Single file, zero external dependencies
2. Use `spawnSync` (not async) for shell execution
3. Output JSON to stdout for machine consumption
4. Return exit code 0/1
5. Add an entry to the Scripts table above
6. If TypeScript: stick to basic syntax compatible with `--experimental-strip-types` (no decorators, no const enum, no namespace)
7. Provider-specific constants, mappings, and helpers belong inside the provider class, not at module scope
