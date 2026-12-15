// The motion of the crew map: the flight of a new message along the lane, and the blink of the receiver when it arrives.
// Same rules as the Quarterdeck pane: a flight is a dot with a fading trail that moves one row per frame along one hop of the
// chain of command, a relay starts when the flight before it arrives, and the receiver name blinks for the blink time.
// Pure: the clock comes from the caller and nothing here touches the DOM or a timer, so a test steps the frames by hand.
import type { CSSProperties } from 'react'
import type { Crew, Message } from '../../server/crew/types'
import type { Settings } from '../../server/settings/choices'
import type { Preset } from './theme'
import { groupWorkers } from './view'

export const FRAME_MS = 83 // about 12 frames per second
export const TRAIL = 3
export const MAX_FLIGHTS = 6 // a burst shows its newest flights only
const FLY_WITHIN_MS = 30_000 // only a message under 30 s old flies, so a new agent's old history never bursts
export const DOT = ['●', '•', '∙', '·'] // head, then the trail from near to far
export const LANE_GLYPH = '│'

// The rows of the crew map in display order. A flight walks these rows, so the order must match what the map draws:
// the workers of a collapsed second mate (`closed`) have no row, and a hop to one of them draws no flight.
export function rowIds(crew: Crew, collapse: boolean, closed: ReadonlySet<string> = new Set()): string[] {
  return ['firstmate', ...crew.decks.flatMap((d) => [d.mate.id, ...(closed.has(d.mate.id) ? [] : groupWorkers(d.workers, collapse).shown.map((w) => w.id))])]
}

type Msg = Pick<Message, 'id' | 'from' | 'to' | 'dir' | 'at'>
const hopId = (m: Msg) => [m.from, m.to].sort().join('~')

// The row indices of one hop in flight order, or null when an end of the hop is not drawn (a collapsed worker, an unknown id).
export function hopCells(rows: string[], m: Msg): number[] | null {
  const [a, b] = [rows.indexOf(m.from), rows.indexOf(m.to)]
  if (a < 0 || b < 0 || a === b) return null
  const cells: number[] = []
  for (let i = a; i !== b; i += a < b ? 1 : -1) cells.push(i)
  cells.push(b)
  return cells
}

export class Flight {
  pos = 0 // negative: not started yet, it waits invisibly for the flight before it
  arrived = false
  constructor(
    public cells: number[],
    public msg: Msg,
  ) {}

  get dir() {
    return this.msg.dir
  }
  get gone() {
    return this.pos > this.cells.length - 1 + TRAIL
  }
  // One frame. Returns true on the step that reaches the receiver, once for each flight.
  step(): boolean {
    this.pos += 1
    if (this.arrived || this.pos < this.cells.length - 1) return false
    this.arrived = true
    return true
  }
  // The flight follows its hop when the layout changes. Null when the hop is not drawn any more.
  follow(rows: string[]): Flight | null {
    const cells = hopCells(rows, this.msg)
    if (!cells) return null
    const f = new Flight(cells, this.msg)
    Object.assign(f, { pos: Math.min(this.pos, cells.length - 1 + TRAIL), arrived: this.arrived })
    return f
  }
}

// Where a new flight starts: 0, or the negative step that makes it begin on the frame after the flight into its sender arrives.
function startPos(flights: Flight[], f: Flight): number {
  const a = flights.find((o) => o.dir === f.dir && o.msg.to === f.msg.from && o.msg.at <= f.msg.at && o.pos <= o.cells.length - 1)
  if (!a) return 0
  // The flight before ends on the row where this one starts, so this one begins on the frame the other arrives.
  return a.pos - a.cells.length + (a.cells.at(-1) === f.cells[0] ? 1 : 0)
}
// Oldest first, and for equal times the hop nearer the sender first (a report starts at its worker, an instruction at the firstmate),
// so a relay finds the flight before it. A waiting flight is set again at every call.
const depth = (f: Flight) => (f.msg.from === 'firstmate' || f.msg.to === 'firstmate' ? 0 : 1)
const rank = (f: Flight) => (f.dir === 'up' ? -depth(f) : depth(f))
export function scheduleRelays(flights: Flight[], fresh: Set<Flight>) {
  const pool: Flight[] = []
  for (const f of [...flights].sort((a, b) => a.msg.at - b.msg.at || rank(a) - rank(b))) {
    if (fresh.has(f) || f.pos < 0) f.pos = startPos(pool, f)
    pool.push(f)
  }
}

// ---- colour ----
const num = (hex: string) => parseInt(hex.slice(1), 16)
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
export const mixHex = (a: string, b: string, t: number) => {
  const [x, y] = [num(a), num(b)]
  const ch = (s: number) => Math.round(((x >> s) & 255) * t + ((y >> s) & 255) * (1 - t))
  return hex((ch(16) << 16) | (ch(8) << 8) | ch(0))
}

export interface LaneCell {
  glyph: string
  colour: string
}
// What the lane shows on row `row`: the plain lane, or the dot or the trail of a flight. The far trail is painted first
// and the heads last, so a head is never hidden by the trail of another flight.
export function laneCell(flights: Flight[], row: number, preset: Preset): LaneCell {
  let cell: LaneCell = { glyph: LANE_GLYPH, colour: preset.hues.lane }
  for (let t = TRAIL; t >= 0; t--)
    for (const f of flights) if (f.cells[f.pos - t] === row) cell = { glyph: DOT[t]!, colour: mixHex(preset.hues[f.dir], preset.hues.lane, 1 - t / (TRAIL + 1)) }
  return cell
}

