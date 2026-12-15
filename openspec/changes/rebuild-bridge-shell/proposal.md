## Why

The Bridge pages have a plain header, a modal Settings drawer that holds the legend and a sample, and a live page that looks different from the demo page. A reviewer cannot open Settings and still see the crew map, the legend crowds the settings, and a crew with many workers fills the card. The captain approved a design that fixes these points.

## What Changes

- Shell: a left menu of pages (Crew Map today) and a header with name, host badge, connection state, update time, pause, theme and a Settings button.
- Settings: a non-modal slide-in panel on the right with two tabs, Crew Map and General. It replaces the drawer and the Settings page. It has no sample and no legend.
- Legend: a "?" button in the crew card header opens a popover with the full legend. Each mark gets a short tooltip.
- Second mate: each second mate folds to one stats line. A message into a folded mate opens it unless the person folded it by hand.
- Live route: it draws the same shell, panel, legend and fold as the demo route. The live data path does not change.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `bridge-demo-ui`: the header, the Settings drawer and the crew map card requirements change, and the shell, the legend popover and the second mate fold are added.

## Impact

- Changed: the web part and its tests.
- Removed: the old live crew map, the old messages box and the Settings page.
- No change to the server, the API, the settings keys, the stored values or the settings database.
