// quarterdeck dock: pure, how the rows of the pane are shared between the map and the messages box. No `$`, no I/O.
// The box is docked to the bottom edge at a fixed height `want` (the rule counted). The map above it has the header, the firstmate
// line and the decks. When the pane is too short for both, the map is cut first (the plan does it) and, when even the header, the
// firstmate line, a `+N more` line and the box do not fit, the box shrinks toward BOX_MIN rows.
import { BOX_MIN } from '../model/box.js'

export const BOX_RULE = 1 // the rule of the box: N counts it, so N = 5 is the rule and 4 message rows
export const MAP_MIN = 3 // the header, the firstmate line and the `+N more` line

export interface Dock {
  box: number // the rows of the box, the rule counted
  budget: number // the rows of the map: the header, the firstmate line and the decks
  blanks: number // the blank rows between the map and the box
  cut: boolean // the map does not fit its budget: it loses its lowest lines
}

// `rows` is the rows the host gives the pane (absent: no dock, the pane takes the rows it needs). `map` is the rows of the whole map.
export function dockLayout(rows: number | undefined, want: number, map: number): Dock {
  if (rows === undefined) return { box: want, budget: map, blanks: 0, cut: false }
  const box = Math.max(BOX_MIN, Math.min(want, rows - MAP_MIN))
  const budget = rows - box
  return { box, budget, blanks: Math.max(0, budget - map), cut: map > budget }
}
