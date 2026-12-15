## Context

The web part uses React, Ant Design and TanStack Query. The demo crew is built from synthetic records by the same pure crew model as the live view, and it plays a short scenario against the clock.

## Decisions

- **One theme source.** `theme.ts` holds the colour presets, drawn for a dark surface. `presetFor(preset, 'light')` darkens each colour toward black until its contrast against white is at least 4.5. One table serves both themes, and a gray preset stays gray. Surface colours come from Ant Design tokens, and `themeFor(mode)` picks the dark or the default algorithm.
- **Theme is a browser choice.** The mode is stored in the browser (`localStorage`), then follows the system preference. It is not one of the settings keys, so the server and its database do not change.
- **Pause freezes the view, not the data.** The shown crew, its clock and its "Updated" time freeze together. The scenario keeps playing underneath, and resume shows the current state.
- **No layout jump.** Every row has fixed line heights and always draws its activity line. The messages panel keeps the height of the chosen row count. The crew card scrolls above the docked panel.
- **Flights stay.** The motion of the pane (a flight along the lane, and the blink of a receiver) is kept. The lane glyph sits on the connector line and takes no space in the row.
- **Icons are inline SVG.** Six small paths do not justify a new dependency, and the page loads nothing from another host.
- **Per-deck chevron.** A deck can be closed in the tab. This state is local and is not a setting.
- **Same data layer.** The drawer and the switch use the existing settings hook and save call. The demo page opens no crew query and no crew stream.

## Risks

- The live page still has the older look until a later change moves it to the same components.
