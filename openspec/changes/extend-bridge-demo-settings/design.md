## Context

The Quarterdeck settings pane is a terminal view: rows of choices that a focus ring walks, a hover card with a tip for each row, a four-line sample, and a legend in a pane of its own. The Bridge drawer is a web view with the same eight stored settings. The server table `choices.ts` already holds every Quarterdeck key and value, so this change adds no server key.

## Decisions

- **Groups follow the pane.** Appearance (preset, time), Messages (box), Motion (blink time, speed, style), Refresh, Layout (mode), then Sample and Legend. Each group is a section with a header, and the drawer body scrolls, so no part is hidden.
- **Layout has two controls for one value.** The drawer control and the "Collapse idle/done" switch both write `mode`. The settings stream keeps them equal. The drawer says `show all` where the stored value is `cap`, because the demo page lists every worker for it. The stored values do not change.
- **The sample reuses the blink rule.** `sampleBlinkOn` calls the same `Blinks` class as the live blink, so the sample and the crew map cannot drift. The sample blinks for the blink time, rests 1.5 s and starts again, so a new choice shows without a message. With reduced motion or blink `off` it does not blink.
- **The legend is one component.** The live page and the drawer render the same `Legend`, and the drawer leaves out its heading because the section has a header.
- **Collapse is local state, owned by the page.** The collapsed second mates are a set of ids in the tab. The demo page owns the set and gives it to the tree and to the motion. The workers of a collapsed mate then have no row, so a flight walks only the rows that are drawn, and a message to a hidden worker draws no flight. The set starts from a list in the demo data, survives a refresh of the crew and a change of the Collapse idle/done switch, and is not a setting.
- **The stats line counts every worker.** It ignores the Collapse idle/done switch, so a collapsed mate reads the same either way. A state with no worker is left out. The line replaces the activity line, so the row keeps its height.
- **Keyboard comes from a native button.** The chevron is a `button`. Enter and Space press it, `aria-expanded` reports the state, and a focus ring shows for the keyboard only.

## Quarterdeck settings and where they live now

| Quarterdeck item | Drawer place | Stored key |
|---|---|---|
| Preset row (default, high-contrast, colour-blind, monochrome) | Appearance › Colour preset, with the marks of each preset | `preset` |
| Time row (relative, clock, dynamic) | Appearance › Time format | `time` |
| Box row (3 to 15 message rows) | Messages › Message rows | `box` |
| Motion › Blink (off, 1s, 2s, 3s, 5s) | Motion › Blink time | `blink` |
| Motion › Speed (250, 500, 1000 ms) | Motion › Blink speed | `speed` |
| Motion › Style (reverse, colour pulse, underline, dim) | Motion › Blink style | `style` |
| Refresh row (1s, 2s, 5s, 10s) | Refresh › Refresh interval | `refresh` |
| Layout mode (`/quarterdeck cap` and `collapse`) | Layout › Idle and done workers, and the switch on the crew card | `mode` |
| Sample (four lines, the blinking name) | Sample section | none |
| Legend… button and the legend pane (13 rows) | Legend section | none |
| Help text of each row (the hover card) | A line of help under each control, always visible | none |

## Not carried over

- **Key navigation** (the focus ring, `↑↓ Tab move`, `Enter save`, `Esc close`, the `▸` marker on the focused row). A browser has Tab, the arrow keys on the native controls and Escape on the drawer, so the hint and the marker have no role.
- **Highlight before save.** The pane highlights a choice and previews it in the sample before Enter saves it. The drawer saves at once, so the sample shows the saved choice.
- **The hover card.** It needs a pointer. A touch screen has none, so the help line is always visible.
- **Moving flights in the sample.** The pane sample draws a flight on its lane. The drawer sample shows the instruction arrow and the blink only. The Legend explains the flight marks.
- **The Legend button and its Back button.** The legend is a section of the drawer, so no second pane is needed.
- **Slash commands** (`/quarterdeck-settings <preset>`, `/quarterdeck cap`, `/quarterdeck collapse`). The controls replace them.
- **`cap` as two workers per deck.** The Quarterdeck pane shows two workers per deck in cap mode. Bridge keeps its current meaning, every worker, and this change does not alter it.

## Risks

- Two controls write `mode`. A request that fails shows the error in the drawer, and the stream restores the stored value.
- The demo scenario ends with a fixed crew, so the collapsed mate shows the counts of that crew.
