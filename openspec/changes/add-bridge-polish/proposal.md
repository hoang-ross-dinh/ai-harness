## Why

The settings `preset`, `box`, `blink`, `speed` and `style` are stored but change nothing on the page. The Quarterdeck pane gives them a meaning: colour presets, a flight of a dot along the lane when a message goes by, and a blink of the receiver. The web view needs the same, and it needs a way to see every mark, flight and blink with no real record behind it.

## What Changes

- Add the capability `bridge-appearance`: the four colour presets and how the page applies them, the message row count, the flight and blink animations with their defaults and limits, the reduced-motion rule and the demo crew.
- The page applies the settings `preset`, `box`, `blink`, `speed` and `style`.
- Add a demo page with an invented crew that plays a short scenario and reads no record.
- The pixel layout is NOT specified here. The requirements name behaviour and defaults only.

## Capabilities

### New Capabilities
- `bridge-appearance`

### Modified Capabilities
None. The settings table of `bridge-settings` already holds the names, choices and defaults that this capability uses.

## Trade-offs

- **The same rules as the pane.** The flight and the blink follow the pane, so one fleet reads the same in both views. A change of the rules in the pane needs the same change here.
- **A dark surface.** The presets assume a dark background, as in a terminal. The page draws the crew on a dark surface and does not follow the light theme of the component library.
- **The demo runs the real model.** The demo writes raw records in the record formats and runs the same crew model as the live page, so the demo cannot drift from the live view. The cost is that the demo knows the record formats.

## Impact

- New: the colour presets, the motion code, the demo scenario and their tests under `apps/firstmate-bridge/web/` and `tests/`.
- The crew stream now starts when the live crew page opens and not at page start, so the demo page makes no crew request.
