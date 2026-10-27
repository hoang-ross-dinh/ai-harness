// The demo scenario and the mock data source: raw records in, the live feed and drawing path unchanged.
// Synthetic names only, one hop per message, every phase reaches the drawing plan.
import { expect, test } from 'claude-code/testing'
import { flightPath } from '../hooks/view/anim.js'
import { buildCrew, diffMessages } from '../hooks/model/crew.js'
import { parseBusyState, parseInboxMessage, parseStatusLine } from '../hooks/model/parse.js'
import { collapsedString } from '../hooks/view/text.js'
import { plan } from '../hooks/view/plan.js'
import { quarterdeck } from '../hooks/view/draw.js'
import type { Tree } from '../hooks/view/settings-pane.js'
import { textOf } from './helpers/tree.ts'
import { drawTable } from './helpers/ui.ts'
import { MockDataSource, play } from '../hooks/data/mock.js'
import { createCache, readFiles } from '../hooks/data/reader.js'
import { TOUR } from '../hooks/data/scenario.js'
import { fake } from './helpers/host.ts'

const BASE = Date.UTC(2026, 0, 2, 10, 0, 0)
const REFRESH = 100 // the demo refresh in ms
const at = (s: number) => BASE + s * 1000
const view = (s: number) => {
  const { files, mode } = play(TOUR, BASE, s * 1000)
  const crew = buildCrew(files as never, at(s))
  return { files, mode, crew, p: plan(crew, { mode, now: at(s) }) }
}
const stations = (crew: any) => [crew.firstmate, ...crew.decks.flatMap((d: any) => [d.mate, ...d.workers])]
const stateOf = (crew: any, id: string) => stations(crew).find((a) => a.id === id).state

// Every refresh of the demo from second 0 to `to`, with what diffMessages sees.
function ticks(to: number) {
  const out: { s: number; flights: any[]; v: ReturnType<typeof view> }[] = []
  let prev: any = null
  for (let ms = 0; ms <= to * 1000; ms += REFRESH) {
    const v = view(ms / 1000)
    out.push({ s: ms / 1000, flights: diffMessages(prev, v.crew, BASE + ms).flights, v })
    prev = v.crew
  }
  return out
}

// --- synthetic data, whole seconds ---

test('every name and text is synthetic: no ticket key, merge request, host or path', () => {
  const strings: string[] = []
  for (const e of TOUR.events as any[]) strings.push(...[e.to, e.text, e.id, e.deck].filter(Boolean))
  const v = view(TOUR.length)
  for (const a of stations(v.crew)) strings.push(a.id, a.name, a.last)
  expect(strings.length).toBeGreaterThan(100)
  for (const s of strings) {
    expect(s).not.toMatch(/[A-Z]{2,}-\d+/)
    expect(s).not.toMatch(/![0-9]+|\/|\\|https?:|@|\.(com|ai|internal|md|msg)\b/i)
  }
  for (const id of Object.keys(TOUR.decks).concat(Object.values(TOUR.decks).flat())) expect(id).toMatch(/^(alpha|beta|gamma)-(mate|worker-\d)$/)
})

test('the scenario is in time order in whole seconds, and events that must stay in order are at least 1 s apart', () => {
  const ts = (TOUR.events as any[]).map((e) => e.t)
  expect(ts).toEqual([...ts].sort((a, b) => a - b))
  expect(ts.every(Number.isInteger)).toBe(true)
  expect(ts.at(-1)).toBeLessThanOrEqual(TOUR.length)
  const roster = new Set([...Object.keys(TOUR.decks), ...Object.values(TOUR.decks).flat()])
  const lines = (TOUR.events as any[]).filter((e) => e.state || e.to) // the records that are messages
  for (const e of TOUR.events as any[]) if (e.id) expect(roster.has(e.id)).toBe(true)
  for (const e of lines) if (e.to) expect(roster.has(e.to)).toBe(true)
  // one message path (a receiver for an instruction, a sender for a report) gets at most one message in a second after the seed
  const keys = lines.filter((e) => e.t > 0).map((e) => `${e.to ? 'to' : 'from'}:${e.to ?? e.id}@${e.t}`)
  expect(new Set(keys).size).toBe(keys.length)
})

