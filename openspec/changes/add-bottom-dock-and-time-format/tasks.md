## 1. Group A: the Time setting

- [x] 1.1 `model/time.ts`: the choices, the parser, the default and the pure `timeText(at, now, choice)`, with unit tests at 9 s, 10 s, 59 s, 60 s, 59 m, 3 h minus 1 s, 3 h, another day, midnight, a future time and a missing time.
- [x] 1.2 The Time row in the SETTINGS table and in the settings pane (the `Colours` rule is removed to keep the pane within 16 rows), the sample line follows the highlighted choice, the stored key `timeFormat` and the default `dynamic`.
- [x] 1.3 The log rows use the choice and one time width for the rows shown. Update the journal literals for the extra store read, and say so in the commit message.

## 2. Group B: the bottom dock

- [x] 2.1 The Box setting (3 to 15, default 5): table row, pane row, store key `boxRows`.
- [x] 2.2 `view/dock.ts`: the pure layout of the pane rows (box height, map budget, blank rows).
- [x] 2.3 The worker report line: the second line, the lane continuation row and the flight cells.
- [x] 2.4 The docked box, the blank rows, the map cut and the `+N more` line with the waiting count.
- [x] 2.5 Tests at heights 10, 16, 24 and 40 and widths 50 and 100, with a hidden waiting agent, with no agents, with more messages than the box holds, and with the settings pane inside 16 rows.

## 3. Group C: the tooltip probe

- [x] 3.1 Read the API types for a pane hover or mouse event and run live probes. Record the evidence in the data notes of the design.
- [x] 3.2 The API has no pointer event for a pane but has a declarative hover, so the card is built on it: `cardRows`, `reportLine`, `Pane.cards`, the hover scope of the report row, and `tests/tooltip.test.ts`.

## 4. Delivery

- [x] 4.1 README: the new settings and what the box does. The demo still tells its story. The legend text.
- [x] 4.2 `plugin.json` to 0.3.0. The marketplace entry of the plugin holds no version, so there is nothing to change in `marketplace.json`.
- [ ] 4.3 One live run in a tmux server (130x50 and a short pane): `/quarterdeck-demo` and `/quarterdeck-settings`.
- [ ] 4.4 Rebase onto `origin/master` and run the whole gate.