// ---- blink ----
export const BLINK_MS: Record<Settings['blink'], number> = { off: 0, '1s': 1000, '2s': 2000, '3s': 3000, '5s': 5000 }
export type BlinkStyle = Settings['style']
export type Dir = Message['dir']
export type BlinkLook = false | { style: BlinkStyle; dir: Dir }

// The blinking receivers with the time and the direction of their last arrival. The phase follows the elapsed time, so a late
// frame cannot shift it: a receiver is on while the elapsed time is below the blink time and its step is even.
export class Blinks {
  starts = new Map<string, { t: number; dir: Dir }>()
  constructor(
    public ms: number,
    public step: number,
  ) {}
  start(id: string, now: number, dir: Dir) {
    if (this.ms > 0) this.starts.set(id, { t: now, dir })
  }
  phase(id: string, now: number): Dir | null {
    const s = this.starts.get(id)
    if (!s) return null
    const elapsed = now - s.t
    return elapsed >= 0 && elapsed < this.ms && Math.floor(elapsed / this.step) % 2 === 0 ? s.dir : null
  }
  prune(now: number): boolean {
    for (const [id, s] of this.starts) if (now - s.t >= this.ms) this.starts.delete(id)
    return this.starts.size > 0
  }
}

// A preset whose arrows are grays has `noPulse`: a colour pulse would hardly show there, so it draws as bold and underline.
export const effectiveStyle = (style: BlinkStyle, preset: Preset): BlinkStyle => (style === 'pulse' && preset.noPulse ? 'bold' : style)

// The look of a receiver name while its blink is on, over its normal one. `surface` is the page surface, for reverse video.
export function blinkStyle(look: BlinkLook, preset: Preset, normal: { colour?: string; surface: { background: string; color: string } }): CSSProperties {
  if (!look) return {}
  const style = effectiveStyle(look.style, preset)
  if (style === 'pulse') return { color: preset.hues[look.dir] }
  if (style === 'bold') return { fontWeight: 700, textDecoration: 'underline' }
  if (style === 'dim') return { opacity: 0.45 }
  return { background: normal.colour ?? normal.surface.color, color: normal.surface.background }
}

// What the map draws: the lane of each row and the blink of each name. `staticView` is the map at rest.
export interface MotionView {
  lane(row: number): LaneCell
  look(id: string): BlinkLook
}
export const staticView = (preset: Preset): MotionView => ({ lane: () => ({ glyph: LANE_GLYPH, colour: preset.hues.lane }), look: () => false })

// ---- the animator ----
export interface MotionConfig {
  blink: Settings['blink']
  speed: Settings['speed']
  reduced: boolean
}

export class Animator {
  flights: Flight[] = []
  blinks = new Blinks(0, 500)
  now = 0
  private prev: Crew | null = null
  private rows: string[] = []
  private reduced = false

  constructor(cfg: MotionConfig) {
    this.configure(cfg)
  }

  // A changed blink time or speed ends the blinks that run, as in the pane. Reduced motion shows no flight and no blink.
  configure({ blink, speed, reduced }: MotionConfig) {
    const [ms, step] = [BLINK_MS[blink], Number(speed)]
    if (this.blinks.ms !== ms || this.blinks.step !== step) this.blinks = new Blinks(ms, step)
    this.reduced = reduced
    if (reduced) {
      this.flights = []
      this.blinks.starts.clear()
    }
  }

  // Takes a new crew in: diffs its messages against the last crew and makes a flight for each new one.
  // No flight on the first crew, and none for a message of 30 s or more.
  ingest(crew: Crew, rows: string[], now: number) {
    this.now = now
    const seen = new Set((this.prev?.messages ?? []).map((m) => m.id))
    const fresh = this.prev && !this.reduced ? crew.messages.filter((m) => !seen.has(m.id) && now - m.at < FLY_WITHIN_MS) : []
    this.prev = crew
    this.rows = rows
    // The layout may have changed: a flight moves to the new cells of its hop, and one whose hop is not drawn any more is dropped.
    this.flights = this.flights.map((f) => f.follow(rows)).filter((f): f is Flight => f !== null)
    // One flight for each hop and direction (the messages are newest first), and at most MAX_FLIGHTS alive, the newest winning.
    const taken = new Set<string>()
    const made: Flight[] = []
    for (const m of fresh) {
      const cells = hopCells(rows, m)
      const key = hopId(m) + '|' + m.dir
      if (cells && !taken.has(key)) {
        taken.add(key)
        made.push(new Flight(cells, m))
      }
    }
    this.flights = [...made, ...this.flights].slice(0, MAX_FLIGHTS)
    scheduleRelays(this.flights, new Set(made))
  }

  // One frame at `now`: the flights move, a flight that arrives starts the blink of its receiver, and a spent flight is dropped.
  frame(now: number) {
    this.now = now
    for (const f of this.flights) if (f.step()) this.blinks.start(f.msg.to, now, f.dir)
    this.flights = this.flights.filter((f) => !f.gone)
    this.blinks.prune(now)
  }

  // True while a flight or a blink is left, so the caller keeps its frame timer.
  get active(): boolean {
    return this.flights.length > 0 || this.blinks.starts.size > 0
  }

  look(id: string, style: BlinkStyle): BlinkLook {
    const dir = this.blinks.phase(id, this.now)
    return dir === null ? false : { style, dir }
  }
}

export const viewOf = (a: Animator, preset: Preset, style: BlinkStyle): MotionView => ({
  lane: (row) => laneCell(a.flights, row, preset),
  look: (id) => a.look(id, style),
})
