# Step Tracking Convention

Every agent in the orchestrate-v10 pipeline tracks its workflow steps using TaskCreate/TaskUpdate.

## Protocol

1. **On start**: Create one task per workflow step using `TaskCreate`. Use your `## Step Tracking` section from your agent definition as the step list.
2. **On step completion**: Call `TaskUpdate(status=completed)` for the finished step.
3. **Before reporting "done"**: Call `TaskList` and verify ALL tasks show `completed`. If any are incomplete, complete them before messaging the orchestrator.
4. **If a step is not applicable**: Call `TaskUpdate(status=completed)` with a note explaining why it was skipped (e.g., "No conventions configured — skipped").

## Why This Exists

LLM agents sometimes skip steps in long workflows, especially under context pressure. The orchestrator runs gate checks after each agent reports "done" — if any tasks are incomplete, the orchestrator sends the agent back to complete them. This costs more tokens than doing it right the first time.

## Orchestrator Gate Check

The orchestrator verifies step completion between phases:
1. `TaskList` — all tasks for the agent must be `completed`
2. `$TICKET_CLI show <id>` — verify the agent logged a comment
3. Role-specific checks (e.g., branch exists for CD, MR URL for SP)

If any check fails, the orchestrator SendMessages the agent with the specific missing step.
