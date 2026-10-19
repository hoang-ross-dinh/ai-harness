// quarterdeck dock: pure, how the rows of the pane are shared between the map and the messages box. No `$`, no I/O.
// The box is docked to the bottom edge: `want` message rows and the rule over them. The map above it has the header, the firstmate
// line and the decks. When the pane is too short for both, the map is cut first (the plan does it) and, when even the header, the
// firstmate line, a `+N more` line and the box do not fit, the box shrinks toward BOX_MIN message rows and the rule.
import { BOX_MIN } from '../model/box.js'

export const BOX_RULE = 1 // the rule of the box, on top of its N message rows: N = 5 is the rule and 5 message rows
export const MAP_MIN = 3 // the header, the firstmate line and the `+N more` line

// The rows of a docked pane from the host's `scroll.bodyRows`: a finite number of 1 or more, floored. Anything else is no dock.
export const dockRows = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.floor(v) : undefined)

export interface Dock {
  box: number // the rows of the box: the rule and its message rows
  budget: number // the rows of the map: the header, the firstmate line and the decks
  blanks: number // the blank rows between the map and the box
  cut: boolean // the map does not fit its budget: it loses its lowest lines
}

// `rows` is the rows the host gives the pane (absent: no dock, the pane takes the rows it needs). `want` is the message rows the
// box should have (the Box setting) and `map` the rows of the whole map.
export function dockLayout(rows: number | undefined, want: number, map: number): Dock {
  const height = want + BOX_RULE
  if (rows === undefined) return { box: height, budget: map, blanks: 0, cut: false }
  const box = Math.max(BOX_MIN + BOX_RULE, Math.min(height, rows - MAP_MIN))
  const budget = rows - box
  return { box, budget, blanks: Math.max(0, budget - map), cut: map > budget }
}
