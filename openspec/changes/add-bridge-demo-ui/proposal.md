## Why

The demo crew page is plain: a dark box with short rows, and no controls in the header. A reviewer cannot judge the intended look and feel of Bridge from it. The first review needs the target look on invented data, with no real crew behind it.

## What Changes

- Rebuild the demo crew page on Ant Design components: a header, a "Crew map" card with state counters, a docked messages panel and a Settings drawer.
- Header: app name with icon, host badge, status, "Updated" time, a pause button, a light/dark theme toggle and a Settings button.
- Crew map: coloured mate names, the state word, an activity line under each name, the age on the right, and workers on a connector line in the colour of their mate. A "Collapse idle/done" switch writes the existing `mode` setting.
- Settings drawer: one control for each of the seven other settings, with a line of help under each.
- Light and dark theme from one theme table. The colour presets are darkened for the light theme until they read on white.
- Richer synthetic demo data: three decks, eleven workers, every state, and messages in both directions.
- The demo opens at `#/demo` and at the short form `#demo`.

## Capabilities

### New Capabilities
- `bridge-demo-ui`

### Modified Capabilities
None.

## Impact

- Changed: the web part only (demo page, crew tree, messages panel, drawer, theme, demo data) and its tests.
- No change to the server, the API, the settings keys or the settings database.
- The live crew page and the Settings page keep their current look and data flow. A later change may move them to the same components.
