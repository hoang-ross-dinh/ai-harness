# Fast Pipeline (Single Ticket)

For single-ticket work (no sub-tickets). The orchestrator manages CD/R/QC directly — no TL, QA, or SP agents. Epics or multi-ticket work should use the full pipeline.

**Single CD only.** If the work is large enough to need multiple coders, that is the signal to switch to the full pipeline — TL decomposes work and defines exclusive file ownership. Never spawn a second CD in the fast path.

Orchestrator behavioral rules (never code, requirement freeze, don't message R mid-review, branch lock): read `{baseDir}/references/orchestrator-discipline.md`.

```
Orchestrator (You) — coordinates CD/R/QC, handles branch + MR
  +---> CD (config model, orchestrate-coder) — implements the fix
  +---> R  (config model, orchestrate-reviewer) — reviews CD's code
  +---> QC (config model, orchestrate-qc) — runs tests after R approves
```

## Provider Commands

This pipeline uses `{baseDir}/scripts/ticket-system.ts --provider <provider>` (shorthand: `$TICKET_CLI`) for all ticket operations. See `{baseDir}/ticket-system/cli-reference.md` for the full CLI reference.

## Phase Flow

```
Phase 1: Spawn CD -> implements on feature branch -> goes IDLE
Phase 2: Spawn R -> reviews CD's changes
  R approves -> Phase 3
  R rejects (<=max_review_cycles) -> SendMessage CD -> fix -> SendMessage R -> re-review
  R rejects (>max_review_cycles) -> ask user for guidance
Phase 3: Spawn QC -> runs tests
  QC passes -> SendMessage CD to create MR -> close ticket -> done
  QC finds bug -> SendMessage CD -> fix -> SendMessage R -> re-review -> SendMessage QC
```

---

## Workflow

### Step 1: Ensure Jira Ticket

See **SKILL.md > Shared Workflow Steps > Ensure Jira Ticket**.

### Step 2: Fetch Jira Context (Optional)

Skip this step if no Jira ticket was established in Step 1.

```
mcp__atlassian__getJiraIssue(issue_id)
```

### Step 3: Create Ticket

```bash
$TICKET_CLI create "<Title>" --type bug --priority 1 --description "<description>" --external-ref "PROJ-xxxx"
```

The CLI handles provider differences internally (e.g., beads uses `--external-ref`; backlog uses `--ref`).

### Step 4: Explore and Plan

Explore the codebase. Write a plan (or use an existing plan from the conversation).

### Step 5: Create Team

```python
TeamCreate(team_name="proj-xxxx")
```

**TeamCreate is ALWAYS required** — SendMessage only works with team agents.

Create orchestrator self-tracking task for end-of-pipeline work:
```python
TaskCreate(description="Generate orchestration report and offer Jira sync (SKILL.md > Shared Workflow Steps > Orchestration Report & Jira Sync)")
```

### Step 6: Spawn CD

Read `{baseDir}/templates/prompt-templates.md` → CD template. Pre-fill ALL placeholders.
Read merged config → `team.roles.cd` for model, conventions, and skills.
Resolve `<SKILL_INSTRUCTION>` per SKILL.md > Skill Resolution.

```python
Agent(
  subagent_type="orchestrate-coder",
  team_name="proj-xxxx",
  name="coder",
  model=<config.team.roles.cd.model>,
  prompt="<FILLED_CD_PROMPT>"
)
```

Log: `$TICKET_CLI set-state <id> --phase coding --reason "Assigned to coder"`

### Step 7: Gate Check — CD Done

When CD reports "done":

1. `TaskList` — verify all CD tasks show `completed`
2. `$TICKET_CLI show <id>` — verify CD logged a structured comment
3. `git branch --list <BRANCH_NAME>` — verify branch exists

If any check fails → `SendMessage(to="coder", message="Missing step: <specific step>. Complete it before proceeding.")`

Set `<WORKING_DIR>` = `.` for fast path (no worktree isolation). Pass to R and QC prompts.

If all pass → proceed to Step 8.

### Step 8: Spawn R

Read `{baseDir}/templates/prompt-templates.md` → R template. Pre-fill ALL placeholders.
Resolve `<SKILL_INSTRUCTION>` per SKILL.md > Skill Resolution.

```python
Agent(
  subagent_type="orchestrate-reviewer",
  team_name="proj-xxxx",
  name="reviewer",
  model=<config.team.roles.r.model>,
  prompt="<FILLED_R_PROMPT>"
)
```

Log: `$TICKET_CLI set-state <id> --phase review --reason "CD done, spawning reviewer"`

### Step 9: Gate Check — R Done + Handle Verdict

When R reports verdict:

1. `TaskList` — verify all R tasks show `completed`
2. `$TICKET_CLI show <id>` — verify R logged a verdict comment

**If R approves:**
```bash
$TICKET_CLI comment <id> "Review APPROVED by reviewer" --author orchestrator
$TICKET_CLI set-state <id> --phase testing --reason "R approved, spawning QC"
```
Proceed to Step 10.

**If R rejects (cycle <= max_review_cycles from config):**
```bash
$TICKET_CLI comment <id> "Review REJECTED cycle N: <findings summary>" --author orchestrator
$TICKET_CLI tag <id> "review-cycle:N"   # if tags supported, else log in comment
```
`SendMessage(to="coder", message="R feedback: <R's findings>. Fix on same branch, run tests, commit, log comment, message me 'fix done'.")`

When CD signals "fix done" → run Gate Check (Step 7) → `SendMessage(to="reviewer", message="CD fixed. Re-review branch <BRANCH_NAME>.")`

Repeat until approved or cycle > max_review_cycles.

**If R rejects (cycle > max_review_cycles):** Ask user for guidance.

### Step 10: Spawn QC

Read `{baseDir}/templates/prompt-templates.md` → QC template. Pre-fill ALL placeholders.
Resolve `<SKILL_INSTRUCTION>` per SKILL.md > Skill Resolution.

```python
Agent(
  subagent_type="orchestrate-qc",
  team_name="proj-xxxx",
  name="qc",
  model=<config.team.roles.qc.model>,
  prompt="<FILLED_QC_PROMPT>"
)
```

### Step 11: Gate Check — QC Done

When QC reports results:

1. `TaskList` — verify all QC tasks show `completed`
2. `$TICKET_CLI show <id>` — verify QC logged test results

**If QC passes:**
```bash
$TICKET_CLI comment <id> "QC passed: <summary>" --author orchestrator
```

**If QC fails:**
```bash
$TICKET_CLI comment <id> "QC FAILED: <failure details>" --author orchestrator
```
SendMessage CD with bug details → full cycle (CD fix → Gate Check → R re-review → Gate Check → QC re-test → Gate Check).

### Step 12: Create MR

Before sending, read `{baseDir}/conventions/git-convention.md`, select the correct template for `<TARGET_ENV>`, and include it in the message.

```
SendMessage(to="coder", message="QC passed. Create a GitLab MR:
  1. Target branch: <TARGET_BRANCH>
  2. Fill in section 1 (what/why) of this MR template from your implementation context
  3. Verify each checkbox condition before ticking it
  4. glab mr create --title '<PROJ-XXXX>: <TITLE>' --source-branch <BRANCH_NAME> --target-branch <TARGET_BRANCH> --description '<FILLED_MR_TEMPLATE>' --yes
  5. <TICKET_COMMENT_CMD> with 'MR created: <url>'
  6. Message me: 'MR created: <url>'

  MR Description Template:
  <PASTE_TEMPLATE_HERE>")
```

Log: `$TICKET_CLI set-state <id> --phase merging --reason "QC passed, CD creating MR"`

### Step 13: Close and Clean Up

```bash
$TICKET_CLI close <id> --reason "<final summary>"
```
Shutdown agents, TeamDelete.

### Step 14: Offer Jira Sync

See **SKILL.md > Shared Workflow Steps > Orchestration Report & Jira Sync**.
