# quarterdeck-settings Specification

## Purpose
Let the captain choose colour presets and blink options in a settings pane, kept per user.
## Requirements
### Requirement: Colour presets
The mod SHALL offer 4 colour presets: `default`, `high-contrast`, `colour-blind` (shown as "colour-blind safe") and `monochrome`. A preset SHALL colour the 4 state marks, the instruction and report marks and flights, the lane and the identity palette of the second mates. A preset SHALL draw instructions and reports in different colours, apart also for a person with deuteranopia. A preset SHALL NOT change a mark's glyph or its one-column width. The `colour-blind` preset SHALL give the 4 states and the 2 directions 6 distinct colours. The `monochrome` preset SHALL use shades of gray only. WHILE no choice is stored, or the stored value names no preset, the mod SHALL use `default`.

#### Scenario: Default preset
- **WHEN** no preset was ever chosen
- **THEN** the pane draws working in green, idle in gray, waiting in yellow, stopped in red, instructions in blue and reports in green

### Requirement: Settings pane
WHILE `FM_QUARTERDECK` equals `1`, the mod SHALL register the command `/quarterdeck-settings`, and SHALL NOT register it otherwise. WHEN the captain runs `/quarterdeck-settings` with no argument and the pane is closed, the mod SHALL open a small focused pane titled `⎈ QUARTERDECK SETTINGS`. The pane SHALL start, under the hint, with the Preset row (the 4 presets `default`, `contrast`, `colour-blind` and `mono`), the Time row and the Box row, and SHALL go on with the labelled section `Motion`, which has the Blink, Speed, Style and Refresh rows. The pane SHALL NOT draw a `Colours` rule. Every row of choices SHALL be one row at 50 columns and wider, with the saved choice marked `✓`. Below the sections the pane SHALL draw the sample, and then the legend. The sample SHALL be 4 lines under a rule that names the highlighted preset, blink time, speed and style: the firstmate, one second mate, one of its workers and one log line (an invented instruction with its role tags, and a time that follows the highlighted Time choice), drawn by the same classes as the live pane in the highlighted preset, with the lanes beside the first three lines, a flight dot of each direction on the lanes, and the name of the second mate blinking as the Blink row says. Under the sample the pane SHALL have one button, `Legend…`, and no legend of its own. The pane SHALL be 16 rows at 49 columns and wider (title, hint, the Preset, Time and Box rows, the Motion rule and 4 rows, the sample rule and 4 lines, the button), so that the arrows walk the ring in the measured window of 16 rows. From 40 to 48 columns the Preset and Style rows wrap and the pane is 18 rows, and below 40 columns each label takes its own line and the rows wrap so the pane is taller than the window there and the arrows scroll it (the hint says so). A later setting SHALL be added as a row in a section, or as a new section, with no change to the title. The pane SHALL be walked with the focus ring: the engine moves the ring to the next or previous choice, in the order of the pane (the Preset, Time and Box rows, the Blink, Speed, Style and Refresh rows, then the `Legend…` button), for Up, Down, Tab and Shift+Tab alike, because the mods API gives a pane no key name. The ring SHALL wrap at both ends (Down on the last choice goes to the first, Up on the first goes to the last). The pane SHALL NOT claim Left or Right: the host ignores Right in the pane and takes Left for its own list of sessions. The hint under the title SHALL read `↑↓ Tab move · Enter save · Esc close` WHILE the whole pane is in view, and `Tab move · ↑↓ scroll · Enter save · Esc close` WHILE the pane is taller than the rows the host shows (the host then scrolls the pane with the arrows and walks the ring with Tab only). The hint SHALL take two lines when the pane is too narrow for one and SHALL NOT promise Left, Right or a section jump. WHEN the ring moves onto a choice, the sample SHALL show that choice at once (the colours, the blink time, the speed or the style). WHEN the ring leaves a row without Enter, that row SHALL go back to its saved value, and the sample with it. A marker `▸` SHALL stand before the label of the row of choices that holds the ring, the Preset row included. WHEN the captain presses Enter on a preset or a setting value, the mod SHALL store it, apply it and close the pane. WHEN the pane is open and the captain runs the command with no argument, or presses Escape, the pane SHALL close and change nothing.

