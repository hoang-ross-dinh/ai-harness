## 1. Plan, lanes and drawing

- [x] 1.1 `view/lanes.ts`: `MATE_GAP` and the `gap` of `LaneGraph` (the first mate row).
- [x] 1.2 `view/plan.ts`: the `gap` option, the gap that gives way before the cut, `Plan.gap`.
- [x] 1.3 `view/draw.ts`: the blank `Text` rows of the gap and the row counter of the cards. `view/sample.ts`: the sample keeps one row.

## 2. Tests

- [x] 2.1 The existing tests move from one fan-out row to 3 (lane rows, flight cells, identity colours, journal literals).
- [x] 2.2 `tests/mate-gap.test.ts`: the 3 blank rows, the lanes through them, the gap at 15, 14, 13 and 12 rows and the cut at 11, the cut only at gap 0, and no gap with no second mate.

## 3. Delivery

- [x] 3.1 `plugin.json` to 0.3.2.
- [x] 3.2 The plugin gate: `claude plugin test .`, `attention.test.sh`, `layers.test.sh`, `claude plugin validate .` and the type check.
- [x] 3.3a Review follow-up: the exact rows in the dock tests, the report card at reduced gaps, a flight at gap 0 with a cut, and the carve-out of the dropped gutter in the spec.
- [x] 3.3 One live run in a tmux server. Run 2026-11-30: Claude Code 2.1.332, `FM_QUARTERDECK=1 claude --plugin-dir plugins/firstmate-quarterdeck`, a private tmux server (`-L`) of 100x45, `/quarterdeck-demo`. Result: PASS. Three lane rows (`│││`) stand between the firstmate line and the first mate line, as the spec says. The demo crew has one second mate, so the gap-at-reduced-height cases stay with the unit tests of 2.2. The plugin gate (3.2) ran again on master: `claude plugin test .` 497 pass, `attention.test.sh` 47 checks, `layers.test.sh` 149 imports, `claude plugin validate .` and the type check, all pass.
- [x] 3.4 Rebase onto the default branch, then archive the change as its own docs commit. The branch starts at origin/master, so no rebase was needed.
