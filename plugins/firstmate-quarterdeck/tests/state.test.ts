// The state of each agent: activity from the busy-state record, a question only from an open needs-decision.
// Synthetic names and records only: the four cases of the captain's bug report are the fixtures.
import { expect, test } from 'claude-code/testing'
import { buildCrew, parseBusyState } from '../hooks/feed.js'
import { readFiles, createCache } from '../hooks/reader.js'
import { COMMAND, MATE_HOME, RENDER, ROOT, START, fake, tree, world } from './support.ts'

const NOW = Date.parse('2026-01-02T10:00:00Z')
const at = (iso: string) => `[at=${Math.floor(Date.parse(iso) / 1000)}]`
const T1 = at('2026-01-02T06:00:00Z')
const T2 = at('2026-01-02T08:00:00Z')
const busyLine = (state: string, event = 'stop') => `v1 gen=g1 seq=3 state=${state} source=claude-hook event=${event} ts=1767344400\n`

// One deck: alpha-mate and its worker cod-alpha-sample. `mate` and `worker` are the records of each agent.
function crewOf(mate: { status?: string; busy?: string }, worker: { status?: string; busy?: string }, windows: string[] | null = ['sess:fm-alpha-mate', 'sess:fm-cod-alpha-sample']) {
  return buildCrew(
    {
      secondmates: '- alpha-mate - Owns alpha. (home: /homes/alpha; scope: alpha; projects: none; added 2026-01-01)\n',
      windows,
      homes: {
        firstmate: { meta: { 'alpha-mate': 'window=sess:fm-alpha-mate\nkind=secondmate\n' }, status: { 'alpha-mate': mate.status ?? '' }, busy: { 'alpha-mate': mate.busy ?? '' }, inbox: {} },
        'alpha-mate': { meta: { 'cod-alpha-sample': 'window=sess:fm-cod-alpha-sample\nkind=ship\n' }, status: { 'cod-alpha-sample': worker.status ?? '' }, busy: { 'cod-alpha-sample': worker.busy ?? '' }, inbox: {} },
      },
    },
    NOW,
  )
}
const states = (c: any) => [c.decks[0].mate.state, c.decks[0].workers[0].state]

test('parseBusyState reads the state and the session end, and answers null for anything else', () => {
  expect(parseBusyState(busyLine('busy'))).toBe('busy')
  expect(parseBusyState(busyLine('idle'))).toBe('idle')
  expect(parseBusyState(busyLine('idle', 'session-end'))).toBe('ended')
  expect(parseBusyState(busyLine('busy', 'session-end'))).toBe('ended')
  for (const bad of ['', undefined, null, busyLine('unknown'), 'v2 state=busy event=x\n', 'state=busy\n', 'garbage', 'v1\n', 'v1 state=sleeping event=x\n']) expect(parseBusyState(bad as never)).toBeNull()
})

test('case (a): done closes every open key and an old blocked line, so no ◆ stays for hours', () => {
  const status = `blocked ${T1}: old blocker\nneeds-decision [key=pick] ${T1}: pick one\nneeds-decision ${T1}: keyless\ndone ${T2}: finished\n`
  expect(states(crewOf({}, { status }))).toEqual(['idle', 'idle'])
  expect(states(crewOf({}, { status, busy: busyLine('idle') }))).toEqual(['idle', 'idle'])
  for (const closing of ['failed', 'cancelled']) expect(states(crewOf({}, { status: status.replace('done', closing) }))[1]).toBe('idle')
  // a decision opened after the done is open again
  expect(states(crewOf({}, { status: status + `needs-decision [key=again] ${at('2026-01-02T09:00:00Z')}: new question\n` }))[1]).toBe('waiting')
})

test('a blocked line is work for the firstmate: it never makes ◆', () => {
  expect(states(crewOf({}, { status: `blocked ${T1}: waiting for a fix\n` }))[1]).toBe('idle')
  expect(states(crewOf({}, { status: `blocked [key=k] ${T1}: waiting for a fix\n`, busy: busyLine('busy') }))[1]).toBe('working')
})

