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
      return path!.key + '|' + m.dir
    })
    expect(new Set(keys).size).toBe(keys.length) // poll keeps one flight per path and direction
  }
})

test('instructions fly down in cyan and reports fly up in green', () => {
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
  expect(p.decks[2].text).toMatch(/^gamma-mate ▸ 2 workers · quiet 1[12]m$/)
  expect(open(45)).toBe(true) // cap mode never collapses
  expect(open(53)).toBe(false)
  expect(decksOf(58).v.mode).toBe('collapse')
})

test('cap mode shows 2 workers of alpha-mate and +2 more, waiting first', () => {
  const { v, p } = decksOf(42)
  expect(v.mode).toBe('cap')
  expect(p.decks[0].workers.map((w: any) => w.id)).toEqual(['alpha-worker-4', 'alpha-worker-2'])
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

// --- the timeline player on the plugin clock ---

test('startDemo applies at once and then every TICK_MS until the timer is cancelled', async () => {
  // A hand-stepped clock: a test hook cannot call $.clock, so the mod-level run with mock.clock is in the command tests.
  let now = BASE
  let tick: (() => void) | undefined
  let cancelled = false
  const $ = { clock: { now: async () => now, every: (_ms: number, fn: () => void) => ((tick = fn), { cancel: () => (cancelled = true) }) } }
  const seen: number[] = []
  const timer = await startDemo($, (v: any) => seen.push(v.crew.messages.length))
  expect(seen).toEqual([0]) // the first view is the start of the script, no message yet
  for (let i = 0; i < 3; i++) {
    now += TICK_MS
    tick!()
    await Promise.resolve()
    await Promise.resolve()
  }
  expect(seen).toEqual([0, 1, 1, 2]) // instructions are out at 0.5 s and 1.5 s
  timer.cancel()
  expect(cancelled).toBe(true)
})
