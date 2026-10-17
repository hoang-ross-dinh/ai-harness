// The lane graph: junction glyphs, the cells a hop walks, and a relay that walks on without a pause.
import { expect, test } from 'claude-code/testing'
import { FRAME_MS, flightPath, scheduleRelays, startPos } from '../hooks/anim.js'
import { Junction, Lane, LaneGraph } from '../hooks/lanes.js'
import { plan } from '../hooks/layout.js'
import { COMMAND, MATE_HOME, MSG, ROOT, START, world } from './support.ts'

const NOW = Date.UTC(2026, 0, 2, 10, 0, 0)
const st = (id: string) => ({ id, kind: 'ship', name: id, state: 'idle', age: '1m', last: 'ok' })
const deck = (id: string, ws: string[]) => ({ mate: { ...st(id), kind: 'secondmate' }, workers: ws.map(st), lastAt: NOW })
const crew = (...decks: any[]) => ({ firstmate: st('firstmate'), decks, messages: [] })
const twoDecks = plan(crew(deck('alpha-mate', ['w1', 'w2']), deck('beta-mate', ['w3'])), { now: NOW })
const adjacent = (a: number[], b: number[]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1

test('a junction draws the glyph of the directions it joins, and a stub to its station', () => {
  const draw = (joins: string) => {
    const g = [Array(4).fill(' ')]
    new Junction(0, 1, joins).draw(g)
    return g[0].join('')
  }
  expect(draw('ld')).toBe(' ┬─ ') // the mate: left, bottom and right
  expect(draw('l')).toBe(' ── ') // a mate with no workers: a plain run
  expect(draw('ud')).toBe(' ├─ ')
  expect(draw('u')).toBe(' └─ ')
})

test('a lane draws │ along its run, a rounded corner at the turn and ─ to its end', () => {
  const g = Array.from({ length: 3 }, () => Array(5).fill(' '))
  new Lane([[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]], 'u', [2, 3]).draw(g)
  expect(g.map((r) => r.join(''))).toEqual(['│    ', '│    ', '╰──  '])
})

test('the mate junction is ┬ and the lane goes on right into the station, as in the captain example', () => {
  const rows = new LaneGraph(twoDecks.decks).rows()
  expect(rows[1]).toBe('│╰─┬─ ')
  expect(rows[4]).toBe('╰──┬─ ')
  expect(rows.map((r: string) => [...r][3])).toEqual([' ', '┬', '├', '└', '┬', '└']) // the workers branch below each ┬
})

// Item 1 of round 4: a flight that has the second mate as sender or receiver ends on the lane cell right of the ┬ (the
// stub next to the mate mark), as a worker flight runs to the end of its worker lane.
const threeDecks = plan(crew(deck('alpha-mate', ['w1', 'w2']), deck('beta-mate', ['w3']), deck('gamma-mate', [])), { now: NOW })
const mateEnd = (p: any, mate: string) => {
  const { mateRow } = p.decks.find((d: any) => d.deck.mate.id === mate)
  return { cell: [mateRow, p.gutter - 2], junction: [mateRow, p.gutter - 3], row: p.lanes[mateRow] }
}

test('a flight to a second mate ends right of the ┬, with workers or without, down from the firstmate or up from a worker', () => {
  expect(threeDecks.lanes[1]).toBe('││╰─┬─ ') // alpha-mate has workers
  expect(threeDecks.lanes[6]).toBe('╰───── ') // gamma-mate has none
  for (const mate of ['alpha-mate', 'beta-mate', 'gamma-mate']) {
    const end = mateEnd(threeDecks, mate)
    const down = flightPath(threeDecks, { from: 'firstmate', to: mate, dir: 'down' })!
    expect(down.cells.at(-1)).toEqual(end.cell) // the ─ next to the mate mark, not the ┬ before it
    expect(down.cells.at(-2)).toEqual(end.junction) // the dot crosses the junction on the way
    expect([...end.row][end.cell[1]]).toBe('─')
  }
  const fromWorker = flightPath(threeDecks, { from: 'w2', to: 'alpha-mate', dir: 'up' })!
  expect(fromWorker.cells.at(-1)).toEqual(mateEnd(threeDecks, 'alpha-mate').cell)
  expect(fromWorker.cells.at(-2)).toEqual(mateEnd(threeDecks, 'alpha-mate').junction)
})

test('a flight from a second mate starts right of the ┬, up to the firstmate or down to a worker', () => {
  for (const mate of ['alpha-mate', 'beta-mate', 'gamma-mate']) {
    const up = flightPath(threeDecks, { from: mate, to: 'firstmate', dir: 'up' })!
    expect(up.cells[0]).toEqual(mateEnd(threeDecks, mate).cell)
    expect(up.cells[1]).toEqual(mateEnd(threeDecks, mate).junction)
    expect(up.cells.at(-1)![0]).toBe(0) // it ends at the firstmate end of its lane
  }
  const toWorker = flightPath(threeDecks, { from: 'alpha-mate', to: 'w1', dir: 'down' })!
  expect(toWorker.cells[0]).toEqual(mateEnd(threeDecks, 'alpha-mate').cell)
  expect(toWorker.cells[1]).toEqual(mateEnd(threeDecks, 'alpha-mate').junction)
})

test('a relay walks on: the hops of a chain join on the mate stub, one cell per step, and the dot goes back over the ┬', () => {
  const hops = (...msgs: any[]) => msgs.map((m) => flightPath(twoDecks, m)!.cells)
  const chain = (h: number[][][]) => h.reduce((all, cells) => (all.length ? [...all, ...cells.slice(1)] : cells), [] as number[][]) // the shared cell once
  const up = hops({ from: 'w2', to: 'alpha-mate', dir: 'up' }, { from: 'alpha-mate', to: 'firstmate', dir: 'up' })
  const down = hops({ from: 'firstmate', to: 'beta-mate', dir: 'down' }, { from: 'beta-mate', to: 'w3', dir: 'down' })
  for (const h of [up, down]) {
    expect(h[0].at(-1)).toEqual(h[1][0]) // the flight in ends where the flight out starts: the ─ right of the ┬
    const cells = chain(h)
    cells.slice(1).forEach((c: number[], i: number) => expect(adjacent(cells[i], c)).toBe(true)) // one cell per step, no pause
  }
  const stub = up[0].at(-1)!
  expect(stub).toEqual([1, 4]) // alpha-mate's ─ right of its ┬ at (1, 3)
  expect(chain(up).filter((c: number[]) => c.join() === '1,3')).toHaveLength(2) // the report crosses the ┬ into the mate and again out
})

test('a relay starts on the frame after the hop before it arrives', () => {
  const a = { dir: 'up', msg: { from: 'w2', to: 'alpha-mate', at: 5 }, cells: [1, 2, 3, 4], pos: 1 }
  expect(startPos([a], { from: 'alpha-mate', to: 'firstmate', dir: 'up', at: 5 })).toBe(-3) // 2 steps to arrive, then 1
  expect(startPos([a], { from: 'alpha-mate', to: 'firstmate', dir: 'down', at: 5 })).toBe(0) // another direction
  expect(startPos([a], { from: 'alpha-mate', to: 'firstmate', dir: 'up', at: 4 })).toBe(0) // sent before it: not its relay
  expect(startPos([a], { from: 'beta-mate', to: 'firstmate', dir: 'up', at: 5 })).toBe(0) // another sender
  expect(startPos([{ ...a, pos: 4 }], { from: 'alpha-mate', to: 'firstmate', dir: 'up', at: 5 })).toBe(0) // it has arrived
})

const glyph = (b: { cells: string; columns?: number }, r: number, c: number) => {
  const bytes = Uint8Array.from(atob(b.cells), (ch) => ch.charCodeAt(0))
  return String.fromCodePoint(new Uint32Array(bytes.buffer)[(r * b.columns! + c) * 3])
}

test('a worker report relayed by its mate in the same refresh crosses the ┬ one cell per frame with no pause', async ($, on) => {
  const { clock, fs, journal } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  const add = (path: string, line: string) => fs.set(path, (fs.get(path) ?? '') + line)
  add(`${MATE_HOME}/state/alpha-sample.status`, `working [at=${NOW / 1000}]: step\n`)
  add(`${ROOT}/state/alpha-mate.status`, `working [at=${NOW / 1000}]: relayed\n`)
  await clock.advance(2000)
  const heads: number[][] = []
  for (let f = 0; f < 5; f++) {
    await clock.advance(FRAME_MS)
    const b = journal.blits.at(-1)!
    const at: number[][] = []
    for (let r = 0; r < b.rows!; r++) for (let c = 0; c < b.columns!; c++) if (glyph(b, r, c) === '●') at.push([r, c])
    expect(at).toHaveLength(1) // one head on the Raster at every frame
    heads.push(at[0])
  }
  expect(heads).toEqual([[2, 2], [1, 2], [1, 3], [1, 2], [1, 1]]) // up the branch, over the ┬ at (1, 2), onto the mate's ─ at (1, 3), back over the ┬, left
  heads.slice(1).forEach((h, i) => expect(adjacent(heads[i], h)).toBe(true))
})

const heads = (b: { cells: string; columns?: number; rows?: number }) => {
  const at: number[][] = []
  for (let r = 0; r < b.rows!; r++) for (let c = 0; c < b.columns!; c++) if (glyph(b, r, c) === '●') at.push([r, c])
  return at
}
const iso = (ms: number) => new Date(ms).toISOString().replace('.000Z', 'Z')

test('a down relay with the same second as its instruction walks on the same way', async ($, on) => {
  const { clock, fs, journal } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  fs.set(`${ROOT}/state/alpha-mate.inbox/003.msg`, MSG(iso(NOW), 'go on')) // firstmate to the mate
  fs.set(`${MATE_HOME}/state/alpha-sample.inbox/001.msg`, MSG(iso(NOW), 'go on')) // the mate to its worker, same second
  await clock.advance(2000)
  const seen: number[][] = []
  for (let f = 0; f < 7; f++) {
    await clock.advance(FRAME_MS)
    const h = heads(journal.blits.at(-1)!)
    expect(h).toHaveLength(1)
    seen.push(h[0])
  }
  expect(seen).toEqual([[1, 0], [1, 1], [1, 2], [1, 3], [1, 2], [2, 2], [2, 3]]) // down the lane, over the ┬ at (1, 2), onto the mate's ─ at (1, 3), back over the ┬, down to the worker
})

test('a flight that waits for its relay source follows it when the source path changes length', () => {
  const a: any = { dir: 'down', msg: { from: 'firstmate', to: 'a', at: 1, dir: 'down' }, cells: Array(4).fill([0, 0]), pos: 1 }
  const b: any = { dir: 'down', msg: { from: 'a', to: 'w', at: 1, dir: 'down' }, cells: [[5, 5]], pos: -3 }
  a.cells = Array(9).fill([0, 0]) // a layout change: the source path grows
  scheduleRelays([b, a], new Set())
  expect(b.pos).toBe(1 - 9) // it starts on the frame after the source arrives, not on the old frame
  a.pos = 20 // the source has arrived and gone: the relay no longer waits for it
  scheduleRelays([b, a], new Set())
  expect(b.pos).toBe(0)
})

test('the demo flights walk through the ┬ with a head on every frame and no gap', async ($, on) => {
  const { clock, journal } = world(on, { now: NOW, cwd: '/work' })
  await $.session.start(START)
  await $.command.run({ ...COMMAND, command: 'quarterdeck-demo' })
  await clock.advance(0)
  let t = 0
  // single hops of the tour: instruction to a mate (1 s), reports up (20 s, 26 s), and answers down (32 s, 34 s). The hop to a
  // worker at 7 s is left out: the report of gamma-mate from 6 s is still in the air on its long lane
  for (const sec of [1, 20, 26, 32, 34]) {
    const tick = sec * 1000 // the demo refreshes every 100 ms and its records carry whole seconds
    await clock.advance(tick - t)
    t = tick
    const seen: number[][][] = []
    for (let f = 0; f < 9; f++) { // 0.75 s: one hop is at most 6 frames and the next event is 1 s away
      const n = journal.blits.length
      await clock.advance(FRAME_MS)
      t += FRAME_MS
      seen.push(journal.blits.length > n ? heads(journal.blits.at(-1)!) : [])
    }
    const first = seen.findIndex((h) => h.length)
    const last = seen.findLastIndex((h) => h.length)
    expect(first).toBeGreaterThanOrEqual(0)
    const run = seen.slice(first, last + 1)
    expect(run.length).toBeGreaterThanOrEqual(1) // a short hop has one cell
    run.forEach((h, i) => {
      expect(h, `second ${sec}`).toHaveLength(1) // a head on every frame, never two
      if (i) expect(adjacent(run[i - 1][0], h[0])).toBe(true) // one cell per frame, through the ┬
    })
    expect(new Set(run.map((h) => h[0].join())).size).toBe(run.length) // no cell twice
  }
})