#### Scenario: Pick a preset
- **WHEN** the captain runs `/quarterdeck-settings`, moves to `monochrome` and presses Enter
- **THEN** the store holds `monochrome`, the pane is closed and the quarterdeck draws in `monochrome` from then on

#### Scenario: Sample follows the highlight
- **WHEN** the highlight moves from `default` to `high-contrast`
- **THEN** the sample line reads `sample: high-contrast` and every mark and the lane of the sample use that preset's colours

#### Scenario: A row left without Enter
- **WHEN** the ring moves onto `1s` of the Blink row (saved `3s`) and then onto a choice of the Speed row, without Enter
- **THEN** the Blink row is back to `3s` in the sample line and the store is unchanged

#### Scenario: Escape after a walk
- **WHEN** the ring has walked over several choices and the captain presses Escape
- **THEN** the pane closes, the store is unchanged and the sample timer stops

#### Scenario: Title and sections
- **WHEN** the pane opens
- **THEN** the first line is `⎈ QUARTERDECK SETTINGS`, followed by the hint, the Preset, Time and Box rows, the section `Motion` with the Blink, Speed, Style and Refresh rows, the sample and the `Legend…` button

### Requirement: Blink setting
The Motion section SHALL have a Blink row with the choices `off`, `1s`, `2s`, `3s` and `5s`, with the saved choice marked `✓`. The mod SHALL keep the choice in `$.store` under `blink`, and the default SHALL be `2s`. WHILE the stored value names no choice, the mod SHALL use `2s`. WHEN the captain presses Enter on a choice, the mod SHALL store it, apply it to the live blink at once and close the pane. WHEN the pane opens, and WHEN the highlight moves onto a choice, the sample SHALL blink its receiver `alpha-mate` for that choice, at the highlighted speed and in the highlighted style. The sample line SHALL name the highlighted choices (`sample: <preset> · blink <choice> <speed>ms <style>`). The sample blink SHALL stop when the pane closes.

#### Scenario: Pick 5s
- **WHEN** the captain moves the highlight to `5s` and presses Enter
- **THEN** the store holds `5s` under `blink`, the pane is closed and the next arrival blinks for 5 s

#### Scenario: Live sample
- **WHEN** the pane opens with the saved blink `1s`
- **THEN** with the speed 250 and the style reverse, the sample name is in reverse video for 250 ms, normal for 250 ms, in reverse video for 250 ms, and normal from 500 ms on

### Requirement: Blink speed setting
The Motion section SHALL have a Speed row, after the Blink row, with the choices `250`, `500` and `1000` (milliseconds per step, drawn `250 ms`, `500 ms` and `1000 ms`), with the saved choice marked `✓`. The mod SHALL keep the choice in `$.store` under `blinkSpeed`, and the default SHALL be `500`. IF the stored value names no choice, or the store has no such key (a store saved by an earlier round), THEN the mod SHALL use `500`. WHEN the captain presses Enter on a choice, the mod SHALL store it, apply it to the live blink at once and close the pane. The speed SHALL set the length of one step (on, then off) and SHALL NOT change the blink time.

#### Scenario: Pick 1000 ms
- **WHEN** the captain presses Enter on `1000 ms`
- **THEN** the store holds `1000` under `blinkSpeed` and the next blink keeps each look for 1000 ms and ends normal at the blink time

