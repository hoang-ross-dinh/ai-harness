// quarterdeck animation: pure, the Flight class and the functions for message flights. No `$`, no timers, no I/O.
// A flight is a dot with a fading trail that moves one cell per frame along one hop of the chain of command.
// A dot with a negative `pos` has not started: it waits invisibly, so a relay can start when the hop before it arrives.
import type { Cell, Dir, FlightPath, Message, Plan, Theme } from '../types.js'
import { DEFAULT_THEME, LINE_COLOR } from './theme.js'

type Msg = Pick<Message, 'from' | 'to' | 'dir'> & Partial<Pick<Message, 'at'>> // a sample message has no time
type Triplet = [codePoint: number, colour: number, base: number]

export const FRAME_MS = 83 // about 12 frames per second
export const TRAIL = 3

const DOT = ['●', '•', '∙', '·'] // head, then the trail from near to far

// The cells of one hop on the lanes Raster, in flight order (the lane graph walks them: see LaneGraph.route).
// `id` names the hop, whichever way it flies. Returns null when the hop is not drawn (a collapsed deck, a worker hidden
// by the cap, an unknown id, no lanes).
export function flightPath(p: Pick<Plan, 'graph' | 'lanes'>, msg: Msg): FlightPath | null {
  const r = p.graph?.route(msg)
  return r ? { key: 'lanes', id: r.id, rows: p.lanes.length, cells: r.cells } : null
}

const mix = (a: number, b: number, t: number) => {
  const ch = (c: number, s: number) => (c >> s) & 255
  const m = (s: number) => Math.round(ch(a, s) * t + ch(b, s) * (1 - t))
  return (m(16) << 16) | (m(8) << 8) | m(0)
}

// A flight: a dot with a trail. { key, rows, cells, msg, dir, color, pos, arrived }. The dot is on cells[pos]. It has arrived when
// pos reaches the last cell, and it is gone once its trail has left the path. A flight walks the cells of its hop, which
// the lane graph gives it, one cell per step.
const flightColor = (theme: Theme, dir: Dir) => (theme[dir] ?? theme.up).rgb

export class Flight {
  key!: 'lanes'
  rows!: number
  cells!: Cell[]
  msg!: Msg
  dir!: Dir
  color!: number
  pos!: number
  arrived!: boolean

  constructor(path: FlightPath, msg: Msg, theme = DEFAULT_THEME) {
    Object.assign(this, { key: path.key, rows: path.rows, cells: path.cells, msg, dir: msg.dir, color: flightColor(theme, msg.dir), pos: 0, arrived: false })
  }

  // A Flight from its fields: a copy of a flight, or a plain object of the same shape.
  static from(fields: Partial<Flight>): Flight {
    return Object.assign(Object.create(Flight.prototype), fields)
  }

  get gone(): boolean {
    return this.pos > this.cells.length - 1 + TRAIL
  }

  // One frame. Returns true on the step that reaches the receiver (once per flight): the message has arrived.
  step(): boolean {
    this.pos += 1
    if (this.arrived || this.pos < this.cells.length - 1) return false
    this.arrived = true
    return true
  }

  recolour(theme: Theme) {
    this.color = flightColor(theme, this.dir)
    return this
  }

  // The flight follows its hop when the layout changes: the same message on the new cells, the dot kept at the same
  // step (or at the end of the new path). Returns null when the hop is not drawn any more.
  follow(p: Pick<Plan, 'graph' | 'lanes'>): Flight | null {
    const path = flightPath(p, this.msg)
    return path && Flight.from({ ...this, key: path.key, rows: path.rows, cells: path.cells, pos: Math.min(this.pos, path.cells.length - 1 + TRAIL) })
  }

