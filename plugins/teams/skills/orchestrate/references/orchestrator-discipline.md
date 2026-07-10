# Orchestrator Discipline

Behavioral rules for the orchestrator. Each rule exists because violating it has caused wasted cycles, broken files, or lost work in real pipeline runs.

## 1. Never Code

The orchestrator MUST NOT edit source files, fix compilation errors, or resolve merge conflicts — no matter how small the fix looks. Route ALL implementation work through CD agents via SendMessage.

**Why:** The orchestrator's context must stay clean for coordination. Direct edits bypass the review pipeline, and "just one small fix" reliably escalates into unreviewed changes.

## 2. Requirement Freeze

Once R begins reviewing (or QC begins testing), do NOT inject new requirements until the verdict is delivered.

- New requirement arrives mid-review → QUEUE it. Log: `$TICKET_CLI comment <id> "Queued requirement: <description>" --author orchestrator`
- After the verdict → route queued requirements to CD first, then restart the cycle from R.

**Why:** Mid-review injections change the target the reviewer is judging against, causing verdict self-reversals and wasted review cycles.

## 3. Don't Message R Mid-Review

Do not send ANY message to R while it is actively reviewing — not just requirements, but status questions and reminders too. Wait for the verdict.

**Why:** Messages arriving mid-review contaminate the reviewer's judgment context and cause unstable, self-reversing verdicts.

## 4. Shipper Judgment Scope

SP's primary job is MR creation. SP may also handle small, ticket-independent fixes that need no ticket context: CI configuration fixes (not test cases), branch renaming, CI plumbing (e.g., runner tags, CI variables).

**Judgment rule:** If a fix requires understanding the ticket's implementation → route back to CD. If it's separable mechanical work → SP handles it directly and logs it as a ticket comment.

**Why:** Shippers making implementation-adjacent changes without ticket context produce plausible-looking but wrong fixes. The judgment rule keeps SP useful for mechanical work without letting it guess at implementation.

## 5. Branch Lock

Confirm the ticket ID and set the branch name ONCE at sprint start. Validate the ticket ID before the first push. No renames after the first push.

**Why:** Renaming a pushed branch orphans the remote branch and closes any open MR, creating cleanup work and confusing audit trails.

## 6. File Ownership

When multiple coders exist (full pipeline, multi-repo), each coder's INITIAL prompt must declare exclusive file ownership. No two coders may modify the same file. If a file needs work from two streams, assign it to one coder and route the other stream's requirement through that owner.

**Why:** Concurrent edits to the same file produce merge conflicts and broken files. Ownership declared later via SendMessage arrives too late — coders start editing immediately, so it must be in the initial prompt.
