# Logging Conventions Reference

This file documents the structured report format and examples for all agent roles. The main SKILL.md keeps only a brief summary and pointer here.

---

## Structured Report Format

All agents log to the ticket system using this format:

```
$TICKET_CLI comment <id> "SUMMARY: <one-line outcome>

## What Changed
- <file or artifact>
  - <specific change>

## Decisions Made
- <decision> — <why>

## Issues Found
- <finding> — <detail>

## Next Steps
- <next action>
" --author <role>
```

Not all sections apply to every log. Use what's relevant. Omit empty sections.

---

## Formatting Rules — Scannable, Not Prose

- **What Changed**: each file is a backtick-quoted bullet; specific changes are sub-bullets underneath. Never combine multiple files into one sentence.
- **Decisions Made**: one bullet per decision. Lead with what, follow with why.
- **Issues Found**: one bullet per issue. Lead with the finding, follow with detail.
- **Reviewer verdict**: use sub-sections (`## Verification`, `## Scope`) instead of packing everything into the SUMMARY line.
- **QC results**: structured items (scope, result, counts), not prose.

---

## Examples

**TL:**
```bash
$TICKET_CLI comment <id> "SUMMARY: Decomposition complete — 1 CD, 2 files

## What Changed
- Analyzed ticket scope
  - `api/views/v5/view_event_mapping.py` — main implementation target
  - `tests/test_add_item.py` — test coverage

## Decisions Made
- Single CD sufficient: one logical branch, no parallel work needed

## Next Steps
- Spawn CD + QA in parallel
" --author tech-lead
```

**CD:**
```bash
$TICKET_CLI comment <id> "SUMMARY: Implemented shipment-events-only path

## What Changed
- `api/views/v5/view_event_mapping.py`
  - Added branch at line 458 for shipment-events-only flow
  - Guard on `parcel is None` before parcel-dependent logic
- `tests/test_add_item.py`
  - 4 new tests for the None-parcel path

## Decisions Made
- Used `start_event_processing` pattern with `parcel=None`: matches existing flow, avoids sentinel object
" --author coder
```

**R:**
```bash
$TICKET_CLI comment <id> "SUMMARY: APPROVED

## Verification
- Shipment-events-only branch: guard on `parcel is None` is correct
- `start_event_processing(parcel=None)`: downstream callers handle None safely
- Tests: 4 new tests cover happy path + edge cases

## Issues Found
- Minor: could add metric counter for None-parcel calls (non-blocking)

## Scope
- No functional logic changes outside the new branch
- No multi-tenancy or auth changes
" --author reviewer
```

**QC:**
```bash
$TICKET_CLI comment <id> "SUMMARY: 4/4 new tests passed, 0 regressions

## Test Scope
- New: `tests.test_add_item` (4 tests)
- Regression: `api.tests.v5` (full suite)

## Results
- New tests: 4/4 passed
- Regressions: 0 new failures
- Pre-existing failures: 20 (on master, unrelated)
" --author qc
```
