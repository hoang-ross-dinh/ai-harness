// quarterdeck animation: pure functions for message flights. No `$`, no timers, no I/O.
// A flight is a dot with a fading trail that moves one cell per frame along one hop of the chain of command.
import { DIR, LINE_COLOR } from './layout.js'

export const FRAME_MS = 83 // about 12 frames per second
export const TRAIL = 3

const COLORS = { cyan: 0x00d7ff, green: 0x00d75f }
const DOT = ['●', '•', '∙', '·'] // head, then the trail from near to far

// The cells of one hop on the lanes Raster, in flight order. A down flight runs from firstmate along the mate's lane,
// round its corner and along its `─` to the `╮`, or from the `╮` down to a worker line and into its `├─`.
// An up flight is the same path reversed.
// `id` names the hop, whichever way it flies. Returns null when the hop is not drawn (a collapsed deck, a worker hidden by the cap, an unknown id).
export function flightPath(p, msg) {
  if (!p.lanes.length) return null // no lanes drawn: an empty crew or one past the width cap
  const down = msg.dir === 'down'
  const n = p.decks.length
  if (msg.from === 'firstmate' || msg.to === 'firstmate') {
    const i = p.decks.findIndex((d) => d.deck.mate.id === (msg.from === 'firstmate' ? msg.to : msg.from))
    if (i < 0) return null
    const c = n - 1 - i
    const cells = []
    for (let row = 0; row <= p.decks[i].mateRow; row++) cells.push([row, c])
    for (let col = c + 1; col <= n + 1; col++) cells.push([p.decks[i].mateRow, col])
    return { key: 'lanes', id: 'firstmate>' + p.decks[i].deck.mate.id, rows: p.lanes.length, cells: down ? cells : cells.reverse() }
  }
  const i = p.decks.findIndex((d) => !d.collapsed && d.deck.mate.id === (down ? msg.from : msg.to))
  if (i < 0) return null
  const j = p.decks[i].workers.findIndex((w) => w.id === (down ? msg.to : msg.from))
  if (j < 0) return null
  const cells = []
  for (let row = p.decks[i].mateRow; row <= p.decks[i].mateRow + 1 + j; row++) cells.push([row, n + 1])
  cells.push([p.decks[i].mateRow + 1 + j, n + 2])
  return { key: 'lanes', id: p.decks[i].deck.mate.id + '>' + p.decks[i].workers[j].id, rows: p.lanes.length, cells: down ? cells : cells.reverse() }
}

const mix = (a, b, t) => {
  const ch = (c, s) => (c >> s) & 255
  const m = (s) => Math.round(ch(a, s) * t + ch(b, s) * (1 - t))
  return (m(16) << 16) | (m(8) << 8) | m(0)
}

// A flight: { key, cells, color, pos }. The dot is on cells[pos]. It has arrived when pos reaches the last cell,
// and it is gone once its trail has left the path.
export const makeFlight = (path, msg) => ({
  key: path.key, rows: path.rows, cells: path.cells, msg, dir: msg.dir, color: COLORS[DIR[msg.dir]?.color] ?? COLORS.green, pos: 0,
})

// A flight follows its hop when the layout changes: the same message on the new cells, the dot kept at the same
// step (or at the end of the new path). Returns null when the hop is not drawn any more.
export function remap(f, p) {
  const path = flightPath(p, f.msg)
  return path && { ...f, key: path.key, rows: path.rows, cells: path.cells, pos: Math.min(f.pos, path.cells.length - 1 + TRAIL) }
}
export const hasArrived = (f) => f.pos >= f.cells.length - 1
export const isGone = (f) => f.pos > f.cells.length - 1 + TRAIL

// Rows of one Raster with the flights painted over the base rows: the lane stays thin gray, only the dot and its
// fading trail have colour. Returns packed cells data: an array of [codePoint, colour, background] triplets, row-major.
export function paintTriplets(rows, key, flights) {
  const grid = rows.map((r) => [...r].map((ch) => [ch.codePointAt(0), LINE_COLOR]))
  for (const f of flights) {
    if (f.key !== key) continue
    for (let t = 0; t <= TRAIL; t++) {
      const at = f.cells[f.pos - t]
      const cell = at && grid[at[0]]?.[at[1]]
      if (!cell) continue
      cell[0] = DOT[t].codePointAt(0)
      cell[1] = mix(f.color, LINE_COLOR, 1 - t / (TRAIL + 1))
    }
  }
  return grid.flat().flatMap(([cp, fg]) => [cp, fg, 0x01000000])
}

export const toBase64 = (words) => new Uint8Array(Uint32Array.from(words).buffer).toBase64()
