## Why

The firstmate line and the first second mate line sit one blank row apart. The lanes fan out from the firstmate in that row. The captain wants more air between the firstmate and the second mates: 3 blank rows.

## What Changes

- Leave **3 blank rows** between the firstmate line and the first second mate line, WHEN the pane shows the firstmate line and at least one second mate line. The lanes run through the 3 rows, so the tree stays connected.
- WHEN the pane is too short for 3 rows, the pane **reduces the gap (3, 2, 1, 0) before it cuts a mate line**.
- WHEN no second mate is shown, the pane draws **no gap**.
- Name the gap once: a constant `MATE_GAP`. The settings sample keeps its one fan-out row: it is a preview of 3 lines, not the pane.
- Bump the plugin to 0.3.2.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `quarterdeck-layout`: the gap under the firstmate line, with the lanes through it and the gap that gives way before the cut. The lane example of the first requirement changes with it.

The other specs are not changed: no record is read or written differently, and the layers do not move.

## Impact

- `plugins/firstmate-quarterdeck/hooks/view/` (`lanes.ts`, `plan.ts`, `draw.ts`, `sample.ts`), `hooks/types.ts` (`Plan.gap`), `tests/`, and `plugin.json` (version 0.3.2). The README has no text about the fan-out row.
- A pane with a second mate is 2 rows taller when it is not docked, and a docked pane has 2 blank rows less above the box. A flight from the firstmate walks 2 more cells, so the live-pane journal literals move (448 to 458 calls, 1261 to 1277 calls). No new kind of host call.
