// The demo script: pure data and timeline. Synthetic names only, one hop per message, every phase reaches the drawing plan.
import { expect, test } from 'claude-code/testing'
import { flightPath } from '../hooks/anim.js'
import { LOOP_MS, PARENT, QUIET, SCRIPT, TICK_MS, demoView, startDemo } from '../hooks/demo.js'
import { diffMessages } from '../hooks/feed.js'
import { collapsedString, plan, width } from '../hooks/layout.js'

const BASE = Date.UTC(2026, 0, 2, 10, 0, 0)
const at = (s: number) => BASE + s * 1000
const decksOf = (s: number) => {
  const v = demoView(BASE, at(s))
  return { v, p: plan(v.crew, { mode: v.mode, now: at(s) }) }
}

// Every refresh of the demo timer from second 0 to `to`, with what diffMessages sees.
function ticks(to: number) {
  const out: { s: number; flights: any[]; view: ReturnType<typeof demoView> }[] = []
  let prev: any = null
  for (let ms = 0; ms <= to * 1000; ms += TICK_MS) {
    const view = demoView(BASE, BASE + ms)
    const d = diffMessages(prev, view.crew, BASE + ms)
    out.push({ s: ms / 1000, flights: d.flights, view })
    prev = view.crew
  }
  return out
}

// --- synthetic data ---

test('every name and text is synthetic: no ticket key, merge request, host or path', () => {
  const strings: string[] = []
  for (const e of SCRIPT as any[]) strings.push(...[e.from, e.to, e.text, e.id].filter(Boolean))
  const v = demoView(BASE, at(59))
  for (const a of [v.crew.firstmate, ...v.crew.decks.flatMap((d: any) => [d.mate, ...d.workers])]) strings.push(a.id, a.name, a.last)
  expect(strings.length).toBeGreaterThan(100)
  for (const s of strings) {
    expect(s).not.toMatch(/[A-Z]{2,}-\d+/) // ticket key
    expect(s).not.toMatch(/![0-9]+|cod-|\/|\\|https?:|@|\.(com|ai|internal|md|msg)\b/i) // merge request, real id, path, host, address
  }
  for (const id of Object.keys(PARENT)) expect(id).toMatch(/^(alpha|beta|gamma)-(mate|worker-\d)$/)
})

test('the script is in time order, inside one loop, and names only known stations', () => {
  const ts = (SCRIPT as any[]).map((e) => e.t)
  expect(ts).toEqual([...ts].sort((a, b) => a - b))
  expect(ts.at(-1)! * 1000).toBeLessThan(LOOP_MS)
  for (const e of SCRIPT as any[]) {
    if (e.mode) expect(['cap', 'collapse']).toContain(e.mode)
    else if (e.id) expect(PARENT[e.id]).toBeDefined()
    else {
      // one hop: firstmate and a mate, or a mate and its worker
      const down = PARENT[e.to] === e.from
      const up = PARENT[e.from] === e.to
      expect(down || up).toBe(true)
    }
  }
})

// --- the crew has the shape buildCrew returns ---

test('the crew is firstmate, 3 second mates and 8 workers, with the station fields the drawing reads', () => {
  const { crew } = demoView(BASE, at(0))
  expect(crew.decks.map((d: any) => [d.mate.id, d.workers.length])).toEqual([['alpha-mate', 4], ['beta-mate', 2], ['gamma-mate', 2]])
  for (const a of [crew.firstmate, ...crew.decks.flatMap((d: any) => [d.mate, ...d.workers])]) {
    expect(Object.keys(a)).toEqual(expect.arrayContaining(['id', 'name', 'state', 'age', 'last']))
  }
  expect(crew.messages).toEqual([])
})

// --- flights: every message flies one hop on a drawn path, none is lost to the one-flight-per-path rule ---

test('every message of a pass flies once on a drawn path, in the refresh after it is sent', () => {
  const all = ticks(LOOP_MS / 1000 - 0.5)
  expect(all[0].flights).toEqual([]) // the first refresh flies nothing
  const flown = all.flatMap((t) => t.flights.map((m) => ({ s: t.s, m })))
  expect(flown).toHaveLength(SCRIPT.filter((e: any) => e.from).length)
  for (const t of all) {
    const p = plan(t.view.crew, { mode: t.view.mode, now: BASE + t.s * 1000 })
    const keys = t.flights.map((m) => {
      const path = flightPath(p, m)
      expect(path).not.toBeNull()
      return path!.id + '|' + m.dir
    })
    expect(new Set(keys).size).toBe(keys.length) // poll keeps one flight per path and direction
  }
})

