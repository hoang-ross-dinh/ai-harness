## 1. Plan and lanes

- [ ] 1.1 `view/text.ts`: `reportLine(a, cols, indent)` with the indent of the mate (2) and of the worker (3), tests for both.
- [ ] 1.2 `view/plan.ts`: the unit rows of a mate with a report, tests for the cut, the `+N more` count and the dock arithmetic.
- [ ] 1.3 `view/lanes.ts`: the spacer cell under the mate junction, its glyph and colour, the route through it, tests that the lane rows equal the drawn rows.

## 2. Drawing

- [ ] 2.1 `view/draw.ts`: the mate station without the report, the report row, the hover box and the card rows (the counter of `cards()`).
- [ ] 2.2 Tests at heights 10, 16, 24 and 40 and widths 24, 50 and 100: open, cap, collapsed, cut with a hidden waiting agent, empty report, CJK and emoji text, the card of a cut mate report, a flight to a worker under a mate with a report, the demo data.

## 3. Delivery

- [ ] 3.1 README: the mate line. The legend and the demo text where they mention the line.
- [ ] 3.2 `plugin.json` to 0.3.1.
- [ ] 3.3 One live run in a tmux server (130x50 docked, a 100-column inline pane and a 30-row pane).
- [ ] 3.4 Rebase onto `origin/master` and run the whole gate, then archive the change as its own docs commit.
