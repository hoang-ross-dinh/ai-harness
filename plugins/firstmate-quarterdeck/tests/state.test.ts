// The state of each agent: activity from the busy-state record, a question only from an open needs-decision.
// Synthetic names and records only: the four cases of the captain's bug report are the fixtures.
import { expect, test } from 'claude-code/testing'
import { buildCrew, firstmateOf, parseBusyState } from '../hooks/feed.js'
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

// --- a record that firstmate would not trust, a deleted record, and the firstmate row ---

test('F3: a busy-state that firstmate would call unknown is ignored, and the status log decides', () => {
  const ok = busyLine('busy')
  expect(parseBusyState(ok, 'g1')).toBe('busy') // the armed gen matches
  expect(parseBusyState(ok, 'g2')).toBeNull() // a record of another incarnation
  expect(parseBusyState(ok)).toBe('busy') // no armed gen known: not checked
  expect(parseBusyState(busyLine('idle', 'session-end'), 'g2')).toBeNull() // a stale session-end must not show ✖
  for (const odd of [
    ok + ok, // two lines
    ok + '\n', // an empty second line
    'v1 gen=g1 seq=3 state=busy source=claude-hook event=stop ts=1767344400 extra=1\n', // a field firstmate does not know
    'v1 gen=g1 seq=x state=busy source=claude-hook event=stop ts=1767344400\n', // seq is no number
    'v1 gen=g1 seq=3 state=busy source=claude-hook event=stop ts=\n', // ts is empty
    'v1 gen=g1 seq=3 state=busy source=claude hook event=stop ts=1\n', // not a token
    'v1 gen=g/1 seq=3 state=busy source=claude-hook event=stop ts=1\n', // a character outside the token set
    'v1 gen=g1 seq=3 state=busy source=claude-hook event=stop\n', // no ts
    'v1 seq=3 state=busy source=claude-hook event=stop ts=1\n', // no gen
    'v1 gen=g1 seq=3 state=BUSY source=claude-hook event=stop ts=1\n',
  ]) expect(parseBusyState(odd, 'g1')).toBeNull()
  // through the crew: a worker of another incarnation falls back to its log
  const meta = (gen: string) => `window=sess:fm-cod-alpha-sample\nkind=ship\nbusy_gen=${gen}\n`
  const crew = (gen: string) =>
    buildCrew(
      {
        secondmates: '- alpha-mate - A. (home: /homes/alpha; scope: a; projects: none; added 2026-01-01)\n',
        windows: null,
        homes: {
          firstmate: { meta: { 'alpha-mate': 'kind=secondmate\n' }, status: {}, busy: {}, inbox: {} },
          'alpha-mate': { meta: { 'cod-alpha-sample': meta(gen) }, status: { 'cod-alpha-sample': `done ${T2}: finished\n` }, busy: { 'cod-alpha-sample': busyLine('busy') }, inbox: {} },
        },
      },
      NOW,
    ).decks[0].workers[0].state
  expect(crew('g1')).toBe('working') // the record of the armed gen counts
  expect(crew('g9')).toBe('idle') // another gen: the log says done
})

test('F2: a busy-state file that is deleted stops counting at once, and a failed read keeps the last text', async () => {
  const fs = tree()
  const path = `${MATE_HOME}/state/cod-alpha-sample.busy-state`
  fs.set(path, busyLine('busy'))
  const cache = createCache()
  expect((await readFiles(fake(fs).$ as never, cache, ROOT))!.homes['alpha-mate'].busy['cod-alpha-sample']).toContain('state=busy')
  fs.delete(path) // firstmate retires the agent: the record is deleted
  expect((await readFiles(fake(fs).$ as never, cache, ROOT))!.homes['alpha-mate'].busy['cod-alpha-sample']).toBe('') // missing: the fallback applies
  fs.set(path, busyLine('busy'))
  await readFiles(fake(fs).$ as never, cache, ROOT)
  const failing = fake(fs, { failRead: new Set([path]) }) // a read that fails is not a deletion
  expect((await readFiles(failing.$ as never, cache, ROOT))!.homes['alpha-mate'].busy['cod-alpha-sample']).toContain('state=busy')
  // an ordinary file keeps its last text when it disappears, as before
  fs.set(`${MATE_HOME}/state/cod-alpha-sample.status`, `working ${T2}: x\n`)
  await readFiles(fake(fs).$ as never, cache, ROOT)
  fs.delete(`${MATE_HOME}/state/cod-alpha-sample.status`)
  expect((await readFiles(fake(fs).$ as never, cache, ROOT))!.homes['alpha-mate'].status['cod-alpha-sample']).toContain('working')
})

test('F2 through the pane: a retired worker stops showing as working', async ($, on) => {
  const fs = tree()
  const path = `${MATE_HOME}/state/cod-alpha-sample.busy-state`
  fs.set(path, busyLine('busy'))
  fs.set(`${MATE_HOME}/state/cod-alpha-sample.status`, `done [at=1767344460]: finished\n`)
  const { clock } = world(on, { now: NOW, fs })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  expect(lineOf(await $.ui.render({ ...RENDER } as never), 'alpha-sample')).toMatch(/^ ● alpha-sample/)
  fs.delete(path)
  await clock.advance(2000)
  expect(lineOf(await $.ui.render({ ...RENDER } as never), 'alpha-sample')).toMatch(/^ ○ alpha-sample/)
})

test('F4: the firstmate row takes its state from its busy-state when there is one, else from the message recency', () => {
  const messages = [{ at: NOW - 10 * 60000, from: 'alpha-mate', to: 'firstmate', dir: 'up', text: 'old' }]
  expect(firstmateOf(messages, NOW).state).toBe('idle') // no record: the newest message is 10 minutes old
  expect(firstmateOf(messages, NOW, busyLine('busy')).state).toBe('working') // busy, whatever the messages say
  const fresh = [{ at: NOW - 1000, from: 'alpha-mate', to: 'firstmate', dir: 'up', text: 'new' }]
  expect(firstmateOf(fresh, NOW).state).toBe('working')
  expect(firstmateOf(fresh, NOW, busyLine('idle')).state).toBe('idle') // idle, although a message is new
  expect(firstmateOf(fresh, NOW, 'garbage').state).toBe('working') // no usable record: recency
  expect(firstmateOf([], NOW, busyLine('idle', 'session-end')).state).toBe('idle') // an ended record is not a state: recency
})

test('F4 through the crew: the reader hands the firstmate record to the row', async () => {
  const fs = tree()
  fs.set(`${ROOT}/state/firstmate.busy-state`, busyLine('busy'))
  const files = await readFiles(fake(fs).$ as never, createCache(), ROOT)
  expect(files!.homes.firstmate.busy.firstmate).toContain('state=busy')
  expect(buildCrew(files as never, NOW).firstmate.state).toBe('working') // no message at all, and still working
  expect(buildCrew((await readFiles(fake(tree()).$ as never, createCache(), ROOT)) as never, NOW).firstmate.state).toBe('idle')
})
