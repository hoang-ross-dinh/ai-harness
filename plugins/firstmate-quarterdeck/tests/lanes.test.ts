// The lane graph: junction glyphs, the cells a hop walks, and a relay that walks on without a pause.
import { expect, test } from 'claude-code/testing'
import { FRAME_MS, flightPath, startPos } from '../hooks/anim.js'
import { Junction, Lane, LaneGraph } from '../hooks/lanes.js'
import { plan } from '../hooks/layout.js'
import { COMMAND, MATE_HOME, ROOT, START, world } from './support.ts'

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
