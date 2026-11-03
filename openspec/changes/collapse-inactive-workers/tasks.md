## 1. Plan

- [x] 1.1 `view/plan.ts`: the open-deck step under the rule, run when the first `cutMap` cuts, in collapse mode only.

## 2. Tests

- [x] 2.1 `tests/collapse-inactive.test.ts`: one test group for each of D1 to D4 and the open decisions.

## 3. Delivery

- [x] 3.1 README line on collapse mode, `plugin.json` to 0.3.3.
- [x] 3.2 The plugin gate: `npm test`.
- [ ] 3.3 Rebase onto the default branch, then archive the change as its own docs commit.
- [x] 3.4 D5 (a finished worker collapses with the idle workers, label `+N idle/done`) and `plugin.json` to 0.3.4.
