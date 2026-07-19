---
name: orchestrate
argument-hint: "[--config <path>]"
description: Use when implementing tickets or epics using an agent team with parallel phases, code review pipeline, and ticket system tracking across sessions. Trigger phrases: "orchestrate", "implement PROJ-xxxx", "work on PROJ-xxxx", "implement this story", "fix this ticket", "run the pipeline", "resume orchestration", "continue where we left off", "pick up the ticket". Trigger proactively when the user pastes a ticket URL, mentions an epic with sub-tickets, describes implementation work spanning multiple files or repos, or asks to implement/fix/build anything referencing a ticket ID. Resume triggers: "re-run pipeline", "continue where we left off", "pick up the ticket", "update orchestration status".
---

# Orchestrate

Combine a **configurable ticket system** for persistent dependency-aware tracking with **Agent Teams** for parallel execution. The ticket system handles *what* and *when*. Agent Teams handle *how*. The ticket system is the **single source of truth** for all orchestration state.

## When to Use

- User says "orchestrate", "implement PROJ-xxxx", or pastes a Jira URL
- Task benefits from parallel implementation + review pipeline
- Work needs persistent tracking across sessions
- User says "resume", "continue", "pick up" — check ticket system for open work

## Notation

`{baseDir}` resolves to the directory containing this SKILL.md file. All relative paths in this document use this prefix.

## Step -1: Infrastructure Pre-check

### Step -1a: Load and Merge Config

1. Read `{baseDir}/config.yaml` → `base_config`
2. Resolve the local override config path:
   - If the user provided `--config <path>` in the trigger prompt → use that path
   - Otherwise → default to `{CWD}/.claude/orchestrate-config.yaml`
3. Check if the resolved config path exists:
   - **Explicit `--config` path does NOT exist** → **STOP** with error: `"Config not found: <path>. Check the path and retry."`
   - **Default path does not exist** → proceed with base config only (no merge)
   - **Path exists** → run merge script to deep-merge local into base:
   ```
   {baseDir}/scripts/merge-config.ts {baseDir}/config.yaml <resolved_config_path>
   ```
   - Dict keys: recursive merge (local keys override matching base keys; unspecified keys preserved from base)
   - Lists: local list REPLACES base list entirely (not appended)
   - Scalars: local value replaces base value
4. Use the **merged config** for ALL subsequent steps

### Step -1b: Ticket System Setup

5. Read merged config → `ticket_system.provider`
6. Run infrastructure pre-check via the ticket CLI:
   ```
   {baseDir}/scripts/ticket-system.ts --provider <provider> precheck
   ```
   For provider-specific diagnostics when precheck fails, see `{baseDir}/ticket-system/providers.md`.
   Check exit code and stdout:
   - Exit 0 + stdout contains `ready` → proceed to Phase 0
   - Exit 1 → pre-check failed, read stderr for diagnostics
7. If pre-check succeeds → proceed to Phase 0
8. If pre-check **fails** and `ticket_system.fallback` is configured:
   - **Anti-pattern warning**: Switching providers mid-session loses data written to the previous provider (comments, notes, state). Recommend: sync tickets to the new provider before switching, or complete this session on the current provider.
   - Offer fallback to user: "Primary ticket system (<provider>) is unavailable. Switch to <fallback>? Warning: data from prior sessions on <provider> will not be available in <fallback>."
   - If accepted → re-run precheck with fallback provider: `--provider <fallback>`
   - If declined → hard stop
9. If no fallback configured or fallback also fails → **STOP**

All ticket operations use the ticket CLI tool. See `{baseDir}/ticket-system/cli-reference.md` for the full command reference.
```
{baseDir}/scripts/ticket-system.ts --provider <provider> <command> [args]   # provider: beads | backlog
```

**Shorthand**: Throughout this skill, `$TICKET_CLI` refers to `{baseDir}/scripts/ticket-system.ts --provider <provider>`. Example: `$TICKET_CLI show <id>` expands to the full path above.

## Phase 0: Ticket-Aware Resume

Before choosing a pipeline, check the ticket system for open work:

1. `$TICKET_CLI list` — check for open (non-closed) tickets
2. If **open tickets exist**:
   - `$TICKET_CLI show <id>` for each — read phase, comments, state
   - Display to user:
     ```
     Found open ticket: <id> (<title>)
     Phase: <current_phase> | Review cycle: <N>
     Last activity: <last_comment_summary>
     
     Options:
     1. Resume from <current_phase>
     2. Start fresh (new ticket)
     ```
   - If **resume**: derive team_name from ticket ID convention, `TeamCreate`, spawn agents per the resume table below
   - If **fresh**: proceed to Step 0

