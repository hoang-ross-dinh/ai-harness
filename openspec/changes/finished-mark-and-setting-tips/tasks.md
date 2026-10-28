## 1. Finished mark

- [x] 1.1 `types.ts`: `State` gains `finished`. `model/crew.ts`: gone and a last status line of `done` or `ready` is `finished`.
- [x] 1.2 `view/text.ts`: the `✓` mark and its colour (the `idle` colour). `view/plan.ts`: urgency after idle, and no effect on the deck collapse. `view/legend.ts`: the `✓` row, `LEGEND_ROWS` 16.

## 2. Setting tooltips

- [x] 2.1 `view/settings-pane.ts`: the `TIPS` table (one meaning for each of the 7 rows), the hover scope on each row of choices, and one card for each row as the last children of the pane.

## 3. Tests

- [x] 3.1 `tests/finished.test.ts`, `tests/legend.test.ts`: done and gone, no done and gone, done and window present, failed and gone, a later `working` line, the `✓` width and colour, the urgency, the legend row.
- [x] 3.2 `tests/setting-tips.test.ts`: 7 scopes and 7 cards with the exact text, no new row (16 rows), each card inside the pane, no card for `Legend…`.

## 4. Delivery

- [x] 4.1 `plugin.json` to 0.3.3.
- [ ] 4.2 The plugin gate: `claude plugin test .`, `attention.test.sh`, `layers.test.sh`, `claude plugin validate .` and the type check.
- [ ] 4.3 One live run in a tmux server (D9).
- [ ] 4.4 Rebase onto the default branch, then archive the change as its own docs commit.