### Requirement: Blink style setting
The Motion section SHALL have a Style row, after the Speed row, with the choices `reverse`, `colour pulse`, `underline` and `dim`, with the saved choice marked `✓`. The mod SHALL keep the choice in `$.store` under `blinkStyle` (`reverse`, `pulse`, `bold` or `dim`), and the default SHALL be `pulse`. IF the stored value names no choice, or the store has no such key, THEN the mod SHALL use `pulse`. WHEN the captain presses Enter on a choice, the mod SHALL store it, apply it to the live blink at once and close the pane. The style SHALL change the name only, in the same colour unless it says otherwise: `reverse` switches the name between reverse video and normal. `colour pulse` switches the name between its normal colour and the colour of the arrow of the arriving message (the instruction colour of the preset for an instruction, the report colour for a report), with no reverse video. `underline` switches the name between bold with underline and normal. `dim` switches the name between dim and normal brightness. WHERE the preset is `monochrome`, `colour pulse` SHALL draw as `underline`, because the arrow colours of that preset are shades of gray. In every style and every preset the blink SHALL end on the normal state.

#### Scenario: Colour pulse of a report
- **WHEN** a report reaches the line of its second mate, with the style `colour pulse`
- **THEN** the name of the second mate takes the report colour for one step, its own colour for the next step, and has no reverse video

#### Scenario: Colour pulse in monochrome
- **WHEN** the preset is `monochrome` and the style is `colour pulse`
- **THEN** the name switches between underlined (the name is bold at rest, so the underline is the visible change) and normal

#### Scenario: Round 3 settings
- **WHEN** the store holds `colours`, `blink` and `refresh` but no `blinkSpeed` and no `blinkStyle`
- **THEN** the mod keeps the saved values and uses 500 ms and `colour pulse`

### Requirement: Legend of the symbols in its own pane
WHEN the captain presses Enter on the `Legend…` button of the settings pane, the mod SHALL open the legend in a pane of its own and SHALL close the settings pane, and SHALL start the close and the open together so that the new pane holds the keyboard. The legend pane SHALL be drawn in the saved preset, with a title, a hint, the legend rows and a `← Back` button that holds the ring. WHEN the captain presses Esc on the legend pane, or Enter on `← Back`, the legend pane SHALL close and the settings pane SHALL open again with the ring on `Legend…`, and nothing SHALL be saved. IF the host does not place the settings pane that comes back (Esc below 110 columns: the host places an open that answers a press at any width, and one that answers Esc only from 110), THEN the mod SHALL close it again, so that no hidden pane is left, and `← Back` is the way back below that width. WHEN the captain runs `/quarterdeck-settings` while the legend pane is open, the legend pane SHALL close and the settings pane SHALL NOT open. The legend SHALL have one row per symbol, the mark first and then its meaning, in this order: `⎈` firstmate, `●` working, `○` idle, `◆` waiting for your answer, `✖` stopped, `✓` finished (done, gone) in the idle colour, `▼` instruction (messages), `▲` report (messages), the flight dot with its trail `●•∙·` in the instruction colour (an instruction moving down), the same in the report colour (a report moving up), the junction `┬─` of a second mate in the identity colour, the lane in the lane colour, and a second mate name in the identity colour of its deck. WHERE the preset has no identity palette, the name SHALL be drawn plain and say so. No legend row SHALL be wider than the pane. The legend SHALL use invented text only.

#### Scenario: Legend follows the saved preset
- **WHEN** the saved preset is `monochrome` and the captain presses Enter on `Legend…`
- **THEN** every mark of the legend is drawn in a shade of gray, and the identity row reads `alpha-mate  no colour of its own here`

#### Scenario: Back from the legend
- **WHEN** the legend is open and the captain presses Esc, or Enter on `← Back`
- **THEN** the legend closes, the settings pane is open again with the ring on `Legend…`, and the store is unchanged

#### Scenario: Legend rows
- **WHEN** the legend pane opens in the `default` preset
- **THEN** the legend pane shows 13 rows, from `⎈  firstmate` to `alpha-mate  name colour = its deck`

