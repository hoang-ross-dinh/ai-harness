## Why

In collapse mode the pane keeps the top of the map and drops the bottom when the pane is too short (the `+N more` cut). The captain sees every second mate only while the tree fits. The captain wants the reverse: see all second mates, and give up the inactive workers first. Under a height limit, an open deck keeps at most 3 active workers.

## What Changes

The captain made 5 decisions: 4 in the clarify round and D5 later.

1. **D1, active means waiting, stopped or working.** An idle worker is inactive and collapses first. A stopped worker stays in, because a dead worker with an open task needs attention.
2. **D2, the pane height drives the rule.** The rule applies only while the map does not fit the rows of the pane. The pane height is the host `scroll.bodyRows` of a docked pane, which the mod already reads as `View.rows`. IF the host gives no height, THEN the rule does not apply and the pane keeps its current form. A fallback height is not built.
3. **D3, collapse mode only.** Cap mode does not change.
4. **D4, quiet second mates keep their one-line form.** The new rule applies to open decks: the idle workers go behind one `+N idle/done` line, and at most 3 active workers stay, most urgent first (waiting, stopped, working).

5. **D5, a finished worker is inactive. DECIDED by the captain ("fix finished rank").** WHEN the collapse rule applies, a finished worker (`✓`) collapses with the idle workers and never holds an active slot, so the rank refines D7 of `finished-mark-and-setting-tips`: D7 ranks finished after idle as a separate rank, and D5 puts both in one bucket under the collapse rule. The line reads `+N idle/done` so it stays true when it counts finished workers.

The `+N more` cut of the map stays as the last step, for a map that still does not fit.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `quarterdeck-layout`: five requirements, one for each decision (D5 amends the active-worker rule).

No record is read or written differently. The mod stays a view: it writes no firstmate record, sends no message and changes no tmux window.

## Impact

- `plugins/firstmate-quarterdeck/hooks/view/plan.ts` (the open-deck step of the plan), `tests/`, the README line on collapse mode, and `plugin.json` (version 0.3.4).
- A docked pane that is too short shows fewer worker lines and more second mates than before.
- Existing test fixtures changed. The worker fixtures of `dock.test.ts`, `mate-gap.test.ts` and `mate-report.test.ts` moved from idle to working (and `○` to `●` in their literals), so those tests still reach the map cut instead of the new rule. The demo blink test draws a 60-row pane, so the whole map shows.