### Resume Agent Spawning Table

| Interrupted Phase | Agents to Spawn | Rationale |
|-------------------|----------------|-----------|
| coding | CD | CD resumes implementation from ticket context |
| review | R + CD | R reviews; CD stands by for fix cycles |
| testing | QC + CD | QC re-tests; CD stands by for bug fixes |
| merging | SP | SP creates/updates MR |
| done | None | No agents needed — pipeline complete |

For full pipeline, also spawn TL if `tl_verify_qc` is enabled and phase is testing.
For multi-repo, spawn per-repo variants of CD/R/QC as needed.
3. If **no open tickets** → fresh run, proceed to Step 0

Resume state is derived entirely from ticket data:
- **Current phase**: from `set-state` history
- **Review cycle count**: from `tag "review-cycle:N"` or comment parsing
- **Branch name**: from CD's commit comments
- **Team name**: convention from ticket ID (e.g., `proj-xxxx`)
- **Agent states**: inferred from phase (phase=review → CD done, R active)

## Step 0: Choose Pipeline Mode

Read merged config → `token_budget.pipeline_hint`. If `auto`, ask the user:

```
Which pipeline for this work?
1. Fast path — single ticket, no sub-tickets (Orchestrator -> CD -> R -> QC)
2. Full pipeline — epics, sub-tickets, or complex work (Orchestrator -> TL/CD/QA/R/QC/SP)
```

If `fast` or `full`, use that pipeline directly (skip the question).

**Pushback rule**: If the scope clearly doesn't fit the user's choice (e.g., fast path for an epic with 5 sub-tickets), pushback **once** with reasoning. If the user confirms, respect it.

```
User picks pipeline -> load the file:
  Fast path     -> Read {baseDir}/pipelines/fast.md -> Follow from Step 1
  Full pipeline -> Read {baseDir}/pipelines/full.md -> Follow from Step 1
```

---

## Configuration

See `{baseDir}/config.yaml` for role definitions, models, agent types, pipeline configuration, and ticket system provider selection.

## Role Table

| Role | Agent Type | Model | Scope |
|------|-----------|-------|-------|
| Orchestrator | (you) | — | global |
| TL | orchestrate-tech-lead | config | shared |
| CD | orchestrate-coder | config | per-repo |
| QA | orchestrate-qa | config | shared |
| R | orchestrate-reviewer | config | per-repo |
| QC | orchestrate-qc | config | per-repo |
| SP | orchestrate-shipper | config | shared |

Models are configured in `config.yaml` → `team.roles.<role>.model` and `token_budget.*`. Agent definitions are in the plugin's `agents/` directory (`orchestrate-*.md`), resolved by Claude Code via `subagent_type`.

## Skill Resolution

When spawning any agent, resolve `<SKILL_INSTRUCTION>` for that role:

1. Read merged config → `team.roles.<role>.skills` (list)
2. If list is non-empty:
   - Take the **first item** as the primary skill entry
   - If entry is a string, normalize to `{name: entry, invoke: once}`
   - Look up `skills.registry[entry.name]` → get the fully-qualified skill name
   - **Validate**: The resolved skill must exist in Claude's current context (i.e., be a registered skill the agent can invoke via the Skill tool). If the alias is not in the registry, or the resolved skill doesn't exist in context, treat as "No matching skill." and log a warning: `$TICKET_CLI comment <id> "Warning: skill '<entry.name>' not found in context, skipping for <role>" --author orchestrator`
   - Set `<SKILL_INSTRUCTION>` based on `entry.invoke`:
     - **`once`**: `"First, invoke the skill '<resolved_name>' using the Skill tool. The skill will return workflow instructions — follow those instructions as your PRIMARY workflow. They take precedence over the ## Workflow section in this prompt. Only fall back to the ## Workflow section for steps the skill does not cover."`
     - **`per-task`**: Same text as `once`, plus: `"Re-invoke this skill on every new task assignment you receive via SendMessage. New task = different ticket. Same-ticket continuations (fix feedback, re-test) do NOT require re-invocation. Confirm skill invocation in your response: include 'skill invoked: <resolved_name>' when reporting results to the orchestrator."`
3. If list is empty, field absent, or validation failed:
   - Set `<SKILL_INSTRUCTION>` = `"No matching skill."`
4. Substitute `<SKILL_INSTRUCTION>` into the role's prompt template before spawning