  // Paints the dot and its fading trail over a grid of [codePoint, colour, base colour] cells: the trail fades to the
  // colour of the cell it is on.
  paint(grid: Triplet[][], t?: number): void {
    if (t === undefined) return [...DOT.keys()].reverse().forEach((k) => this.paint(grid, k))
    const at = this.cells[this.pos - t]
    const cell = at && grid[at[0]]?.[at[1]]
    if (!cell) return
    cell[0] = DOT[t]!.codePointAt(0)!
    cell[1] = mix(this.color, cell[2], 1 - t / (TRAIL + 1))
  }
}
// The colours of a dot and its trail on a base colour, head first (what `paint` puts on the cells), as rgb numbers.
export const trailColours = (color: number, base: number) => DOT.map((_, t) => mix(color, base, 1 - t / (TRAIL + 1)))
export const DOT_MARKS = DOT
export const mixColours = mix

export const makeFlight = (path: FlightPath, msg: Msg, theme?: Theme) => new Flight(path, msg, theme)

// Where a new flight starts: 0, or the negative step that makes it begin on the frame after the flight into its sender
// arrives (same direction, sent earlier or at the same time, not yet arrived). A relay then walks on with no pause.
// `first` is the first cell of the new flight: when the flight before ends on that same cell (the mate's stub), the new
// flight starts on the frame the other arrives, so the dot stands on that cell for one frame and walks on.
export function startPos(flights: Flight[], msg: Msg, first?: Cell): number {
  const a = flights.find((f) => f.dir === msg.dir && f.msg.to === msg.from && f.msg.at! <= msg.at! && f.pos <= f.cells.length - 1)
  if (!a) return 0
  return a.pos - a.cells.length + (first && String(a.cells.at(-1)) === String(first) ? 1 : 0)
}
// Sets the start of every flight that has not started: the new ones (`fresh`) and those still waiting (`pos` below 0).
// Oldest first, and for equal times the hop nearer the sender first (a report starts at its worker, an instruction at
// the firstmate), so a relay finds the flight before it. A waiting flight is set again at every call, so a layout change
// in the air keeps it on the frame after its source arrives.
const depth = (f: Flight) => (f.msg.from === 'firstmate' || f.msg.to === 'firstmate' ? 0 : 1)
const rank = (f: Flight) => (f.dir === 'up' ? -depth(f) : depth(f))
export function scheduleRelays(flights: Flight[], fresh: Set<Flight>) {
  const pool: Flight[] = []
  for (const f of [...flights].sort((a, b) => a.msg.at! - b.msg.at! || rank(a) - rank(b))) {
    if (fresh.has(f) || f.pos < 0) f.pos = startPos(pool, f.msg, f.cells[0])
    pool.push(f)
  }
}

// Rows of one Raster with the flights painted over the base rows: the lane stays thin gray, only the dot and its
// fading trail have colour. Returns packed cells data: an array of [codePoint, colour, background] triplets, row-major.
export function paintTriplets(rows: string[], key: string, flights: Flight[], lane = LINE_COLOR, colours?: number[][]): number[] {
  const grid = rows.map((r, i) => [...r].map((ch, j): Triplet => [ch.codePointAt(0)!, colours?.[i]?.[j] ?? lane, colours?.[i]?.[j] ?? lane]))
  // Far trail first and heads last: a head is never hidden by the trail of another flight (a relay shares a cell).
  for (let t = TRAIL; t >= 0; t--) for (const f of flights) if (f.key === key) f.paint(grid, t)
  return grid.flat().flatMap(([cp, fg]) => [cp, fg, 0x01000000])
}

export const toBase64 = (words: number[]) => new Uint8Array(Uint32Array.from(words).buffer).toBase64()

// Row-major cells of a Raster from strings, one colour, default background.
export function packCells(rows: string[], fg = DEFAULT_THEME.lane.rgb, colours?: number[][]) {
  const words: number[] = []
  rows.forEach((row, i) => [...row].forEach((ch, j) => words.push(ch.codePointAt(0)!, colours?.[i]?.[j] ?? fg, 0x01000000)))
  return toBase64(words)
}