test('instructions fly down in blue and reports fly up in green', () => {
  const flown = ticks(60 - 0.5).flatMap((t) => t.flights)
  expect(new Set(flown.map((m) => m.dir))).toEqual(new Set(['down', 'up']))
  expect(flown.filter((m) => m.from === 'firstmate').every((m) => m.dir === 'down')).toBe(true)
  expect(flown.filter((m) => m.to === 'firstmate').every((m) => m.dir === 'up')).toBe(true)
  // the opening instruction reaches every second mate
  expect(flown.filter((m) => m.from === 'firstmate').slice(0, 3).map((m) => m.to)).toEqual(['alpha-mate', 'beta-mate', 'gamma-mate'])
})

test('the loop does not fly the messages of the pass before again, and keeps them in the log', () => {
  const second = ticks(LOOP_MS / 1000 + 20)
  const cycle1 = second.filter((t) => t.s >= LOOP_MS / 1000).flatMap((t) => t.flights)
  expect(cycle1.every((m) => m.id.startsWith('demo/1/'))).toBe(true)
  expect(cycle1.length).toBeGreaterThan(5)
  const wrap = demoView(BASE, at(LOOP_MS / 1000 + 0.1)).crew.messages
  expect(wrap.length).toBeGreaterThan(5) // the log is not empty right after the loop
  expect(wrap.every((m: any) => m.id.startsWith('demo/0/'))).toBe(true)
})

// --- phases ---

test('stations cycle working, idle, waiting and stopped', () => {
  const states = new Set<string>()
  for (const t of ticks(59)) for (const d of t.view.crew.decks) for (const a of [d.mate, ...d.workers]) states.add(a.state)
  expect(states).toEqual(new Set(['working', 'idle', 'waiting', 'stopped']))
})

test('gamma-mate goes quiet over 4 s and its deck collapses, then collapse mode returns after cap mode', () => {
  const open = (s: number) => !decksOf(s).p.decks[2].collapsed
  expect(open(29)).toBe(true)
  expect(open(QUIET.to + 0.5)).toBe(false)
  const { p } = decksOf(QUIET.to + 0.5)
  expect(p.decks[0].collapsed || p.decks[1].collapsed).toBe(false) // the other decks stay open
  expect(p.decks[2].text).toBe(collapsedString(p.decks[2].deck, at(QUIET.to + 0.5)))
  expect(p.decks[2].text).toMatch(/^gamma-mate ▸ 2 workers · quiet 1[012]m$/)
  expect(decksOf(35).p.decks[2].text).toBe('gamma-mate ▸ 2 workers · quiet 12m') // the spec scenario
  expect(open(45)).toBe(true) // cap mode never collapses
  expect(open(53)).toBe(false)
  expect(decksOf(58).v.mode).toBe('collapse')
})

test('cap mode shows 2 workers of alpha-mate and +2 more: the waiting and the working ones, drawn in roster order', () => {
  const { v, p } = decksOf(42)
  expect(v.mode).toBe('cap')
  expect(p.decks[0].workers.map((w: any) => w.id)).toEqual(['alpha-worker-2', 'alpha-worker-4'])
  expect(p.decks[0].lines.at(-1)).toEqual({ kind: 'more', text: '+2 more' })
  expect(decksOf(39).v.mode).toBe('collapse')
})

test('a station age grows while the deck ages, and every line fits 50 columns', () => {
  expect(demoView(BASE, at(29)).crew.decks[2].mate.age).toMatch(/^[a-z0-9]+$/)
  expect(demoView(BASE, at(36)).crew.decks[2].mate.age).toBe('12m')
  const log = demoView(BASE, at(58)).crew.messages.slice(0, 5)
  expect(log.map((m: any) => m.at)).toEqual([...log.map((m: any) => m.at)].sort((a, b) => b - a)) // newest first
  for (const m of log) expect(width(m.text)).toBeLessThan(40)
})

