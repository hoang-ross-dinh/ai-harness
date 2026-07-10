# Respect Pre-commit Convention

If the repo uses pre-commit hooks, enable them before making any modification — so violations surface incrementally at each commit, not as a surprise at the end.

## Protocol

1. **Check before modifying**: Before your first change, check whether the repo has a pre-commit config (`.pre-commit-config.yaml`, or hooks documented in CLAUDE.md).
2. **Enable it first**: If present, install/enable it before starting work:
   ```
   pre-commit install
   ```
3. **Fix your own violations**: When a hook fails on files you changed, fix the violations and commit again. Never bypass with `--no-verify` for your own changes.
4. **Pre-existing failures**: If a hook fails on files you did NOT touch (pre-existing violations), message the orchestrator for guidance rather than fixing unrelated files or bypassing the hook. The orchestrator decides whether the fix is in scope.

## Why This Exists

Discovering hook failures only at the final commit blocks the whole pipeline: the coder can't commit, the reviewer can't review, and resolving pre-existing failures requires an authorization decision the coder can't make alone. Enabling hooks up front keeps violations small and immediate, and escalating pre-existing failures keeps the branch scoped to the ticket.
