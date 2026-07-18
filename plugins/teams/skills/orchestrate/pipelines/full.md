# Full Pipeline (Epics & Multi-Repo)

For multi-ticket epics, >3 files, or cross-repo work. Uses all 6 roles: TL, CD, QA, R, QC, SP.

Orchestrator behavioral rules (never code, requirement freeze, don't message R mid-review, file ownership, branch lock, shipper scope): read `{baseDir}/references/orchestrator-discipline.md`.

```
Orchestrator (You) — PHASE-DRIVEN COORDINATOR
  |  Spawns ALL agents directly. Manages phase transitions + gate checks.
  |  Handles Jira/MCP, tickets, branches, user communication.
  |
  |  Phase 1: Spawn TL (config model, advisor)
  |  Phase 2: Spawn CD + QA in parallel (config model)
  |  Phase 3: Spawn R after CD done (config model)
  |  Phase 4: Spawn QC after R approves + QA done (config model)
  |  Phase 5: Spawn SP when all QC pass (config model)
  |
  +---> TL — technical advisor, decomposes work
  +---> CD — implement on feature branch
  +---> QA — write test plan (parallel with CD)
  +---> R  — code review
  +---> QC — execute tests
  +---> SP — create MR
```

## Provider Commands

This pipeline uses `{baseDir}/scripts/ticket-system.ts --provider <provider>` (shorthand: `$TICKET_CLI`) for all ticket operations. See `{baseDir}/ticket-system/cli-reference.md` for the full CLI reference.

## Phase Flow

```
Phase 1: Spawn TL -> TL returns decomposition plan -> TL goes IDLE
Phase 2: Spawn QA + CD in parallel
  CD implements on feature branch -> goes IDLE
  QA writes test plan as a comment (QA TEST PLAN: prefix) -> goes IDLE
Phase 3: Spawn R -> R reviews CD's changes
  R approves -> check QA done -> Phase 4
  R rejects (<=max_review_cycles) -> SendMessage CD -> fix -> SendMessage R -> re-review
  R rejects (>max_review_cycles) -> SendMessage TL to re-decompose -> shut down old CD, spawn new CD
Phase 4: Spawn QC -> runs tests
  SendMessage TL: "Verify QC report" (if config pipeline.full.tl_verify_qc)
  TL approves -> $TICKET_CLI close -> Phase 5
  QC finds bug -> SendMessage CD -> fix -> SendMessage R -> re-review -> SendMessage QC
Phase 5: Spawn SP -> creates MR (if config pipeline.full.sp_handles_mr)
  Shutdown all agents
```

## Multi-Ticket Epics

- Orchestrator manages ONE team per run
- Tickets processed in dependency order (`$TICKET_CLI ready`)
- Shared agents (TL, QA, SP) resumed via SendMessage for each ticket
- Per-repo agents (CD, R, QC) scoped to their repo
- After ticket completes, orchestrator checks `$TICKET_CLI ready` for next ticket

---

## Workflow

### Step 1: Ensure Jira Ticket

See **SKILL.md > Shared Workflow Steps > Ensure Jira Ticket**.

### Step 2: Fetch Jira Context (Optional)

Skip this step if no Jira ticket was established in Step 1.

```
mcp__atlassian__getJiraIssue(issue_id)

# For epics:
mcp__atlassian__searchJiraIssuesUsingJql
  JQL: "parent = PROJ-xxxx ORDER BY priority ASC"
```

### Step 3: Create Tickets

```bash
# Single ticket
$TICKET_CLI create "<Title>" --type task --priority 1 --description "<description>" --external-ref "PROJ-xxxx"

# Epic with children
$TICKET_CLI create "<Epic Title>" --type epic --priority 1 --description "<description>" --external-ref "PROJ-xxxx"
# For each child:
$TICKET_CLI create "<Child>" --type task --priority 1 --description "<description>" --parent <epic-id> --external-ref "PROJ-yyyy"

# Dependencies
$TICKET_CLI add-dep <child-id> <depends-on-id>

# Verify
$TICKET_CLI dep-tree <epic-id>    # if supported
$TICKET_CLI ready
```

### Step 4: Create Team

```python
TeamCreate(team_name="proj-xxxx")
```

Create orchestrator self-tracking task for end-of-pipeline work:
```python
TaskCreate(description="Generate orchestration report and offer Jira sync (SKILL.md > Shared Workflow Steps > Orchestration Report & Jira Sync)")
```

### Step 5: Phase 1 — Spawn TL

Read `{baseDir}/templates/prompt-templates.md` → TL template. Pre-fill ALL placeholders.
Read merged config → `team.roles.tl` for model, conventions, and skills.
Resolve `<SKILL_INSTRUCTION>` per SKILL.md > Skill Resolution.

```python
Agent(
  subagent_type="orchestrate-tech-lead",
  team_name="proj-xxxx",
  name="tech-lead",
  model=<config.team.roles.tl.model>,
  prompt="<FILLED_TL_PROMPT>"
)
```

**Gate Check — TL Done:**
1. `TaskList` — verify all TL tasks show `completed`
2. `$TICKET_CLI show <id>` — verify TL logged decomposition comment
3. Read TL's decomposition comment from the ticket → extract the plan
4. Set `<IMPLEMENTATION_PLAN>` (full plan for CD) and `<PLAN_SUMMARY>` (condensed for R) from TL's output

WAIT for TL decomposition plan before proceeding.

### Step 6: Phase 2 — Spawn QA + CD in Parallel

Read `{baseDir}/templates/prompt-templates.md` → QA and CD templates. Pre-fill ALL placeholders.
Resolve `<SKILL_INSTRUCTION>` for both QA and CD per SKILL.md > Skill Resolution.

Spawn both in a single message (parallel):

```python
Agent(subagent_type="orchestrate-qa", team_name="proj-xxxx", name="qa",
      model=<config.team.roles.qa.model>, prompt="<FILLED_QA_PROMPT>")
Agent(subagent_type="orchestrate-coder", team_name="proj-xxxx", name="coder",
      model=<config.team.roles.cd.model>, prompt="<FILLED_CD_PROMPT>")
```

**Gate Check — CD Done:**
1. `TaskList` — verify all CD tasks show `completed`
2. `$TICKET_CLI show <id>` — verify CD logged a structured comment
3. `git branch --list <BRANCH_NAME>` — verify branch exists
4. Extract worktree path from CD's "done" message → set `<WORKING_DIR>` for R and QC prompts

**Gate Check — QA Done:**
1. `TaskList` — verify all QA tasks show `completed`
2. `$TICKET_CLI comments <id>` — verify QA logged test plan (look for `QA TEST PLAN:` prefix in comments)

WAIT for BOTH before proceeding to Phase 3.

### Step 7: Phase 3 — Spawn R

Read `{baseDir}/templates/prompt-templates.md` → R template. Pre-fill ALL placeholders.
Resolve `<SKILL_INSTRUCTION>` per SKILL.md > Skill Resolution.

```python
Agent(subagent_type="orchestrate-reviewer", team_name="proj-xxxx", name="reviewer",
      model=<config.team.roles.r.model>, prompt="<FILLED_R_PROMPT>")
```

Log: `$TICKET_CLI set-state <id> --phase review --reason "CD done, spawning reviewer"`

**Gate Check — R Done + Handle Verdict:**
1. `TaskList` — verify all R tasks show `completed`
2. `$TICKET_CLI show <id>` — verify R logged verdict

**If R approves + QA done:**
```
$TICKET_CLI comment <id> "Review APPROVED by reviewer" --author orchestrator
$TICKET_CLI set-state <id> --phase testing --reason "R approved, QA done, spawning QC"
```
Proceed to Phase 4.

**If R rejects (cycle <= max_review_cycles):**
```
$TICKET_CLI comment <id> "Review REJECTED cycle N: <findings>" --author orchestrator
$TICKET_CLI tag <id> "review-cycle:N"
```
SendMessage CD with feedback → Gate Check CD → SendMessage R to re-review → Gate Check R. Repeat.

**If R rejects (cycle > max_review_cycles):**
```
SendMessage(to="tech-lead", message="3 review cycles failed. R's feedback history: <feedback>. Re-decompose the work.")
```
Wait for TL response → create sub-issues → shut down old CD → spawn new CD with TL's guidance.

### Step 8: Phase 4 — Spawn QC

Read `{baseDir}/templates/prompt-templates.md` → QC template. Pre-fill ALL placeholders.
Resolve `<SKILL_INSTRUCTION>` per SKILL.md > Skill Resolution.

```python
Agent(subagent_type="orchestrate-qc", team_name="proj-xxxx", name="qc",
      model=<config.team.roles.qc.model>, prompt="<FILLED_QC_PROMPT>")
```

**Gate Check — QC Done:**
1. `TaskList` — verify all QC tasks show `completed`
2. `$TICKET_CLI show <id>` — verify QC logged test results

**If QC passes AND config pipeline.full.tl_verify_qc:**
```
SendMessage(to="tech-lead", message="Verify QC report: <QC summary>")
```
Wait for TL verification. TL approves → `$TICKET_CLI close <id> --reason "QC passed, TL verified"` → Phase 5.

**If QC passes AND NOT tl_verify_qc:**
```
$TICKET_CLI close <id> --reason "QC passed"
```
Proceed to Phase 5.

**If QC fails:**
SendMessage CD with bug details → full cycle (CD fix → Gate Check → R re-review → Gate Check → QC re-test → Gate Check).

### Step 9: Phase 5 — Spawn SP (if config pipeline.full.sp_handles_mr)

Read `{baseDir}/templates/prompt-templates.md` → SP template. Pre-fill ALL placeholders.
Resolve `<SKILL_INSTRUCTION>` per SKILL.md > Skill Resolution.
Read `{baseDir}/conventions/git-convention.md` → select template for `<TARGET_ENV>`.

```python
Agent(subagent_type="orchestrate-shipper", team_name="proj-xxxx", name="shipper",
      model=<config.team.roles.sp.model>, prompt="<FILLED_SP_PROMPT>")
```

**Gate Check — SP Done:**
1. `TaskList` — verify all SP tasks show `completed`
2. `$TICKET_CLI show <id>` — verify SP logged MR URL

Wait for SP: "MR created: <url>"

### Step 10: Shutdown

```python
# Clean up worktrees created by CDs
git worktree list  # identify .worktrees/* entries
git worktree remove .worktrees/<TICKET_ID_SLUG>  # for each

# Shutdown all agents
TeamDelete()
```

### Step 11: Orchestrator Loop (multi-ticket epics)

```
WHILE epic has unclosed children:
  1. $TICKET_CLI ready
  2. SendMessage existing agents with new ticket assignment (or spawn fresh if first ticket)
     — Agents with `invoke: per-task` skills self-re-invoke (see SKILL.md > Skill Re-invocation)
     — Verify their response includes `skill invoked: <name>`; log warning if missing
  3. Run Phases 1-5 for this ticket (with gate checks at each transition)
  4. $TICKET_CLI close <ticket-id> --reason "<summary>"
  5. When ALL tickets done:
     -> Shutdown all agents, TeamDelete
     -> Generate report and offer Jira sync (see SKILL.md > Shared Workflow Steps)
```

**Inter-ticket verification hook (optional):** When the epic has a measurable goal metric (coverage %, lint count, benchmark), the orchestrator MAY measure it between tickets to verify actual progress and right-size the remaining scope:

```
# Route output to /tmp — per conventions/handle-large-output.md
<metric-command> > /tmp/<epic-id>-metric.txt
# Parse the gap; if remaining scope is over/under-sized, SendMessage TL to adjust
```