### Requirement: Set a preset by name
WHEN the captain runs `/quarterdeck-settings <name>` with the name of a preset (any letter case, and the aliases `colour-blind-safe`, `color-blind` and `mono`), the mod SHALL store it, redraw in it at once and answer `quarterdeck: colours set to <label>`. IF the name names no preset, THEN the mod SHALL answer with the usage line and SHALL change nothing, and SHALL NOT open the pane.

#### Scenario: Wrong name
- **WHEN** the captain runs `/quarterdeck-settings neon`
- **THEN** the answer is `usage: /quarterdeck-settings [default|high-contrast|colour-blind|monochrome]` and the stored choice is the same as before

### Requirement: The choice is kept per user
The mod SHALL keep the chosen preset in `$.store` under `colours`. A new session SHALL read it and draw in it. A flight in the air SHALL take the new colour when the preset changes. The demo and the live pane SHALL both draw in the stored preset. The store entries `colours`, `blink`, `blinkSpeed`, `blinkStyle`, `refresh`, `timeFormat` and `boxRows` (and `mode`) SHALL be the only things the mod writes, and the mod SHALL still write no record, send no message and change no tmux window.

#### Scenario: Restart
- **WHEN** the captain chose `high-contrast` and starts a new session
- **THEN** the quarterdeck and the demo draw in `high-contrast`

### Requirement: Time setting
The Time row SHALL have the choices `relative`, `clock` and `dynamic`, with the saved choice marked `✓`. The mod SHALL keep the choice in `$.store` under `timeFormat`, and the default SHALL be `dynamic`. IF the stored value names no choice, or the store has no such key (a store of an earlier round), THEN the mod SHALL use `dynamic`. WHEN the captain presses Enter on a choice, the mod SHALL store it, apply it to the log at once and close the pane. WHEN the ring moves onto a choice, the sample log line SHALL show that choice at once. The time text of a message of age `a` (now less the message time, 0 when the message is in the future) SHALL be, for `relative`: `now` for `a` under 10 s, then `Ns` under 60 s, then `Nm` under 60 minutes, then `NhMm` under 24 hours (`Nh` on the hour), then `Nd`. For `clock` it SHALL be `HH:MM` in local time, and `D Mon HH:MM` (for example `17 Oct 10:42`) when the message is of another local calendar day than now. For `dynamic` it SHALL be the relative text while `a` is under 3 hours and the clock text from 3 hours. A missing or out-of-range time SHALL read `--:--`, and the `Nd` of `relative` SHALL stop at `99d`. The mod SHALL compute the text from the time of the latest refresh of the records (the poll), so the text advances at each refresh and SHALL stay frozen while a read fails.

#### Scenario: Relative boundaries
- **WHEN** the choice is `relative` and the age is 9 s, 10 s, 59 s, 60 s, 59 minutes, 2 h 40 min and 2 days
- **THEN** the texts are `now`, `10s`, `59s`, `1m`, `59m`, `2h40m` and `2d`

#### Scenario: Dynamic switch
- **WHEN** the choice is `dynamic` and the age is 3 hours less 1 second, then 3 hours
- **THEN** the text is `2h59m`, then the clock form

#### Scenario: Another day
- **WHEN** the choice is `clock` and the message is from 17 Oct 10:42 and now is 19 Oct
- **THEN** the text is `17 Oct 10:42`

#### Scenario: Midnight
- **WHEN** the choice is `clock`, the message is at 23:59 and now is 00:01 of the next day
- **THEN** the text carries the date of the message

#### Scenario: Future time and missing time
- **WHEN** the message time is after now, or there is none
- **THEN** `relative` reads `now` for the future time, and every choice reads `--:--` for a missing time

#### Scenario: Time out of range or very old
- **WHEN** the message time is a number that no date can hold, or is more than 99 days old
- **THEN** every choice reads `--:--` for the number that no date can hold, and `relative` reads `99d` for the old time

#### Scenario: Round 5 store
- **WHEN** the store holds no `timeFormat`
- **THEN** the mod keeps its saved values and uses `dynamic`

