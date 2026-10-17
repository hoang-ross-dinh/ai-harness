// quarterdeck animation: pure functions for message flights. No `$`, no timers, no I/O.
// A flight is a dot with a fading trail that moves one cell per frame along one hop of the chain of command.
import { DIR, LINE_COLOR } from './layout.js'

export const FRAME_MS = 83 // about 12 frames per second
export const TRAIL = 3
export const BOLD_MS = 3000

const HEAVY = { '│': '┃', '─': '━', '┌': '┏', '├': '┣', '└': '┗', '┬': '┳' }
const COLORS = { cyan: 0x00d7ff, green: 0x00d75f }
const DOT = ['●', '•', '∙', '·'] // head, then the trail from near to far

// The cells of one hop on one Raster, in flight order. A down flight runs from firstmate to the deck's mate
// or from the mate to a worker; an up flight is the same path reversed.
// Returns null when the hop is not drawn (a collapsed deck, a worker hidden by the cap, an unknown id).
export function flightPath(p, msg) {
  const down = msg.dir === 'down'
  if (msg.from === 'firstmate' || msg.to === 'firstmate') {
    const i = p.decks.findIndex((d) => d.deck.mate.id === (msg.from === 'firstmate' ? msg.to : msg.from))
    if (i < 0) return null
    const r = p.decks[i].mateRow
    const cells = []
    for (let row = 0; row <= r; row++) cells.push([row, 0])
    cells.push([r, 1], [r, 2])
    return { key: 'spine', rows: p.spine.length, cells: down ? cells : cells.reverse() }
  }
  const i = p.decks.findIndex((d) => !d.collapsed && d.deck.mate.id === (down ? msg.from : msg.to))
  if (i < 0) return null
  const workerId = down ? msg.to : msg.from
  const j = p.decks[i].workers.findIndex((w) => w.id === workerId)
  if (j < 0) return null
  const cells = []
  for (let row = 0; row <= j + 1; row++) cells.push([row, 0])
  cells.push([j + 1, 1])
  return { key: 'branch-' + i, mate: p.decks[i].deck.mate.id, rows: p.decks[i].branch.length, cells: down ? cells : cells.reverse() }
}

const mix = (a, b, t) => {
  const ch = (c, s) => (c >> s) & 255
  const m = (s) => Math.round(ch(a, s) * t + ch(b, s) * (1 - t))
  return (m(16) << 16) | (m(8) << 8) | m(0)
}

// A flight: { key, cells, color, pos }. The dot is on cells[pos]. It has arrived when pos reaches the last cell,
// and it is gone once its trail has left the path.
export const makeFlight = (path, msg) => ({
  key: path.key, mate: path.mate, rows: path.rows, cells: path.cells, dir: msg.dir, color: COLORS[DIR[msg.dir]?.color] ?? COLORS.green, pos: 0,
})

// A flight or bold path still belongs to the drawing when its Raster is the same: the spine with the same row
// count, or the branch of the same second mate at the same index with the same row count.
export function isMapped(item, p) {
  if (item.key === 'spine') return item.rows === p.spine.length
  const d = p.decks[Number(item.key.slice(7))]
  return !!d && !d.collapsed && d.deck.mate.id === item.mate && d.branch.length === item.rows
}
export const hasArrived = (f) => f.pos >= f.cells.length - 1
export const isGone = (f) => f.pos > f.cells.length - 1 + TRAIL

// Rows of one Raster with its bold paths and flights painted over the base rows. Returns packed cells data:
// an array of [codePoint, colour, background] triplets, row-major.
export function paintTriplets(rows, key, flights, bolds) {
  const grid = rows.map((r) => [...r].map((ch) => [ch.codePointAt(0), LINE_COLOR]))
  for (const b of bolds) {
    if (b.key !== key) continue
    for (const [r, c] of b.cells) {
      const cell = grid[r]?.[c]
      if (!cell) continue
      const ch = String.fromCodePoint(cell[0])
      cell[0] = (HEAVY[ch] ?? ch).codePointAt(0)
      cell[1] = b.color
    }
  }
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
