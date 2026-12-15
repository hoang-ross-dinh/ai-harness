// The motion of the crew map: the flight of a new message along the lane, and the blink of the receiver when it arrives.
// A flight is a dot with a fading trail that runs one hop of the chain of command as one continuous move in pixels, a relay starts
// when the flight before it arrives, and the receiver name blinks for the blink time.
// Pure: the clock comes from the caller and nothing here touches the DOM or a timer. The pixels are drawn by `flightplay.ts`, which asks
// this file for the path, the duration and the order, so a test needs no browser clock.
import type { CSSProperties } from 'react'
import type { Crew, Message } from '../../server/crew/types'
import type { Settings } from '../../server/settings/choices'
import type { Preset } from './theme'
import { groupWorkers } from './view'

export const BLINK_TICK_MS = 60 // how often the page redraws a blink, which only needs to be finer than its step
export const TRAIL = 3
export const MAX_FLIGHTS = 6 // a burst shows its newest flights only
const FLY_WITHIN_MS = 30_000 // only a message under 30 s old flies, so a new agent's old history never bursts
export const DOT = ['●', '•', '∙', '·'] // head, then the trail from near to far
export const TRAIL_OPACITY = [1, 0.75, 0.5, 0.3]
export const TRAIL_STAGGER_MS = 70
export const LANE_GLYPH = '│'
// A flight runs at one speed over any length, so a long hop is not hurried and a short one is not a blink of the eye.
export const FLIGHT_PX_PER_MS = 0.28
export const FLIGHT_MIN_MS = 450
export const FLIGHT_MAX_MS = 1200

// The rows of the crew map in display order. A flight walks these rows, so the order must match what the map draws:
// the workers of a folded second mate (`closed`) have no row, and a hop to one of them draws no flight.
export function rowIds(crew: Crew, collapse: boolean, closed: ReadonlySet<string> = new Set()): string[] {
  return ['firstmate', ...crew.decks.flatMap((d) => [d.mate.id, ...(closed.has(d.mate.id) ? [] : groupWorkers(d.workers, collapse).shown.map((w) => w.id))])]
}

type Msg = Pick<Message, 'id' | 'from' | 'to' | 'dir' | 'at'>
const hopId = (m: Msg) => [m.from, m.to].sort().join('~')

// A hop is drawn when both of its ends are rows of the map (a collapsed worker and an unknown id are not).
export const hopDrawn = (rows: string[], m: Msg): boolean => m.from !== m.to && rows.includes(m.from) && rows.includes(m.to)

// ---- the path of a flight ----
export interface Box {
  left: number
  top: number
  width: number
  height: number
}
export interface Pt {
  x: number
  y: number
}
const centre = (b: Box, host: Box): Pt => ({ x: b.left - host.left + b.width / 2, y: b.top - host.top + b.height / 2 })

// From the sender mark sideways to the lane, along the lane, then sideways to the receiver mark. All in pixels of the host box.
// The lane is the 1 px border of its list, so the path runs on the middle of it.
export function flightPath(host: Box, from: Box, to: Box, lane: Box): Pt[] {
  const [a, b] = [centre(from, host), centre(to, host)]
  const x = lane.left - host.left + 1
  return [a, { x, y: a.y }, { x, y: b.y }, b]
}
export const pathLength = (pts: Pt[]): number => pts.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - pts[i]!.x, p.y - pts[i]!.y), 0)
export const flightDuration = (len: number): number => Math.max(FLIGHT_MIN_MS, Math.min(FLIGHT_MAX_MS, len / FLIGHT_PX_PER_MS))
// The share of the path that each point is at, so the time along each segment follows its length and the speed is even.
export function pathOffsets(pts: Pt[]): number[] {
  const len = pathLength(pts) || 1 // a hop of no length still needs offsets that do not divide by zero
  let acc = 0
  return pts.map((p, i) => (acc += i === 0 ? 0 : Math.hypot(p.x - pts[i - 1]!.x, p.y - pts[i - 1]!.y)) / len)
}

// ---- a flight in the schedule ----
// `waiting` until the flight before it has arrived, `flying` while the layer draws it, `landed` once it has arrived.
export class Flight {
  status: 'waiting' | 'flying' | 'landed' = 'waiting'
  after: Flight | null = null // the flight into its sender, which it waits for
  constructor(public msg: Msg) {}

  get dir() {
    return this.msg.dir
  }
}