**Dynamic assignment**: When no role-level skill is configured but the task context suggests one (e.g., the ticket involves Django APIs and a Django skill exists in `skills.registry`), the orchestrator MAY dynamically assign from `skills.registry` — but only if the skill exists in Claude's context. Log the decision: `$TICKET_CLI comment <id> "Dynamic skill: <name> assigned to <role>" --author orchestrator`.

## Skill Re-invocation

For `per-task` skills, the agent self-enforces re-invocation. The spawn prompt tells it to re-invoke on every new task and confirm with `skill invoked: <name>`.

If the orchestrator sees a `per-task` agent's response WITHOUT this confirmation, log a warning: `$TICKET_CLI comment <id> "Warning: <role> did not confirm skill invocation for <name>" --author orchestrator`

**New task vs continuation:**

| Scenario | Re-invoke? |
|----------|------------|
| R reviews PROJ-4758 (first time) | Yes |
| R re-reviews PROJ-4758 after CD fix | No (continuation) |
| R reviews PROJ-4759 (next ticket in epic) | Yes |
| CD implements next ticket in epic | Yes |
| CD fixes R's rejection on same ticket | No (continuation) |
| QC tests next ticket in epic | Yes |
| QC re-tests after CD bug fix | No (continuation) |

### Worked Example: per-task vs once

**Config snippet:**
```yaml
team:
  roles:
    coder:
      skills:
        - name: "standard:django-ninja-expert"
          invoke: per-task
```

**Generated `<SKILL_INSTRUCTION>` for `invoke: per-task`:**
> First, invoke the skill 'django-ninja-expert' using the Skill tool. The skill will return workflow instructions — follow those instructions as your PRIMARY workflow. They take precedence over the ## Workflow section in this prompt. Only fall back to the ## Workflow section for steps the skill does not cover. Re-invoke this skill on every new task assignment you receive via SendMessage. New task = different ticket. Same-ticket continuations (fix feedback, re-test) do NOT require re-invocation. Confirm skill invocation in your response: include 'skill invoked: django-ninja-expert' when reporting results to the orchestrator.

**Generated `<SKILL_INSTRUCTION>` for `invoke: once`:**
> First, invoke the skill 'django-ninja-expert' using the Skill tool. The skill will return workflow instructions — follow those instructions as your PRIMARY workflow. They take precedence over the ## Workflow section in this prompt. Only fall back to the ## Workflow section for steps the skill does not cover.

**Orchestrator detection (per-task):** When SendMessage re-engages CD for a new ticket (e.g., PROJ-4759 after completing PROJ-4758), the orchestrator reads CD's response. If the response does NOT contain `skill invoked: django-ninja-expert`, the orchestrator logs: `$TICKET_CLI comment <id> "Warning: coder did not confirm skill invocation for django-ninja-expert" --author orchestrator`.

## Agent Lifecycle: Spawn Once, Resume via SendMessage

Agents go idle after their turn but **stay alive**. SendMessage wakes them with full context preserved.

**Rules:**
- Spawn each role ONCE for the entire session
- Use SendMessage to re-engage idle agents for iterative work
- All agents shut down only when everything is done
- **Exception:** After 3x R rejection, shut down old CD and spawn new CD (fresh context)

## Review Cycle (Orchestrator-managed)

```
CD done -> Orchestrator spawns R
  R approved -> proceed to QC
  R rejected (cycle <=max_review_cycles from config):
    -> `$TICKET_CLI tag <id> "review-cycle:N"` if tags supported, else use `comment`
    -> SendMessage CD with R's feedback -> CD fixes -> SendMessage R re-reviews
  R rejected (cycle >max_review_cycles):
    -> SendMessage TL: "Re-decompose" (full pipeline)
    -> Or asks user for guidance (fast path)
```

## Orchestrator Gate Checks

After each agent reports "done", verify step completion before proceeding:

1. `TaskList` — all tasks for the agent must show `completed`
2. `$TICKET_CLI show <id>` — verify the agent logged a comment
3. Role-specific checks:
   - **CD**: branch exists (`git branch --list <BRANCH_NAME>`), commit exists
   - **R**: verdict logged (APPROVED or REJECTED)
   - **QC**: test results logged (pass/fail counts)
   - **SP**: MR URL logged

If any check fails → SendMessage the agent with the specific missing step. Do not proceed until all checks pass.

## Orchestrator Discipline

