## 1. Plan

- [x] 1.1 `view/plan.ts`: the open-deck step under the rule, run when the first `cutMap` cuts, in collapse mode only.

## 2. Tests

- [x] 2.1 `tests/collapse-inactive.test.ts`: one test group for each of D1 to D4 and the open decisions.

## 3. Delivery

- [x] 3.1 README line on collapse mode, `plugin.json` to 0.3.3.
- [x] 3.2 The plugin gate: `npm test`.
- [x] 3.3 Rebase onto the default branch, then archive the change as its own docs commit. The branch starts at origin/master, so no rebase was needed. The plugin gate ran again on 2026-11-30 with Claude Code 2.1.332: `claude plugin test .` 497 pass, `attention.test.sh`, `layers.test.sh`, `claude plugin validate .` and the type check all pass.
- [x] 3.4 D5 (a finished worker collapses with the idle workers, label `+N idle/done`) and `plugin.json` to 0.3.4.
