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

test('a relay walks on: the hops of a chain join cell to cell, one cell per step, and never share a cell', () => {
  const walk = (...msgs: any[]) => msgs.flatMap((m) => flightPath(twoDecks, m)!.cells)
  const up = walk({ from: 'w2', to: 'alpha-mate', dir: 'up' }, { from: 'alpha-mate', to: 'firstmate', dir: 'up' })
  const down = walk({ from: 'firstmate', to: 'beta-mate', dir: 'down' }, { from: 'beta-mate', to: 'w3', dir: 'down' })
  for (const cells of [up, down]) {
    expect(new Set(cells.map((c: number[]) => c.join())).size).toBe(cells.length) // no cell twice, so no pause on the ┬
    cells.slice(1).forEach((c: number[], i: number) => expect(adjacent(cells[i], c)).toBe(true))
  }
  const at = up.findIndex((c: number[]) => c.join() === '1,3') // the green report crosses alpha-mate's ┬ ...
  expect(at).toBeGreaterThan(0)
  expect(at).toBeLessThan(up.length - 1) // ... and goes on to the firstmate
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
  add(`${MATE_HOME}/state/cod-alpha-sample.status`, `working [at=${NOW / 1000}]: step\n`)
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
  expect(heads).toEqual([[2, 2], [1, 2], [1, 1], [1, 0], [0, 0]]) // up the branch, over the ┬ at (1, 2), left, up the lane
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
  fs.set(`${MATE_HOME}/state/cod-alpha-sample.inbox/001.msg`, MSG(iso(NOW), 'go on')) // the mate to its worker, same second
  await clock.advance(2000)
  const seen: number[][] = []
  for (let f = 0; f < 5; f++) {
    await clock.advance(FRAME_MS)
    const h = heads(journal.blits.at(-1)!)
    expect(h).toHaveLength(1)
    seen.push(h[0])
  }
  expect(seen).toEqual([[1, 0], [1, 1], [1, 2], [2, 2], [2, 3]]) // down the lane, over the ┬ at (1, 2), down to the worker
})

test('a flight that waits for its relay source follows it when the source path changes length', () => {
  const a: any = { dir: 'down', msg: { from: 'firstmate', to: 'a', at: 1, dir: 'down' }, cells: Array(4).fill([0, 0]), pos: 1 }
  const b: any = { dir: 'down', msg: { from: 'a', to: 'w', at: 1, dir: 'down' }, cells: [[0, 0]], pos: -3 }
  a.cells = Array(9).fill([0, 0]) // a layout change: the source path grows
  scheduleRelays([b, a], new Set())
  expect(b.pos).toBe(1 - 9) // it starts on the frame after the source arrives, not on the old frame
  a.pos = 20 // the source has arrived and gone: the relay no longer waits for it
  scheduleRelays([b, a], new Set())
  expect(b.pos).toBe(0)
})

test('the demo relays walk through the ┬ with a head on every frame and no gap', async ($, on) => {
  const { clock, journal } = world(on, { now: NOW, env: { FM_QUARTERDECK_HOME: '' } })
  await $.session.start(START)
  await $.command.run({ ...COMMAND, command: 'quarterdeck-demo' })
  await clock.advance(0)
  let t = 0
  // worker > mate > firstmate (13.0, 15.2, 37.6) and firstmate > mate > worker (17.5, 36.0, 42.0), each relay in the second of its source
  for (const sec of [13, 15.2, 17.5, 36, 37.6, 42]) {
    const tick = Math.ceil(sec * 2) / 2 * 1000 // the demo refreshes every 500 ms
    await clock.advance(tick - t)
    t = tick
    const seen: number[][][] = []
    for (let f = 0; f < 16; f++) { // 1.3 s: the longest chain is 12 frames and the next event is 2 s away
      const n = journal.blits.length
      await clock.advance(FRAME_MS)
      t += FRAME_MS
      seen.push(journal.blits.length > n ? heads(journal.blits.at(-1)!) : [])
    }
    const first = seen.findIndex((h) => h.length)
    const last = seen.findLastIndex((h) => h.length)
    expect(first).toBeGreaterThanOrEqual(0)
    const run = seen.slice(first, last + 1)
    expect(run.length).toBeGreaterThanOrEqual(5) // two hops, each with at least 2 cells
    run.forEach((h, i) => {
      expect(h).toHaveLength(1) // a head on every frame, never two
      if (i) expect(adjacent(run[i - 1][0], h[0])).toBe(true) // one cell per frame, through the ┬
    })
    expect(new Set(run.map((h) => h[0].join())).size).toBe(run.length) // no cell twice
  }
})