test('all 3 decks are open from second 0, so the opening flights keep their rows', () => {
  for (const s of [0, 0.4, 0.9, 2.4]) expect(decksOf(s).p.decks.map((d: any) => d.collapsed)).toEqual([false, false, false])
  const rows = (s: number) => decksOf(s).p.lanes.length
  expect(new Set([0, 0.5, 1.5, 2.5, 3.5].map(rows)).size).toBe(1) // the lanes do not change while the instructions fly
})

test('the demo draws one lane per second mate, as the captain asked', () => {
  const { p } = decksOf(4)
  expect(p.gutter).toBe(7)
  expect(p.lanes).toEqual([
    '│││    ',
    '││╰─┬─ ', '││  ├─ ', '││  ├─ ', '││  ├─ ', '││  └─ ', // alpha-mate and its 4 workers
    '│╰──┬─ ', '│   ├─ ', '│   └─ ', // beta-mate and 2 workers
    '╰───┬─ ', '    ├─ ', '    └─ ', // gamma-mate and 2 workers
  ])
})

test('a message into the quiet deck opens it, and the deck stays open over the loop', () => {
  const closed = (s: number) => decksOf(s).p.decks[2].collapsed
  expect(closed(56.9)).toBe(true)
  expect(closed(57)).toBe(false) // the flight and the open deck come in the same refresh
  for (const s of [58, 59.9, 60, 60.5, 61]) expect(closed(s)).toBe(false) // no pop at the wrap
  expect(decksOf(57.5).v.crew.decks[2].mate.age).toBe('12m') // what it sent before second 30 is still aged
})

// --- the timeline player ---

// A hand-stepped clock: a test hook cannot call $.clock, so the run through mock.clock is in the command tests.
function rig() {
  let now = BASE
  let tick: (() => void) | undefined
  let ms = 0
  let cancelled = 0
  const $ = {
    clock: {
      now: async () => now,
      every: (n: number, fn: () => void) => ((ms = n), (tick = fn), { cancel: () => cancelled++ }),
    },
  }
  const seen: number[] = []
  const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve() }
  return { $, seen, flush, every: () => ms, cancelled: () => cancelled, advance: async (d: number) => { now += d; tick!(); await flush() }, hasTimer: () => tick !== undefined, apply: (v: any) => seen.push(v.crew.messages.length) }
}

test('startDemo returns a handle at once, applies the first view, then every TICK_MS', async () => {
  const r = rig()
  const h = startDemo(r.$, r.apply)
  expect(typeof h.cancel).toBe('function') // not a promise: usable before the first await ends
  await r.flush()
  expect(r.seen).toEqual([0])
  expect(r.every()).toBe(TICK_MS)
  for (let i = 0; i < 3; i++) await r.advance(TICK_MS)
  expect(r.seen).toEqual([0, 1, 1, 2]) // instructions are out at 0.5 s and 1.5 s
})

test('cancel stops the applies, also for a tick already in flight', async () => {
  const r = rig()
  const h = startDemo(r.$, r.apply)
  await r.flush()
  await r.advance(TICK_MS)
  h.cancel()
  expect(r.cancelled()).toBe(1)
  await r.advance(TICK_MS)
  expect(r.seen).toEqual([0, 1]) // a tick after cancel applies nothing
})

test('a cancel while the pane check is pending applies nothing', async () => {
  const r = rig()
  let release!: (up: boolean) => void
  const pending = new Promise<boolean>((res) => (release = res))
  const h = startDemo(r.$, r.apply, () => pending)
  await r.flush() // the first step waits for the pane check
  h.cancel()
  release(true)
  await r.flush()
  expect(r.seen).toEqual([])
})

test('a cancel before the clock answers starts no timer', async () => {
  const r = rig()
  const h = startDemo(r.$, r.apply)
  h.cancel()
  await r.flush()
  expect(r.hasTimer()).toBe(false)
  expect(r.seen).toEqual([])
})

test('a refresh that finds the pane closed cancels the demo', async () => {
  const r = rig()
  let up = true
  startDemo(r.$, r.apply, async () => up)
  await r.flush()
  up = false
  await r.advance(TICK_MS)
  expect(r.cancelled()).toBe(1)
  expect(r.seen).toEqual([0])
})

test('an apply that throws does not leave the timer without a handle', async () => {
  const r = rig()
  const h = startDemo(r.$, () => { throw new Error('boom') })
  await r.flush()
  expect(r.hasTimer()).toBe(true)
  h.cancel()
  expect(r.cancelled()).toBe(1)
})