test('case (b): a second mate does not copy the ◆ of its worker and shows its own state', () => {
  const worker = { status: `needs-decision [key=pick] ${T2}: pick one\n`, busy: busyLine('idle') }
  expect(states(crewOf({ busy: busyLine('idle') }, worker))).toEqual(['idle', 'waiting'])
  expect(states(crewOf({ busy: busyLine('busy') }, worker))).toEqual(['working', 'waiting']) // idle, then busy on a steer
  expect(states(crewOf({ status: `working ${T2}: on a steer\n` }, worker))[0]).toBe('working')
})

test('case (c): an open needs-decision shows ◆ also while the agent is busy, and a stopped agent shows ✖', () => {
  const status = `needs-decision [key=pick] ${T2}: pick one\n`
  expect(states(crewOf({}, { status, busy: busyLine('busy') }))[1]).toBe('waiting')
  expect(states(crewOf({}, { status, busy: busyLine('idle') }))[1]).toBe('waiting')
  expect(states(crewOf({}, { status, busy: busyLine('busy', 'session-end') }))[1]).toBe('stopped')
  expect(states(crewOf({}, { status, busy: busyLine('busy') }, ['sess:fm-alpha-mate']))[1]).toBe('stopped') // window gone
})

test('case (d): the activity of a mate and its worker comes from the busy-state, not from the status log', () => {
  const stale = `done ${T2}: finished\n`
  expect(states(crewOf({ status: stale, busy: busyLine('busy') }, { status: stale, busy: busyLine('busy') }))).toEqual(['working', 'working'])
  const working = `working ${T2}: still going\n`
  expect(states(crewOf({ status: working, busy: busyLine('idle') }, { status: working, busy: busyLine('idle') }))).toEqual(['idle', 'idle'])
  expect(states(crewOf({ status: working, busy: busyLine('idle', 'session-end') }, { status: working, busy: busyLine('busy', 'session-end') }))).toEqual(['stopped', 'stopped'])
})

test('a missing, empty or unknown busy-state keeps the status-log fallback', () => {
  const working = `working ${T2}: going\n`
  const done = `done ${T2}: finished\n`
  expect(states(crewOf({ status: working }, { status: done }))).toEqual(['working', 'idle'])
  expect(states(crewOf({ status: working, busy: busyLine('unknown') }, { status: done, busy: 'garbage' }))).toEqual(['working', 'idle'])
})

test('the mark follows one precedence: stopped, then waiting, then working, then idle', () => {
  const ask = `needs-decision ${T2}: q\n`
  const grid = [
    // [open decision, busy-state, window up] -> state
    [false, 'idle', true, 'idle'],
    [false, 'busy', true, 'working'],
    [true, 'idle', true, 'waiting'],
    [true, 'busy', true, 'waiting'],
    [true, 'busy', false, 'stopped'],
    [false, 'busy', false, 'stopped'],
  ] as const
  for (const [open, busy, up, want] of grid) {
    const c = crewOf({}, { status: open ? ask : '', busy: busyLine(busy) }, up ? ['sess:fm-alpha-mate', 'sess:fm-cod-alpha-sample'] : ['sess:fm-alpha-mate'])
    expect(c.decks[0].workers[0].state).toBe(want)
  }
})

// --- the reader and the pane, on a synthetic home with busy-state files ---

test('the reader reads state/<id>.busy-state in every home, with no write and no extra process', async () => {
  const fs = tree()
  fs.set(`${ROOT}/state/alpha-mate.busy-state`, busyLine('busy'))
  fs.set(`${MATE_HOME}/state/cod-alpha-sample.busy-state`, busyLine('idle', 'session-end'))
  const { $, calls } = fake(fs)
  const files = await readFiles($ as never, createCache(), ROOT)
  expect(files!.homes.firstmate.busy['alpha-mate']).toContain('state=busy')
  expect(files!.homes['alpha-mate'].busy['cod-alpha-sample']).toContain('session-end')
  expect(files!.homes.firstmate.busy['alpha-mate']).not.toBeUndefined()
  expect(calls.runs).toHaveLength(1) // the one tmux window list, as before
  const missing = await readFiles(fake(tree()).$ as never, createCache(), ROOT)
  expect(missing!.homes.firstmate.busy['alpha-mate']).toBe('') // no file: empty, so the fallback applies
})

