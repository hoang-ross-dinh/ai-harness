## Why

The captain uses few workers and wants the height of the pane used. Two things get in the way. The log sits right under the agents map, so it moves each time an agent comes or goes. The time of a log row is always a clock (`10:42`), and a message from 3 minutes ago reads better as `3m`. A worker line also hides its last report at the end of the first line, where a narrow pane cuts it.

## What Changes

- Add a **Time** setting with three choices: `relative`, `clock` and `dynamic` (default `dynamic`: relative under 3 hours, then the clock form). The clock form adds the day (`17 Oct 10:42`) for a message of another day. The log rows use it. Times are computed from the records of the latest refresh, so they advance at each refresh.
- Dock the **messages box** (the rule and N message rows) to the bottom edge of the pane at a fixed height. Blank rows sit between the agents map and the box, so the box does not move when agents come and go. N is a new **Box** setting, 3 to 15 message rows, default 5: the rule is extra, so the default box keeps the 5 message rows of today and is 6 rows high.
- When the pane is too short for the whole map and the box, **cut the map first**: the box keeps its rows, the map drops its lowest lines and one `+N more` line replaces them. The line shows a yellow `◆` and a count when a hidden agent waits for the captain (`+4 more, 1 ◆`). When the pane is too short even for the header and the box, the box shrinks toward 3 message rows and the rule.
- Give each **worker a second line** with its last report, indented under the name and cut to the pane width with an ellipsis. The first line keeps the state mark, the name and the age.
- Show the whole text in a **tooltip card** while the pointer is on a worker report line or on a message line of the box, when the line cuts it. The mods API has no pointer event for a pane, but it has a declarative hover (no hook runs), and the card uses it. See the design.
- At 49 columns and wider, the settings pane stays within the measured window of 16 rows, so Up and Down still walk every row. Two rows (Time and Box) are added and the `Colours` section rule is removed to pay for them. A narrower pane wraps its choice rows and needs 18 rows (40 to 48 columns) or 29 rows (24 columns), as it did before this change, and Up and Down then scroll it.
- Bump the plugin to 0.3.0.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `quarterdeck-layout`: the docked box, the map cut with `+N more`, the worker report line.
- `quarterdeck-messages`: the log shows the box rows and the Time setting.
- `quarterdeck-settings`: the Time and Box rows, the pane rows, the two store keys.

The `quarterdeck-feed` spec is not changed: no record is read or written differently.

## Impact

- `plugins/firstmate-quarterdeck/hooks/` (`model/time.ts`, `view/dock.ts`, `view/plan.ts`, `view/lanes.ts`, `view/draw.ts`, `view/text.ts`, `view/settings-pane.ts`, `view/sample.ts`, `app/settings-table.ts`, `app/session.ts`, `register.ts`), `tests/`, `README.md`, `plugin.json` and `marketplace.json` (version 0.3.0).
- Two new store keys (`timeFormat` and `boxRows`). A store of an older round has neither and takes the defaults.
- The journal test literals move by two `store.get` calls at the session start.