Before running any pipeline, read `{baseDir}/references/orchestrator-discipline.md` — behavioral rules for the orchestrator (never code, requirement freeze, don't message R mid-review, shipper judgment scope, branch lock, file ownership). Each rule exists because violating it has caused wasted cycles or broken work in real runs.

## Multi-Repo Work

When work spans multiple repositories (e.g., api_service + stream_core):

**Per-repo agents** (1 per repo): CD, R, QC — named `coder-apisvc`, `coder-flink`, etc.
**Shared agents** (1 for session): TL, QA, SP

All per-repo agents belong to a SINGLE team (e.g., `proj-xxxx`). SendMessage routes by agent name — use distinct names (e.g., `coder-apisvc`, `coder-flink`) within one team. Do not create separate teams per repo.

Fix cycle routing: When qc-apisvc finds a bug, SendMessage coder-apisvc (not coder-flink).

## Escalation Protocol (after max_review_cycles failed)

1. SendMessage TL with R's full feedback history from ticket comments
2. TL advises: break into smaller sub-issues, new approach
3. Create sub-issues: `$TICKET_CLI create "<title>" --type task --priority <N> --description "<description>" --parent <parent-id>` (add `--external-ref` if applicable)
3b. Check TL's `reuse_branch` recommendation:
   - If `reuse_branch: false` → rename old branch to `archive/<ticket>-attempt-N`, new CD starts from base branch
   - If `reuse_branch: true` → new CD continues on the existing feature branch with TL's revised plan
4. Shut down old CD, spawn new CD with TL's guidance
5. If re-decomposition also fails, ask user for guidance
6. Log: `$TICKET_CLI comment <id> "Escalation: TL re-decomposed into <sub-ids>" --author orchestrator`

## Agent Failure Recovery

If an agent goes silent (crash, context limit, timeout):
1. Check ticket comments for last activity: `$TICKET_CLI show <id>`
2. Spawn replacement agent with context from ticket data
3. Log: `$TICKET_CLI set-state <id> --phase coding --reason "agent failed, spawned replacement"`

---

## Logging Conventions

Agent output uses two channels:

| Channel | Operation | Purpose | Who |
|---------|-----------|---------|-----|
| **TODOs** | `$TICKET_CLI todos` | Deferred follow-ups, discovered work | Any agent |
| **Comments** | `$TICKET_CLI comment` | Status updates, reports, verdicts, QA test plan | All agents |

QA test plans are delivered as structured comments (prefixed with `QA TEST PLAN:`) — they are write-once artifacts suited to the immutable comment channel. The `notes` field is reserved for TODO items managed by `$TICKET_CLI todos`.

For structured report format and examples, read `{baseDir}/conventions/logging-conventions.md`.

### State Transitions

Use `$TICKET_CLI set-state <id> --phase <phase> --reason "<reason>"` with canonical phases: `coding`, `review`, `testing`, `done`, `merging`.

### Tags for Tracking

When tags supported: `$TICKET_CLI tag <id> "review-cycle:N"`.
When not supported: track in comments instead.

---

## Session Handoff

Ticket data persists across sessions:

```bash
# End of session
$TICKET_CLI list         # Full state snapshot

# Next session — Phase 0 handles resume automatically
$TICKET_CLI ready        # What's unblocked?
$TICKET_CLI blocked      # What's waiting?
$TICKET_CLI show <id>    # Read notes, metadata, comments
```

---

## Pitfalls

| Pitfall | Prevention |
|---------|-----------|
| Spawning a "PM" subagent to manage others | Subagents can't spawn — orchestrator spawns all agents directly |
| Re-spawning CD for every fix cycle | SendMessage to idle CD — context preserved, same branch |
| Re-spawning R/QC for re-review/re-test | SendMessage to idle R/QC — context preserved |
| Using Agent `isolation: "worktree"` with team agents | Silently ignored — use feature branches instead |
| Spawning fresh CD when TL hasn't re-decomposed | Only replace CD after max_review_cycles rejection + TL re-decomposition |
| Skipping TeamCreate on fast path | TeamCreate is ALWAYS required — SendMessage needs a team |
| Skipping ticket comment/notes logging | If a step has no LOG line, you're skipping it |
| Unfilled placeholders in agent prompts | Orchestrator MUST pre-fill ALL placeholders before spawning |
| Agent implementing outside its assignment | Prompts define file ownership; review catches violations |
| Skipping gate checks between phases | Always verify TaskList + `$TICKET_CLI show <id>` before spawning next agent |
| Starting QC before QA delivers test plan | Spawn QC only after BOTH QA + R done |
| Using TaskCreate alongside ticket system for work tracking | Ticket system = work item state. TaskCreate = intra-agent step tracking only |
| Orchestrator doing agent work | Orchestrator ONLY coordinates — never code, review, or test |
| Telling subagent to read skill files by path | Subagents can't resolve skill paths — orchestrator reads and passes content |
| Pushing MR without checking for conflicts | CD rebases before push; SP checks conflicts before creating MR |
| Using hardcoded bd/backlog commands directly | Always use the `ticket-system.ts` CLI tool — never invoke `bd` or `backlog` commands directly |
| Spawning agent without its conventions | Read config.yaml → role's conventions list, include in prompt |
| Skipping infrastructure pre-check | Always run Step -1 before any ticket operation |
| Skipping Phase 0 ticket resume check | Always check `$TICKET_CLI list` for open work before starting fresh |
| Leaving `<SKILL_INSTRUCTION>` unfilled in agent prompt | Always resolve per Skill Resolution section before spawning — empty skills list = "No matching skill." |
| Placing orchestrate-config.yaml in wrong directory | Default is `{CWD}/.claude/orchestrate-config.yaml`. Use `--config <path>` to override. Never place it inside the skill folder |
| Assigning workflow skills to orchestrate roles | Use reference/pattern skills only — workflow skills conflict with the orchestration-defined pipeline |
| Agent invokes skill but ignores its returned instructions | The skill's returned workflow is the agent's PRIMARY workflow — it overrides the prompt template's ## Workflow section. If the agent proceeds with its own steps without following the skill's instructions, the skill assignment is wasted |
| Agent skips skill on re-engagement via SendMessage | For `per-task` skills, the agent must re-invoke on every new ticket. If the response lacks `skill invoked: <name>`, log a warning — see Skill Re-invocation |
| Orchestrator editing source files directly | Read `references/orchestrator-discipline.md` — route ALL implementation to CD agents |
| Injecting requirements while R is mid-review | Queue requirements until R delivers verdict — see `references/orchestrator-discipline.md` > Requirement Freeze |
| Spawning multiple CDs in the fast pipeline | Fast path is single-CD only — work needing multiple coders means switch to full pipeline |
| Re-running build/test/coverage commands to grep output | Route output to `/tmp/<name>.txt` first, grep from file — see `{baseDir}/conventions/handle-large-output.md` |
| Shipper fixing issues that need ticket context | SP handles only separable mechanical fixes (CI config, branch rename) — anything requiring implementation context routes back to CD |
| Not asking user for target environment before git branch/worktree setup | Orchestrator MUST ask for environment before setting up git — it determines BASE_BRANCH, TARGET_BRANCH, and BRANCH_NAME |

---

## Shared Workflow Steps

### Ensure Jira Ticket

```
IF user provides a Jira ticket -> use it
IF no Jira ticket AND user wants one:
  -> Invoke standard:create-single-jira-ticket skill
  -> Get the ticket ID before continuing
IF user does not want a Jira ticket:
  -> Proceed without one; ticket system tracks work internally
```

### Orchestration Report & Jira Sync (end of pipeline)

1. Read the report template: `{baseDir}/templates/orchestration-report-template.md`
2. Gather ticket data using provider commands
3. Synthesize into the structured report
4. **Display the report to the user**
5. Offer Jira sync: "Sync this report to Jira ticket PROJ-xxxx?"
6. Offer Teams Journal sync — see **Teams Journal** section in the report template

---

## Branch Naming & Environment Selection

| Environment | Base Branch | Branch Pattern | Example |
|-------------|-------------|----------------|---------|
| Dev (dev) | `master` | `<ticket-id>-<short-desc>` | `proj-123-add-retry` |
| Staging (hotfix) | `production` | `hotfix-<ticket-id>-<short-desc>` | `hotfix-proj-123-fix-race` |
| Squad env | `<squad-branch>` | `<ticket-id>-<squad>-<short-desc>` | `proj-123-proj-new-feature` |

### Commit Messages

```
git commit -m "[PROJ-XXXX] <Title>

- <Change 1>
- <Change 2>"
```

### Environment Selection

Before spawning CD, the orchestrator MUST ask the user which environment. The answer determines `<BASE_BRANCH>`, `<BRANCH_NAME>`, `<TARGET_BRANCH>`, `<TARGET_ENV>`.

---

## Prompt Templates

When spawning any agent, read `{baseDir}/templates/prompt-templates.md` for the role's prompt template. Pre-fill ALL placeholders — including `<SKILL_INSTRUCTION>` (see Skill Resolution section above) — before spawning. Agent definitions are in the plugin's `agents/` directory (`orchestrate-*.md`), resolved by Claude Code via `subagent_type`.