// --- the records are raw texts in the formats of the live files ---

test('the mock gives raw record texts that the feed parsers read, with whole-second times', () => {
  const { files } = view(TOUR.length)
  expect(typeof files.secondmates).toBe('string')
  expect(files.windows!.every((w: string) => w.startsWith('sess:fm-'))).toBe(true)
  let status = 0, inbox = 0, busy = 0
  for (const home of Object.values(files.homes) as any[]) {
    for (const t of Object.values(home.status) as string[]) for (const l of t.split('\n').filter(Boolean)) {
      const p = parseStatusLine(l)
      expect(p).not.toBeNull()
      expect(Number.isInteger(p!.at! / 1000)).toBe(true)
      status++
    }
    for (const files of Object.values(home.inbox) as Record<string, string>[]) for (const [name, t] of Object.entries(files)) {
      expect(name).toMatch(/^\d{3}\.msg$/)
      expect(t).toMatch(/^schema=fm-task-inbox\.v1\nat=\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ\n--\n/)
      expect(Number.isInteger(parseInboxMessage(t)!.at! / 1000)).toBe(true)
      inbox++
    }
    for (const t of Object.values(home.busy) as string[]) if (t) {
      expect(parseBusyState(t, 'g1')).toMatch(/^(busy|idle)$/)
      busy++
    }
  }
  expect([status, inbox, busy].every((n) => n > 5)).toBe(true)
})

test('the live reader on the same records gives the same crew as the mock', async () => {
  const { files } = view(46)
  const fs = new Map<string, string>([['/fm/bin/fm-session-start.sh', ''], ['/fm/AGENTS.md', ''], ['/fm/data/secondmates.md', files.secondmates]])
  for (const [homeId, home] of Object.entries(files.homes) as [string, any][]) {
    const root = homeId === 'firstmate' ? '/fm' : `/mock/${homeId}`
    for (const part of ['meta', 'status', 'busy'] as const) for (const [id, t] of Object.entries(home[part]) as [string, string][]) if (t) fs.set(`${root}/state/${id}.${part === 'busy' ? 'busy-state' : part}`, t)
    for (const [id, msgs] of Object.entries(home.inbox) as [string, Record<string, string>][]) for (const [n, t] of Object.entries(msgs)) fs.set(`${root}/state/${id}.inbox/${n}`, t)
  }
  const { $ } = fake(fs, { tmux: async () => ({ exitCode: 0, stdout: files.windows!.join('\n') }) })
  const read = await readFiles($, createCache(), '/fm')
  expect(buildCrew(read as never, at(46))).toEqual(buildCrew(files as never, at(46)))
})

// --- the crew the feed builds ---

test('the crew is firstmate, 3 second mates and 8 workers in dispatch order, all decks open at second 0', () => {
  const { crew, p } = view(0)
  expect(crew.decks.map((d: any) => [d.mate.id, d.workers.map((w: any) => w.id)])).toEqual(Object.entries(TOUR.decks))
  for (const a of stations(crew)) expect(Object.keys(a)).toEqual(expect.arrayContaining(['id', 'name', 'state', 'age', 'last']))
  expect(p.decks.map((d: any) => d.collapsed)).toEqual([false, false, false])
})

test('the order of the workers is the same at every refresh of the whole tour', () => {
  const order = (c: any) => JSON.stringify(c.decks.map((d: any) => d.workers.map((w: any) => w.id)))
  const first = order(view(0).crew)
  for (const t of ticks(TOUR.length)) expect(order(t.v.crew)).toBe(first)
})

