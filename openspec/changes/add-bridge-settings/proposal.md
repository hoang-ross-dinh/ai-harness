## Why

The Quarterdeck pane keeps its options on one machine. A browser view is opened from several devices, and a person expects the same options on each of them. The crew page also holds its first options (time format, collapse) in the browser only, so they reset at each load. Bridge needs settings that live on the server and are shared by every tab and device.

## What Changes

- Add a settings store in the server's own SQLite file, a settings API with strict validation, a broadcast of each change and a Settings page.
- Link the `refresh` setting to the poll interval of the crew stream, so a change applies from the next poll.
- The crew page takes its time format and its collapse rule from the stored settings. This replaces the browser-only options of the crew-view change.
- Add the settings names and defaults of the Quarterdeck pane. The effect of `preset`, `box`, `blink`, `speed` and `style` on the page is outside this change. The server stores and broadcasts them.

## Capabilities

### New Capabilities
- `bridge-settings`

### Modified Capabilities
None. The crew-view requirements name the collapse rule and the time formats and not where the choice is kept, so this change adds the source of the choice in `bridge-settings` and edits no crew-view requirement.

## Trade-offs

- **Strings, never converted.** A value must equal one of the listed string choices. `5` as a number is refused where `"5"` is the choice. This keeps a stored value always one of the listed choices, at the cost of a stricter client.
- **A database file, not a config file.** The settings change at run time from any device, so a file that the operator edits would not fit. The cost is one file that the server writes, in a folder outside every firstmate home.

## Impact

- New: `apps/firstmate-bridge/prisma/` (schema and migration), the settings store, hub and API under `server/`, the Settings page and data layer under `web/`, tests, README text.
- The only file that the server writes is its own database file. It still writes no firstmate record.