### Requirement: Box setting
The Box row SHALL have the choices `3`, `4`, `5`, `6`, `8`, `10`, `12` and `15` (the message rows of the messages box, the rule is extra), with the saved choice marked `✓`. The mod SHALL keep the choice in `$.store` under `boxRows`, and the default SHALL be `5`. IF the stored value is no whole number from 3 to 15, or the store has no such key, THEN the mod SHALL use `5`. A stored whole number from 3 to 15 that the row does not offer (7, 9, 11, 13 and 14) SHALL be used, and no choice SHALL be marked. WHEN the captain presses Enter on a choice, the mod SHALL store it, redraw the live pane at once and close the pane.

#### Scenario: Pick 8
- **WHEN** the captain presses Enter on `8`
- **THEN** the store holds `8` under `boxRows`, the pane is closed and the live pane draws a box of 8 rows

#### Scenario: Invalid value
- **WHEN** the store holds `2` or `20` under `boxRows`
- **THEN** the mod uses 5

### Requirement: Esc on the settings and legend panes
The settings pane and the legend pane SHALL open with the focus and SHALL close on Esc, because they hold the keyboard and the Esc is meant for them. WHEN the captain presses Esc in the settings pane, the mod SHALL close it and change nothing. WHEN the captain presses Esc in the legend pane, the mod SHALL close the legend and open the settings pane again, as the legend requirement says. The live pane and the demo pane SHALL NOT close on Esc.

#### Scenario: Esc in the settings pane
- **WHEN** the settings pane is open and the captain presses Esc
- **THEN** the settings pane closes and the store is unchanged

#### Scenario: Esc in the legend pane
- **WHEN** the legend pane is open and the captain presses Esc
- **THEN** the legend closes and the settings pane is open again with the ring on `Legend…`

### Requirement: Setting tooltips
WHILE the pointer is on a row of choices of the settings pane (Preset, Time, Box, Blink, Speed, Style or Refresh), the pane SHALL show a card with one short meaning of that row. The card SHALL be an absolute `Box` in the hover group of the row, drawn as a last child of the pane with `cardRows`, below the row, so that it takes no row and the pane stays 16 rows at 49 columns and wider. The card SHALL stay inside the pane and SHALL leave when the pointer leaves. The meanings SHALL be:
- Preset: `Colours of the marks, flights and lanes. mono uses grays only.`
- Time: `Time of a message line: relative (5m), clock (10:42) or dynamic (relative for 3 hours, then clock).`
- Box: `Message rows of the box at the bottom of the pane: 3 to 15, default 5. The rule is extra.`
- Blink: `How long the name of the receiver blinks when a message arrives. off turns the blink off.`
- Speed: `Length of one blink step (on, then off) in milliseconds. It does not change the blink time.`
- Style: `How the name looks while the blink is on: reverse, colour pulse, underline or dim.`
- Refresh: `How often the live pane reads the firstmate records.`

The `Legend…` button SHALL have no card. The mod SHALL draw no card on focus: a card that stays open while the ring walks the choices would cover the sample that the ring previews. A host that reports no pointer motion shows no card.

#### Scenario: Card of the Box row
- **WHEN** the pointer is on the Box row
- **THEN** a card reads `Message rows of the box at the bottom of the pane: 3 to 15, default 5. The rule is extra.`, wrapped at blanks, under the row

#### Scenario: A card for each row
- **WHEN** the pane is drawn at 50 columns
- **THEN** it has 7 cards, one in the hover group of each row of choices, each with the meaning of its row, and none for `Legend…`

#### Scenario: The cards take no row
- **WHEN** the pane is drawn at 50 columns, and at 40 and 24 columns
- **THEN** the rows of the pane are the same as without the cards (16 at 50 columns), and each card stays inside the rows of the pane

#### Scenario: Narrow pane
- **WHEN** the pane is narrower than 40 columns and each label has its own line
- **THEN** each row of choices is still the hover group of its card, and the card wraps to the width of the pane