// Oldest first, and for equal times the hop nearer the sender first (a report starts at its worker, an instruction at the firstmate),
// so a relay finds the flight before it. A waiting flight is set again at every call.
const depth = (f: Flight) => (f.msg.from === 'firstmate' || f.msg.to === 'firstmate' ? 0 : 1)
const rank = (f: Flight) => (f.dir === 'up' ? -depth(f) : depth(f))
export function scheduleRelays(flights: Flight[], fresh: Set<Flight>) {
  const pool: Flight[] = []
  for (const f of [...flights].sort((a, b) => a.msg.at - b.msg.at || rank(a) - rank(b))) {
    if (fresh.has(f) || f.status === 'waiting') f.after = pool.find((o) => o.dir === f.dir && o.msg.to === f.msg.from && o.msg.at <= f.msg.at) ?? null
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

// ---- blink ----
export const BLINK_MS: Record<Settings['blink'], number> = { off: 0, '1s': 1000, '2s': 2000, '3s': 3000, '5s': 5000 }
export type BlinkStyle = Settings['style']
export type Dir = Message['dir']
export type BlinkLook = false | { style: BlinkStyle; dir: Dir }

// The blinking receivers with the time and the direction of their last arrival. The phase follows the elapsed time, so a late
// tick cannot shift it: a receiver is on while the elapsed time is below the blink time and its step is even.
// `steady` is for reduced motion: the name stays on for the blink time instead of flashing.
export class Blinks {
  starts = new Map<string, { t: number; dir: Dir }>()
  steady = false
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
    return elapsed >= 0 && elapsed < this.ms && (this.steady || Math.floor(elapsed / this.step) % 2 === 0) ? s.dir : null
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

// What the rows draw: the blink of each name. The flights are not part of the rows, they fly on a layer above the map.
// `staticView` is the map at rest.
export interface MotionView {
  look(id: string): BlinkLook
}
export const staticView = (): MotionView => ({ look: () => false })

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
  epoch = 0 // counts the layout changes, so the layer knows to drop what it draws
  private prev: Crew | null = null
  private rows: string[] = []
  private reduced = false
  private listeners = new Set<() => void>()

  constructor(cfg: MotionConfig) {
    this.configure(cfg)
  }

  // The page redraws when the schedule changes outside of a crew update: a flight lands, or the layer ends the flights.
  subscribe(cb: () => void): () => void {
    this.listeners.add(cb)
    return () => void this.listeners.delete(cb)
  }
  private emit() {
    for (const cb of this.listeners) cb()
  }

  // A changed blink time or speed ends the blinks that run, as in the pane. Reduced motion shows no flight, and a blink that does not flash.
  configure({ blink, speed, reduced }: MotionConfig) {
    const [ms, step] = [BLINK_MS[blink], Number(speed)]
    if (this.blinks.ms !== ms || this.blinks.step !== step) this.blinks = new Blinks(ms, step)
    this.blinks.steady = reduced
    this.reduced = reduced
    if (reduced) this.flights = []
  }

  // Takes a new crew in: diffs its messages against the last crew and makes a flight for each new one.
  // No flight on the first crew, and none for a message of 30 s or more.
  ingest(crew: Crew, rows: string[], now: number) {
    this.now = now
    const seen = new Set((this.prev?.messages ?? []).map((m) => m.id))
    const fresh = this.prev ? crew.messages.filter((m) => !seen.has(m.id) && now - m.at < FLY_WITHIN_MS) : []
    this.prev = crew
    // The rows moved, so the pixels of a running flight are wrong. It ends, and a waiting flight whose hop is not drawn any more is dropped.
    const moved = rows.join('\n') !== this.rows.join('\n')
    this.rows = rows
    if (moved) this.epoch += 1
    this.flights = this.flights.filter((f) => hopDrawn(rows, f.msg) && !(moved && f.status === 'flying'))
    // One flight for each hop and direction (the messages are newest first), and at most MAX_FLIGHTS alive, the newest winning.
    // A message that does not fly (its hop is not drawn, or the person asked for reduced motion) only blinks its receiver.
    const taken = new Set<string>()
    const made: Flight[] = []
    for (const m of fresh) {
      const key = hopId(m) + '|' + m.dir
      if (this.reduced || !hopDrawn(rows, m)) this.blinks.start(m.to, now, m.dir)
      else if (!taken.has(key)) {
        taken.add(key)
        made.push(new Flight(m))
      }
    }
    this.flights = [...made, ...this.flights].slice(0, MAX_FLIGHTS)
    scheduleRelays(this.flights, new Set(made))
  }

  // The waiting flights that may start now: those with no flight before them, or whose flight before them is over.
  ready(): Flight[] {
    return this.flights.filter((f) => f.status === 'waiting' && (!f.after || !this.flights.includes(f.after)))
  }
  launch(f: Flight) {
    f.status = 'flying'
  }
  // The flight arrives: it leaves the schedule and its receiver starts to blink. The layer also calls this for a flight that it cannot draw.
  land(f: Flight, now: number) {
    if (!this.flights.includes(f)) return
    f.status = 'landed'
    this.flights = this.flights.filter((o) => o !== f)
    this.now = now
    this.blinks.start(f.msg.to, now, f.dir)
    this.emit()
  }
  // The layout changed under the flights (the window resized): the running flights end with no blink, as for a change of the rows.
  relayout() {
    this.epoch += 1
    this.flights = this.flights.filter((f) => f.status !== 'flying')
    this.emit()
  }

  // One tick at `now`: a spent blink is dropped.
  frame(now: number) {
    this.now = now
    this.blinks.prune(now)
  }

  // True while a flight or a blink is left.
  get active(): boolean {
    return this.flights.length > 0 || this.blinks.starts.size > 0
  }
  // The blink timer exists only while a blink is left. A flight needs no timer, the browser moves it.
  get blinking(): boolean {
    return this.blinks.starts.size > 0
  }

  look(id: string, style: BlinkStyle): BlinkLook {
    const dir = this.blinks.phase(id, this.now)
    return dir === null ? false : { style, dir }
  }
}

export const viewOf = (a: Animator, style: BlinkStyle): MotionView => ({
  look: (id) => a.look(id, style),
})
