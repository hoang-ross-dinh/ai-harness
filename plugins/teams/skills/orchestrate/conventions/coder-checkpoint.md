# Coder Checkpoint Convention

Commit after each unit of effort. Git is the journal of your work — if you crash, run out of context, or get replaced, the next agent continues from your commits instead of starting over.

## Protocol

1. **Commit after each unit of effort**: When you complete a logical unit of effort, commit it with a descriptive message before starting the next one.
   - A unit of effort may span multiple files — e.g., "add docstrings to new tests" across 5 files is ONE effort = ONE commit.
   - Distinct efforts get distinct commits — don't combine "implement operator X" and "add regression tests for Y" into one commit.
   ```
   git commit -m "[<PROJ_XXXX>] Add unit tests for caching operator"
   ```
2. **On task completion**: The final commit should be clean and descriptive. Intermediate commits can use brief, rough messages — they are squashable during MR review.

## Why This Exists

Coders that batch all changes into one commit at the end lose everything when interrupted — a full restart re-does hours of work. Frequent effort-level commits mean a replacement agent can read `git log`, see exactly what was done, and continue from the last checkpoint. Smaller commits also make review easier.