test('stations cycle working, idle, waiting and stopped', () => {
  const states = new Set<string>()
  for (const t of ticks(TOUR.length)) for (const a of stations(t.v.crew)) states.add(a.state)
  expect(states).toEqual(new Set(['working', 'idle', 'waiting', 'stopped']))
})

test('a question shows ◆ only while it is open: opened, then answered', () => {
  expect(stateOf(view(24).crew, 'alpha-worker-3')).toBe('working') // busy, no question yet
  expect(stateOf(view(26).crew, 'alpha-worker-3')).toBe('waiting')
  expect(stateOf(view(26).crew, 'alpha-mate')).toBe('waiting')
  expect(stateOf(view(34).crew, 'alpha-worker-3')).toBe('waiting') // the captain answered the mate, the worker still waits
  expect(stateOf(view(35).crew, 'alpha-mate')).toBe('working')
  expect(stateOf(view(36).crew, 'alpha-worker-3')).toBe('working') // answered: no ◆
  expect(stateOf(view(46).crew, 'alpha-worker-4')).toBe('waiting')
  expect(stateOf(view(52).crew, 'alpha-worker-4')).toBe('waiting')
  expect(stateOf(view(54).crew, 'alpha-worker-4')).toBe('working') // answered: no ◆
  expect(stateOf(view(56).crew, 'alpha-worker-4')).toBe('idle')
  for (const t of ticks(TOUR.length)) for (const a of stations(t.v.crew)) if (a.state === 'waiting') expect(a.open).toBe(true) // ◆ is an open question
})

test('the busy-state record gives working and idle, and a closed window gives stopped', () => {
  expect(stateOf(view(18).crew, 'alpha-worker-2')).toBe('working') // busy at 15 s
  expect(stateOf(view(21).crew, 'alpha-worker-1')).toBe('idle') // idle at 20 s
  expect(stateOf(view(36).crew, 'beta-worker-2')).toBe('working')
  expect(stateOf(view(38).crew, 'beta-worker-2')).toBe('stopped') // the window is gone at 37 s
  expect(stateOf(view(44).crew, 'beta-worker-2')).toBe('working') // back at 43 s
})

test('gamma-mate goes quiet at 30 s and its deck collapses, then reopens with a message, and collapse returns after cap', () => {
  const open = (s: number) => !view(s).p.decks[2]!.collapsed
  expect(open(29)).toBe(true)
  expect(open(31)).toBe(false)
  const { p } = view(35)
  expect(p.decks[0]!.collapsed || p.decks[1]!.collapsed).toBe(false)
  expect(p.decks[2]!.text).toBe(collapsedString(p.decks[2]!.deck, at(35)))
  expect(p.decks[2]!.text).toBe('gamma-mate ▸ 2 workers · quiet 12m')
  expect(open(45)).toBe(true) // cap mode never collapses
  expect(view(53).mode).toBe('collapse')
  expect(open(57)).toBe(false)
  expect(open(58)).toBe(true) // the message at 58 s opens it, and it stays open
  expect(open(TOUR.length)).toBe(true)
})

test('cap mode shows 2 workers of alpha-mate and +2 more, from 40 s to 52 s', () => {
  const { mode, p } = view(46)
  expect(mode).toBe('cap')
  expect(p.decks[0]!.workers).toHaveLength(2)
  expect(p.decks[0]!.lines.at(-1)).toEqual({ kind: 'more', text: '+2 more' })
  expect(view(39).mode).toBe('collapse')
  expect(view(52).mode).toBe('collapse')
})

test('the demo draws one lane per second mate, as the captain asked', () => {
  const { p } = view(4)
  expect(p.gutter).toBe(7)
  expect(p.lanes).toEqual([
    '│││    ', '│││    ', '│││    ',
    '││╰─┬─ ', '││  │  ', '││  ├─ ', '││  │  ', '││  ├─ ', '││  │  ', '││  ├─ ', '││  │  ', '││  └─ ', '││     ', // the mate and each worker have a report row, and the junction and the branch go on through it
    '│╰──┬─ ', '│   │  ', '│   ├─ ', '│   │  ', '│   └─ ', '│      ',
    '╰───┬─ ', '    │  ', '    ├─ ', '    │  ', '    └─ ', '       ',
  ])
})