const lineOf = (tree: any, name: string): string => {
  const out: string[] = []
  const text = (n: any): string => (typeof n === 'string' ? n : (n.children ?? []).map(text).join(''))
  const walk = (n: any) => {
    if (typeof n === 'string') return
    if (n.type === 'Text' && text(n).includes(name)) out.push(text(n))
    ;(n.children ?? []).forEach(walk)
  }
  walk(tree)
  return out.find((l) => l.length < 60 && l.includes(name))!
}

test('the pane draws ◆ only for a question and the mate line from its own busy-state', async ($, on) => {
  const fs = tree()
  // the worker asks and is busy, the mate is busy: the mate shows ●, the worker ◆
  fs.set(`${ROOT}/state/alpha-mate.busy-state`, busyLine('busy'))
  fs.set(`${MATE_HOME}/state/cod-alpha-sample.busy-state`, busyLine('busy'))
  fs.set(`${MATE_HOME}/state/cod-alpha-sample.status`, `needs-decision [key=pick] [at=1767344460]: pick one\n`)
  const { clock, journal } = world(on, { now: NOW, fs })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  const tree_ = await $.ui.render({ ...RENDER } as never)
  expect(lineOf(tree_, 'alpha-mate')).toMatch(/^● alpha-mate/)
  expect(lineOf(tree_, 'alpha-sample')).toMatch(/^ ◆ alpha-sample/)
  expect(journal.writes).toBe(0)
})

// --- a stable order of the workers ---

const SPAWN = (epoch: number) => `window=sess:fm-x\nkind=ship\nspawn_gen=s${epoch}.123.456\n`
const orderOf = (meta: Record<string, string>) => {
  const status = Object.fromEntries(Object.keys(meta).map((id) => [id, '']))
  const crew = buildCrew(
    {
      secondmates: '- alpha-mate - Owns alpha. (home: /homes/alpha; scope: alpha; projects: none; added 2026-01-01)\n',
      windows: null,
      homes: { firstmate: { meta: { 'alpha-mate': 'kind=secondmate\n' }, status: {}, busy: {}, inbox: {} }, 'alpha-mate': { meta, status, busy: {}, inbox: {} } },
    },
    NOW,
  )
  return crew.decks[0].workers.map((w: any) => w.id)
}
const permutations = <T>(a: T[]): T[][] => (a.length < 2 ? [a] : a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])))

test('the workers of a deck keep one order whatever the key order of the meta is: oldest dispatch first, then id', () => {
  const entries: [string, string][] = [
    ['w-late', SPAWN(1700000300)],
    ['w-b-same', SPAWN(1700000200)],
    ['w-a-same', SPAWN(1700000200)],
    ['w-first', SPAWN(1700000100)],
  ]
  const want = ['w-first', 'w-a-same', 'w-b-same', 'w-late']
  for (const p of permutations(entries)) expect(orderOf(Object.fromEntries(p))).toEqual(want) // all 24 key orders
})

test('a worker with no spawn time comes after the others and sorts by id, in every key order', () => {
  const entries: [string, string][] = [
    ['w-z', 'kind=ship\n'],
    ['w-a', 'kind=scout\nspawn_gen=garbage\n'],
    ['w-dated', SPAWN(1700000100)],
  ]
  for (const p of permutations(entries)) expect(orderOf(Object.fromEntries(p))).toEqual(['w-dated', 'w-a', 'w-z'])
})

test('the reader may finish its reads in any order: the pane draws the workers in the same order', async () => {
  const lines = async (reverse: boolean) => {
    const fs = tree()
    const ids = ['cod-alpha-sample', 'cod-alpha-other']
    fs.set(`${MATE_HOME}/state/cod-alpha-sample.meta`, SPAWN(1700000200))
    fs.set(`${MATE_HOME}/state/cod-alpha-other.meta`, SPAWN(1700000100))
    const { $ } = fake(fs)
    const read = $.fs.read
    // a read of the first-listed id finishes last when `reverse` is set: the meta keys are filled in another order
    $.fs.read = async (p: string) => {
      if (p.includes(reverse ? ids[1] : ids[0]) && p.endsWith('.meta')) await new Promise((r) => setTimeout(r, 5))
      return read(p)
    }
    const files = await readFiles($ as never, createCache(), ROOT)
    return buildCrew(files as never, NOW).decks[0].workers.map((w: any) => w.id)
  }
  const a = await lines(false)
  expect(a).toEqual(['cod-alpha-other', 'cod-alpha-sample'])
  expect(await lines(true)).toEqual(a)
})
