# Convention: implement-with-notes

Capture implementation decisions that aren't in the spec as additional sections in your ticket comment reports. These are micro-ADRs for in-flight work — they help reviewers understand *why* you did what you did, not just *what* you did.

## Additional Report Sections

When the threshold below is met, append these sections to your structured ticket comment (after the standard sections):

```
## Implementation Notes

### [TAG] One-line title
**Why:** <required — what constraint, ambiguity, or surprise drove this choice>
**Alternatives considered:** <optional — what else you weighed and why you didn't pick it>
**Impact:** <optional — what this affects going forward, what to watch>
```

Tags: `[deviation]` · `[tradeoff]` · `[gotcha]` · `[open-question]`

Multiple entries go under the same `## Implementation Notes` heading. Each entry is a separate `### [TAG] title` block.

## Threshold — When to Log

Log if any apply:
- Spec was silent or ambiguous and you picked an answer
- You deviated from what the spec said
- You picked one defensible option over another
- You hit a surprise (lib bug, doc mismatch, undocumented behavior)
- You left a TODO / hack / simplification for follow-up

Don't log: naming choices, formatting, routine refactors, obvious types.

**Rule of thumb:** *Would a thoughtful reviewer be surprised or push back?* If no, skip.

## Example

```
$TICKET_CLI comment <id> "SUMMARY: Implemented shipment-events-only path

## What Changed
- `api/views/v5/view_event_mapping.py`
  - Added branch at line 458 for shipment-events-only flow
  - Guard on `parcel is None` before parcel-dependent logic
- `tests/test_add_item.py`
  - 4 new tests for the None-parcel path

## Decisions Made
- Used `start_event_processing` with `parcel=None`: matches existing flow, avoids sentinel object

## Implementation Notes

### [deviation] Used parcel=None instead of sentinel object
**Why:** The spec assumed a Parcel instance always exists, but the shipment-events-only path has no parcel. Creating a sentinel Parcel would require nullable FK changes downstream.
**Alternatives considered:** Sentinel Parcel with is_placeholder=True — rejected because it leaks into analytics queries.

### [gotcha] Django signals fire even with parcel=None
**Why:** post_save on EventLink triggers parcel_updated signal. Added a guard to skip when parcel is None. Not documented in the signal handler.
**Impact:** Any new signal listener on EventLink must also handle the None-parcel case.
" --author coder
```

## Discipline

- Log inline with each ticket comment — don't batch notes across multiple commits
- If nothing meets the threshold, omit the Implementation Notes section entirely (don't add an empty one)
- Keep entries concise — a few sentences per section, not paragraphs
