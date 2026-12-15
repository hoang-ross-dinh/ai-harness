## Why

The Settings drawer of the Bridge demo page offers seven controls, and the Quarterdeck settings pane offers more: a sample that blinks, a legend of every symbol, a layout mode and a line of help for each row. A reviewer cannot judge Bridge settings against the pane while the drawer lacks them. A second mate also cannot be reduced to a short summary, so a crew of many workers fills the card.

## What Changes

- Settings drawer: every Quarterdeck setting and view, in groups with a header each: Appearance, Messages, Motion, Refresh, Layout, then a live Sample and a Legend. The drawer scrolls.
- Layout group: the stored `mode` value (`collapse` or `cap`) gets a control in the drawer. The "Collapse idle/done" switch on the crew card keeps working and writes the same value.
- Sample: four lines of an invented crew in the chosen preset and time format, with the name of the second mate blinking for the chosen blink time, speed and style.
- Legend: every symbol of the Quarterdeck legend (13 rows).
- Collapsible second mate: each second mate collapses to one stats line, `<n> workers: <a> working, <b> waiting, <c> stopped, <d> done, <e> idle`, with the state marks. Zero counts are left out. One demo mate starts collapsed and the others start expanded.
- A table in the design that maps each Quarterdeck setting to its place in the drawer, and lists what is not carried over and why.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `bridge-demo-ui`: the Settings drawer requirement is replaced, and the sample, the legend and the collapsible second mate are added.

## Impact

- Changed: the web part only (drawer, sample, legend, crew tree, demo data) and its tests.
- No change to the server, the API, the settings keys, the stored values or the settings database. The eight keys that the server validates already cover every Quarterdeck setting, so no migration and no new key.
- Out of scope: any wiring of a live crew, and the live page and the Settings page.
