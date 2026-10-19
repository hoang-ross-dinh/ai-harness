## Why

A worker shows its name and age on the first line and its last report on a second line (round 6). A second mate still shows its report cut at the end of its name line (`○ alpha-mate…  1m  Round 6 OpenSpec change archived a…`). The captain wants the second mates to have their line like the workers: the same two-line form, with the same cut, the same empty case and the same hover card.

## What Changes

- Give each **second mate with a report a second line** with the report, indented under its name, cut to the pane width with an ellipsis, omitted when the report is empty. The first line keeps the state mark, the name and the age.
- Show the whole report in the **hover card** when the line cuts it, with the rules of the worker report card (under the line, or over it when there is no room under it).
- A second mate with a report **takes two rows of the map**. The cut with `+N more`, the dock arithmetic, the blank rows and the lanes count it.
- The lane gutter draws a `│` of the junction on the report row of a second mate whose deck has worker lines. A flight to a worker crosses that cell.
- A **collapsed deck** keeps its one summary line (`alpha-mate ▸ 1 worker · quiet 12m`) and shows no report, as today.
- The **firstmate line is not changed**: its report stays at the end of its line.
- Bump the plugin to 0.3.1.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `quarterdeck-layout`: the second mate report line, with the changes to the station line content, the worker report line, the width rule and the map cut that it needs.

The `quarterdeck-messages` spec is not changed: the card rule for report lines and cut log lines lives in `quarterdeck-layout` (Worker report line). The `quarterdeck-feed`, `quarterdeck-settings`, `quarterdeck-demo`, `quarterdeck-activation` and `quarterdeck-structure` specs are not changed: no record is read or written differently, the demo mates already carry reports, and the layers do not move.

## Impact

- `plugins/firstmate-quarterdeck/hooks/view/` (`text.ts`, `draw.ts`, `plan.ts`, `lanes.ts`), `tests/`, `README.md` and `plugin.json` (version 0.3.1). `marketplace.json` holds no per-plugin version.
- The live-pane journal moves by the one-cell-longer worker flights: a phase shift of the frame and arrival calls (450 to 448 calls, one fewer `ui.panes` check), and the demo hashes change. No new kind of host call.
