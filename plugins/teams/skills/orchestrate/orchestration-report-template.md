# Orchestration Report Template

At the end of every workflow (fast or full), the orchestrator generates this report,
displays it to the user, then offers to sync it to Jira.

## How to Use

1. Read the full ticket data: `$TICKET_CLI show <id>` — this returns notes, state history, metadata, timestamps, AND all agent comments. For provider-specific data sourcing details, see `{baseDir}/ticket-system/providers.md`.
2. **Extract each agent's structured comments** from the ticket data. Do NOT summarize from memory — the agents logged detailed reports (What Changed, Decisions Made, Implementation Notes, Verification, Test Results) and the report must reflect that depth.
3. Synthesize into the template below — do NOT dump raw comments, but preserve the substance (decisions, findings, convention notes)
4. **Display the report to the user** in the conversation
5. Then offer: "Sync this report to Jira ticket PROJ-xxxx?"

**Provider-aware data sourcing:**
- Providers with `commentsChannel: immutable` (e.g., beads, backlog) have structured, author-attributed comments — use `$TICKET_CLI comments <id> --json` for normalized extraction
- Providers with `commentsChannel: emulated` (e.g., beans — deprecated) store activity in the ticket body — parse `## [role] timestamp` sections
- Skip report sections that can't be reliably reconstructed from the provider's data

## Template

```
**Orchestrated Implementation Summary (ticket: <TICKET_ID>)**

**Pipeline:** <fast-path | full-pipeline>
**Branch:** `<BRANCH_NAME>` (commit `<SHORT_SHA>`)
**MR:** <MR_URL or "N/A">

---

### Changes
<For single-repo — flat list:>
- `<file_path>`: <1-line description of change>

<For multi-repo — group by repo:>
**<repo_name>**
- `<file_path>`: <1-line description of change>

---

### Implementation Decisions
- <decision>: <rationale>

---

### Implementation Notes
<Convention-defined entries from CD's reports. Omit section if none were logged.>
- **[tag] title**: <why + impact>

---

### Reviewer Findings
<Substantive verification detail from R's reports — not just "Approved".>
- <finding or verification point>
<For rejections that were resolved: include rejection reason and resolution.>

---

### Test Results
- **Scope:** <what was tested>
- **New tests:** <count> passed
- **Regressions:** <count or "none">
- **Pre-existing failures:** <count if any, note "unrelated">

---

### Activity Log
| Time | Agent | Result |
|------|-------|--------|
| <YYYY-MM-DD HH:MM> | <role> | <summary items> |

---

### Review Cycles
- **Total cycles:** <N>
<If N > 1, list each rejection reason and fix summary.>
<If N == 1: "Approved on first review.">

---

### State Transitions
| Timestamp | Phase | Reason |
|-----------|-------|--------|
| <ts> | coding | Assigned to coder |
| <ts> | review | Implementation done |
| <ts> | testing | Review passed |
| <ts> | done | All tests passed |

(For providers without state machine: reconstruct from `## [Phase: X]` entries in body, or skip if unavailable)

---

### Lead Time
- **Start:** <ticket creation timestamp>
- **End:** <ticket close timestamp>
- **Total:** <elapsed time in hours and minutes>

---

### Out of Scope
<Items from comments/notes tagged as out-of-scope or deferred.
If none: "None identified.">
```

## Section Guidelines

### Changes
- Source: CD's ticket comments ("## What Changed" sections)
- Granularity: file-level with sub-bullets for specific changes
- Use backtick-quoted file paths

### Implementation Decisions
- Source: CD's "## Decisions Made" sections from ticket comments
- One bullet per decision — lead with what, follow with why
- Include decisions from all CD comments (initial + fix cycles)

### Implementation Notes
- Source: CD's convention-defined sections (e.g., `## Implementation Notes` from the `implement-with-notes` convention)
- Preserve the tags: [deviation], [gotcha], [tradeoff], [open-question]
- Omit this section entirely if CD logged no convention notes

### Reviewer Findings
- Source: R's verdict comments — extract from "## Verification" and "## Issues Found" sections
- Include substantive verification detail, not just the verdict word
- For rejection cycles: include what was rejected and how it was resolved

### Test Results
- Source: QC's structured report — extract from "## Test Scope" and "## Results" sections
- Include: what was tested, pass/fail counts, regression status
- Note pre-existing failures separately (with "unrelated" qualifier)

### Activity Log
- Source: ALL ticket comments, chronological
- Format: table with Time, Agent, Result columns
- For providers with immutable comments: use author + timestamp directly
- For providers with emulated comments: parse `## [role] timestamp` headers from body
- Result column: key outcomes from that comment — can be multiple items separated by ` · ` or `<br>`
- Include orchestrator's own transition entries
- Do NOT paste raw comment text

### Review Cycles
- Source: ticket tags (review-cycle:N) if tags supported, else count review rejection entries in comments
- For rejections, extract the core reason only

### State Transitions
- Source: state transition records from `$TICKET_CLI show` (if provider tracks them), or `## [Phase: X]` body entries
- Include all transitions, including review rejections cycling back to coding
- If provider doesn't support structured state history, reconstruct best-effort from comments

### Lead Time
- Source: ticket creation and close timestamps from `$TICKET_CLI show`
- Calculate elapsed time in hours and minutes

### Out of Scope
- Scan for phrases: "out of scope", "deferred", "not in this MR", "tracked separately"
- If nothing found, write "None identified."

## Teams Journal

After step 5 (Jira report sync offer), offer a second action:

> "Also sync Teams Journal to Jira ticket PROJ-xxxx? This posts all ticket comments as a single Jira comment, full text preserved."

If the user accepts:

1. Fetch structured comments: `$TICKET_CLI comments <id> --json`
   Returns: `[{ "author": "...", "text": "...", "created_at": "..." }]`
2. Sort ascending by `created_at`.
3. Convert each `created_at` from UTC to UTC+07:00. Format: `YYYY-MM-DD HH:MM:SS`.
4. Build the journal string using this exact format:

```
## Teams Journal

*author* — YYYY-MM-DD HH:MM:SS:
(full original comment text)
---
*author* — YYYY-MM-DD HH:MM:SS:
(full original comment text)
```

Rules:
- `---` separator appears **between** comments, not after the last one
- Full `text` field — no truncation or summarization
- Include every comment regardless of author/role (tech-lead, coder, reviewer, qc, orchestrator, qa, shipper, user)
- Comments ordered chronologically by `created_at`

5. Post via Atlassian MCP `addCommentToJiraIssue`:
   - `issueIdOrKey`: the Jira ticket ID (same as used for the report sync)
   - `comment`: the journal string from step 4
   - `contentFormat`: `"markdown"`
