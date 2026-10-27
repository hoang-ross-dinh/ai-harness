## Context

The row between the firstmate line and the first second mate line was the fan-out row: a `Text` of one blank in the text column, and row 0 of the lanes Raster, where the lanes run side by side. Three places knew the one row: the plan (`fan = gutter ? 1 : 0`), the lane graph (`row = 1`, the mate rows start under row 0) and the drawing (the `fan` Text and the row counter of the cards).

## Decisions

1. **The lanes continue through the added rows.** Rows 0 to 2 of the Raster draw `│` in every lane, and the first mate row is row 3. The lane of each mate already starts at row 0, so the tree stays connected with no new glyph: a row of the gap is the same row as the old fan-out row, three times. The other option, a blank gutter beside the blank text rows, breaks the lanes from the firstmate and is rejected.
2. **One named constant.** `MATE_GAP = 3` lives in `view/lanes.ts` (the plan imports the lane graph, so the graph cannot import the plan). The plan takes an option `gap` (default `MATE_GAP`), the lane graph takes the same number and the result carries it as `Plan.gap`. The drawing reads `plan.gap` for the blank `Text` rows and for the row counter of the cards. No literal 1 or 3 stands in the drawing code.
3. **The box height does not change.** The box is a fixed N + 1 rows at the bottom edge. The map is 2 rows taller, so the blank rows between the map and the box are 2 fewer. The dock arithmetic counts the map as the header, the firstmate line, the gap and the unit rows. WHEN no row count is given (an inline pane), nothing is cut and the pane is 2 rows taller.
4. **The gap gives way before the cut (3, 2, 1, 0).** The plan takes the rows that the budget leaves over the header, the firstmate line and the units, and keeps the gap at that many rows, up to `MATE_GAP`. Each row that the pane lacks takes one row of the gap. WHEN the units do not fit even with no gap, the gap is 0 and the cut drops whole units as before. A cut map has no gap: the old cut kept one fan-out row, and that row now goes to a unit first. The `bare` fallback (the header, the firstmate line and the `+N more` line, with no lanes) keeps its threshold of one fan-out row.
5. **No second mate, no gap.** The gap exists only with the lane gutter. A crew with no second mate has no gutter. A crew too long for the lanes (more than 34 mates at 50 columns) has no gutter and so no gap, as before: this is not a new layout change.
6. **The settings sample stays at one row.** `sampleLines` draws the firstmate line on row 0 of a 3-row Raster, so its plan passes `gap: 1`. The sample is not the pane, and the captain did not ask for it.
7. **Flights.** A flight from the firstmate starts at row 0 and walks the lane down, so it walks 2 more cells. The dot still moves one cell per frame, and a relay still joins on the stub of the junction. The live-pane journal moves by the longer flights (448 to 458 calls, 1261 to 1277 calls), and no new kind of host call appears.

## Risks

- The lane graph and the drawn rows must agree row by row. The tests assert that the Raster rows equal the drawn rows, and that the first rows are `│` in every lane.
- A docked pane shows 2 blank rows less above the box, and a short pane cuts a unit one row earlier than the gap of 3 would allow. The gap giving way keeps the cut where it was before this change, because the old fan-out row was 1 row of the same budget.
