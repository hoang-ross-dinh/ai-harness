> Superseded: this change was not applied here, because its work (PR 17) merged elsewhere.

## Why

A message flight on the crew map moves one text row for each frame, at about 12 frames a second. A hop of a few rows ends in a fraction of a second, and the dot jumps from row to row. The static design mock of the map flies the message as one smooth move, and the captain asked for the same on the page.

## What Changes

- Draw each flight on a layer above the crew map and move it in pixels with the Web Animations API, instead of one text row for each frame.
- The path runs from the mark of the sender sideways to the lane, along the lane, then sideways to the mark of the receiver. The duration is the path length divided by 0.28 pixels per millisecond, between 450 and 1200 ms, with ease-in-out.
- A flight has four glyphs that start 70 ms apart, with the opacities 1, 0.75, 0.5 and 0.3.
- Remove the lane glyphs from the rows. A flight no longer belongs to a row.
- A flight that the layout makes wrong (the rows change, the window resizes) ends at once and leaves nothing on the page.
- A message that draws no flight (its hop is not a row, or the person asked for reduced motion) still blinks its receiver. Under reduced motion the blink stays on and does not flash.
- The frame timer becomes a blink timer that runs only while a blink is left.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `bridge-appearance`: the requirements Flight of a message, Blink of the receiver and Reduced motion change.

## Impact

- Changed: the web part and its tests (the motion model, the crew tree rows, the crew screen).
- Added: a layer component and the code that plays a flight on it.
- No change to the server, the API, the settings keys, the stored values or the settings database.
- The old Quarterdeck pane is not part of this change.
