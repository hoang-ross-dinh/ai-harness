## 1. Plan and lanes

- [x] 1.1 `view/text.ts`: `reportLine(a, cols, indent)` with the indent of the mate (2) and of the worker (3), tests for both.
- [x] 1.2 `view/plan.ts`: the unit rows of a mate with a report, tests for the cut, the `+N more` count and the dock arithmetic.
- [x] 1.3 `view/lanes.ts`: the spacer cell under the mate junction, its glyph and colour, the route through it, tests that the lane rows equal the drawn rows.

## 2. Drawing

- [x] 2.1 `view/draw.ts`: the mate station without the report, the report row, the hover box and the card rows (the counter of `cards()`).
- [x] 2.2 Tests at heights 10, 16, 24 and 40 and widths 24, 50 and 100: open, cap, collapsed, cut with a hidden waiting agent, empty report, CJK and emoji text, the card of a cut mate report, a flight to a worker under a mate with a report, the demo data.

## 3. Delivery

- [x] 3.1 README: the mate line (done). The legend and the demo need no change: the legend has no line text and the demo mates already carry reports.
- [x] 3.2 `plugin.json` to 0.3.1.
- [x] 3.3 One live run in a tmux server (130x50 docked, a 100x40 inline pane and a 130x30 docked pane): two lines for a mate with a report in all three, the hover card for a cut mate report in the docked pane, gone when the pointer left.
- [ ] 3.4 Rebase onto `origin/master` and run the whole gate, then archive the change as its own docs commit.
