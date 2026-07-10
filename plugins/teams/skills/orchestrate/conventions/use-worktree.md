# Use Git Worktree (Full Pipeline)

When your assignment comes from a TL decomposition plan (full pipeline), implement all code changes inside a git worktree — not the main working directory.

## Why

- The main working directory stays clean for the orchestrator and user's own work
- Multiple CDs can work on different tickets in an epic simultaneously without file conflicts
- R and QC review/test directly in the worktree — no push-then-fetch round-trip needed

## Setup

Before any code changes, create the worktree:

```bash
# Ensure .worktrees/ is gitignored
grep -q '^\.worktrees/$' .gitignore 2>/dev/null || echo '.worktrees/' >> .gitignore

# Create worktree with the feature branch
git worktree add .worktrees/<TICKET_ID_SLUG> -b <BRANCH_NAME> <BASE_BRANCH>
```

Then work exclusively inside `.worktrees/<TICKET_ID_SLUG>/` for all implementation, commits, and pushes.

## Reporting

After creating the worktree, include the path in your "done" message to the orchestrator:
`"done with <TICKET_ID> — worktree: .worktrees/<TICKET_ID_SLUG>"`

The orchestrator passes this path to R and QC so they operate from the same location.

## Cleanup

Do NOT remove the worktree yourself. The orchestrator handles cleanup after the pipeline completes:
```bash
git worktree remove .worktrees/<TICKET_ID_SLUG>
```

## When to Skip

If you're in the fast pipeline (no TL plan, standalone quick task), work directly in the main directory — do not create a worktree.