test('the demo mates have a report, so the demo draws two lines for each open mate', () => {
  const { crew, mode } = view(4)
  expect(crew.decks.every((d) => d.mate.last !== '')).toBe(true)
  const tree = quarterdeck(drawTable, { crew, log: [], now: at(4), mode, cols: 50, box: 5 }) as unknown as Tree
  const rows = tree.children!.flatMap((c) => (typeof c === 'object' && c.props.flexDirection === 'row' ? (c.children![1] as Tree).children!.map(textOf) : []))
  const i = rows.findIndex((l) => /^[●○] alpha-mate/.test(l))
  expect(rows[i]).toMatch(/^[●○] alpha-mate {2}\S+$/) // the mark, the name and the age
  expect(rows[i + 1]).toBe('  relaying option A') // the report of alpha-mate at second 4
})

// --- flights: every message flies one hop on a drawn path, none is lost to the one-flight-per-path rule ---

test('every message after the first refresh flies once on a drawn path, none twice', () => {
  const all = ticks(TOUR.length)
  expect(all[0]!.flights).toEqual([]) // the first refresh flies nothing
  const flown = all.flatMap((t) => t.flights)
  const total = all.at(-1)!.v.crew.messages.length
  expect(flown).toHaveLength(total - all[0]!.v.crew.messages.length)
  expect(new Set(flown.map((m) => m.id)).size).toBe(flown.length)
  for (const t of all) {
    const keys = t.flights.map((m) => {
      const path = flightPath(t.v.p, m)
      expect(path).not.toBeNull()
      return path!.id + '|' + m.dir
    })
    expect(new Set(keys).size).toBe(keys.length) // the poll keeps one flight per path and direction
  }
})

test('instructions fly down and reports fly up', () => {
  const flown = ticks(TOUR.length).flatMap((t) => t.flights)
  expect(new Set(flown.map((m) => m.dir))).toEqual(new Set(['down', 'up']))
  expect(flown.filter((m) => m.from === 'firstmate').every((m) => m.dir === 'down')).toBe(true)
  expect(flown.filter((m) => m.to === 'firstmate').every((m) => m.dir === 'up')).toBe(true)
  expect(flown.filter((m) => m.from === 'firstmate').slice(0, 3).map((m) => m.to)).toEqual(['alpha-mate', 'beta-mate', 'gamma-mate'])
})

// --- the mock data source ---

test('the data source has one method, starts the scenario at its first read, and reads the clock each time', async () => {
  let now = BASE
  const source = new MockDataSource(TOUR, async () => now)
  expect(typeof source.read).toBe('function')
  const first = await source.read()
  expect(first.homes['alpha-mate']!.inbox['alpha-worker-1']).toEqual({}) // second 0: nothing sent yet
  now += 8 * 1000
  const later = await source.read()
  expect(Object.keys(later.homes['alpha-mate']!.inbox['alpha-worker-1']!)).toEqual(['001.msg']) // the instruction at 7 s
  expect(source.mode).toBe('collapse')
  now += 40 * 1000
  await source.read()
  expect(source.mode).toBe('cap') // second 48
})

test('a new scenario is new data: the player needs no other change', () => {
  const tiny = { name: 'tiny', decks: { 'delta-mate': ['delta-worker-1'] }, length: 5, events: [{ t: 1, to: 'delta-worker-1', text: 'hello' }] }
  const { files } = play(tiny, BASE, 2000)
  const crew = buildCrew(files as never, at(2))
  expect(crew.decks.map((d: any) => d.mate.id)).toEqual(['delta-mate'])
  expect(crew.messages.map((m: any) => [m.from, m.to, m.text])).toEqual([['delta-mate', 'delta-worker-1', 'hello']])
})
