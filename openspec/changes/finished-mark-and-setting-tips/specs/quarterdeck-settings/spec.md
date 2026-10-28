## ADDED Requirements

### Requirement: Setting tooltips
WHILE the pointer is on a row of choices of the settings pane (Preset, Time, Box, Blink, Speed, Style or Refresh), the pane SHALL show a card with one short meaning of that row. The card SHALL be an absolute `Box` in the hover group of the row, drawn as a last child of the pane with `cardRows`, below the row, so that it takes no row and the pane stays 16 rows at 49 columns and wider. The card SHALL stay inside the pane and SHALL leave when the pointer leaves. The meanings SHALL be:
- Preset: `Colours of the marks, flights and lanes. mono uses grays only.`
- Time: `Time of a message line: relative (5m), clock (10:42) or dynamic (relative for 3 hours, then clock).`
- Box: `Message rows of the box docked at the bottom of the pane, 3 to 15, default 5. The rule above the rows is extra: 5 is five message rows and the rule.`
- Blink: `How long the name of the receiver blinks when a message arrives. off turns the blink off.`
- Speed: `Length of one blink step (on, then off) in milliseconds. It does not change the blink time.`
- Style: `How the name looks while the blink is on: reverse, colour pulse, underline or dim.`
- Refresh: `How often the live pane reads the firstmate records.`

The `Legend…` button SHALL have no card. The mod SHALL draw no card on focus: a card that stays open while the ring walks the choices would cover the sample that the ring previews. A host that reports no pointer motion shows no card.

#### Scenario: Card of the Box row
- **WHEN** the pointer is on the Box row
- **THEN** a card reads `Message rows of the box docked at the bottom of the pane, 3 to 15, default 5. The rule above the rows is extra: 5 is five message rows and the rule.`, wrapped at blanks, under the row

#### Scenario: A card for each row
- **WHEN** the pane is drawn at 50 columns
- **THEN** it has 7 cards, one in the hover group of each row of choices, each with the meaning of its row, and none for `Legend…`

#### Scenario: The cards take no row
- **WHEN** the pane is drawn at 50 columns, and at 40 and 24 columns
- **THEN** the rows of the pane are the same as without the cards (16 at 50 columns), and each card stays inside the rows of the pane

#### Scenario: Narrow pane
- **WHEN** the pane is narrower than 40 columns and each label has its own line
- **THEN** each row of choices is still the hover group of its card, and the card wraps to the width of the pane

## MODIFIED Requirements

### Requirement: Legend of the symbols in its own pane
WHEN the captain presses Enter on the `Legend…` button of the settings pane, the mod SHALL open the legend in a pane of its own and SHALL close the settings pane, and SHALL start the close and the open together so that the new pane holds the keyboard. The legend pane SHALL be drawn in the saved preset, with a title, a hint, the legend rows and a `← Back` button that holds the ring. WHEN the captain presses Esc on the legend pane, or Enter on `← Back`, the legend pane SHALL close and the settings pane SHALL open again with the ring on `Legend…`, and nothing SHALL be saved. IF the host does not place the settings pane that comes back (Esc below 110 columns: the host places an open that answers a press at any width, and one that answers Esc only from 110), THEN the mod SHALL close it again, so that no hidden pane is left, and `← Back` is the way back below that width. WHEN the captain runs `/quarterdeck-settings` while the legend pane is open, the legend pane SHALL close and the settings pane SHALL NOT open. The legend SHALL have one row per symbol, the mark first and then its meaning, in this order: `⎈` firstmate, `●` working, `○` idle, `◆` waiting for your answer, `✖` stopped, `✓` finished (done, window closed) in the idle colour, `▼` instruction (messages), `▲` report (messages), the flight dot with its trail `●•∙·` in the instruction colour (an instruction moving down), the same in the report colour (a report moving up), the junction `┬─` of a second mate in the identity colour, the lane in the lane colour, and a second mate name in the identity colour of its deck. WHERE the preset has no identity palette, the name SHALL be drawn plain and say so. No legend row SHALL be wider than the pane. The legend SHALL use invented text only.

#### Scenario: Legend follows the saved preset
- **WHEN** the saved preset is `monochrome` and the captain presses Enter on `Legend…`
- **THEN** every mark of the legend is drawn in a shade of gray, and the identity row reads `alpha-mate  no colour of its own here`

#### Scenario: Back from the legend
- **WHEN** the legend is open and the captain presses Esc, or Enter on `← Back`
- **THEN** the legend closes, the settings pane is open again with the ring on `Legend…`, and the store is unchanged

#### Scenario: Legend rows
- **WHEN** the legend pane opens in the `default` preset
- **THEN** the legend pane shows 13 rows, from `⎈  firstmate` to `alpha-mate  name colour = its deck`
