// Flights, deck collapse and cap mode: pure plans, then timers through the mod with mock.clock.
import { expect, test } from 'claude-code/testing'
import { FRAME_MS, TRAIL, flightPath, makeFlight, paintTriplets } from '../hooks/anim.js'
import { collapsedString, isQuiet, plan } from '../hooks/layout.js'
import { COMMAND, MATE_HOME, MSG, RENDER, ROOT, START, tree, world } from './support.ts'

const NOW = Date.UTC(2026, 0, 2, 10, 0, 0)
const MIN = 60_000
const st = (id: string, state = 'idle') => ({ id, kind: 'ship', name: id, state, age: '1m', last: 'ok' })
const deckOf = (id: string, lastAt: number | null, workers = [st('w1')], mateState = 'idle', extra: Record<string, unknown> = {}) => ({
  mate: { ...st(id, mateState), kind: 'secondmate' }, workers, lastAt, ...extra,
})
const crew = (...decks: any[]) => ({ firstmate: st('firstmate', 'working'), decks, messages: [] })

// --- collapse ---

test('a quiet deck draws as one line, as the spec shows it', () => {
  const quiet = deckOf('alpha-mate', NOW - 12 * MIN)
  expect(isQuiet(quiet, NOW)).toBe(true)
  expect(collapsedString(quiet, NOW)).toBe('alpha-mate ▸ 1 worker · quiet 12m')
  expect(collapsedString(deckOf('b-mate', NOW - 12 * MIN, [st('a'), st('b')]), NOW)).toBe('b-mate ▸ 2 workers · quiet 12m')
  expect(collapsedString(deckOf('c-mate', null, []), NOW)).toBe('c-mate ▸ 0 workers · quiet')
})

test('a deck opens for a recent message, a waiting or stopped agent, and a remote deck', () => {
  expect(isQuiet(deckOf('a', NOW - 9 * MIN), NOW)).toBe(false)
  expect(isQuiet(deckOf('a', NOW - 10 * MIN), NOW)).toBe(true)
  expect(isQuiet(deckOf('a', NOW - 99 * MIN, [st('w', 'waiting')]), NOW)).toBe(false)
  expect(isQuiet(deckOf('a', NOW - 99 * MIN, [st('w', 'stopped')]), NOW)).toBe(false)
  expect(isQuiet(deckOf('a', NOW - 99 * MIN, [], 'waiting'), NOW)).toBe(false)
  expect(isQuiet(deckOf('a', null, [], 'idle', { remote: true }), NOW)).toBe(false)
})

test('collapse changes the lanes: a quiet deck takes one row', () => {
  const p = plan(crew(deckOf('a', NOW - 20 * MIN), deckOf('b', NOW - MIN, [st('w1'), st('w2')]), deckOf('c', NOW - 30 * MIN)), { now: NOW })
  expect(p.decks.map((d: any) => d.collapsed)).toEqual([true, false, true])
  expect(p.lanes).toEqual(['│││    ', '││╰─── ', '│╰──┬─ ', '│   ├─ ', '│   └─ ', '╰───── '])
  expect(p.decks.map((d: any) => d.mateRow)).toEqual([1, 2, 5])
})

// --- cap mode ---

test('cap mode shows the 2 most urgent workers per deck, in feed order, and +N more', () => {
  const workers = [st('idle-1'), st('idle-2'), st('work-1', 'working'), st('wait-1', 'waiting')]
  const p = plan(crew(deckOf('a', NOW - 99 * MIN, workers)), { mode: 'cap', now: NOW })
  const d = p.decks[0]
  expect(d.collapsed).toBe(false) // cap mode never collapses
  expect(d.workers.map((w: any) => w.id)).toEqual(['work-1', 'wait-1']) // the urgent pair, in the order of the feed
  expect(d.lines.map((l: any) => l.kind)).toEqual(['mate', 'worker', 'worker', 'more'])
  expect(d.lines[3].text).toBe('+2 more')
  expect(p.lanes).toEqual(['│    ', '╰─┬─ ', '  ├─ ', '  ├─ ', '  └─ ']) // the `+N more` line closes the branch
  const few = plan(crew(deckOf('a', null, [st('x'), st('y')])), { mode: 'cap', now: NOW }).decks[0]
  expect(few.lines.map((l: any) => l.kind)).toEqual(['mate', 'worker', 'worker'])
})

test('cap mode keeps the drawn order when a state changes: the urgency only picks which workers show', () => {
  const ids = (states: string[]) =>
    plan(crew(deckOf('a', NOW - 99 * MIN, ['w1', 'w2', 'w3', 'w4'].map((id, i) => st(id, states[i])))), { mode: 'cap', now: NOW }).decks[0].workers.map((w: any) => w.id)
  expect(ids(['idle', 'idle', 'idle', 'idle'])).toEqual(['w1', 'w2'])
  expect(ids(['working', 'idle', 'idle', 'idle'])).toEqual(['w1', 'w2']) // w1 starts working: it stays on top
  expect(ids(['idle', 'idle', 'working', 'idle'])).toEqual(['w1', 'w3']) // w3 joins the set (w1 is the first idle one left), drawn in feed order
  expect(ids(['idle', 'working', 'idle', 'waiting'])).toEqual(['w2', 'w4'])
  expect(ids(['idle', 'waiting', 'idle', 'working'])).toEqual(['w2', 'w4']) // the two states swap: the order does not
  expect(ids(['idle', 'idle', 'idle', 'idle'])).toEqual(['w1', 'w2']) // all idle again: back as at the start
})

// --- paths and painting ---

const open = plan(crew(deckOf('alpha-mate', NOW - MIN, [st('w1'), st('w2')]), deckOf('beta-mate', NOW - MIN, [st('w3')])), { now: NOW })

test('a down flight to a second mate runs down its own lane, round the corner and along to the cell right of the ┬', () => {
  // two mates: gutter 6; alpha owns lane 1 and beta lane 0; alpha-mate is on row 1 and beta-mate on row 4
  const path = flightPath(open, { from: 'firstmate', to: 'beta-mate', dir: 'down' })!
  expect(path.key).toBe('lanes')
  expect(open.lanes).toEqual(['││    ', '│╰─┬─ ', '│  ├─ ', '│  └─ ', '╰──┬─ ', '   └─ '])
  const mateRow = open.decks[1].mateRow
  expect(path.cells[0]).toEqual([0, 0])
  expect(path.cells.slice(0, mateRow + 1).every(([, c]: number[]) => c === 0)).toBe(true) // straight down lane 0
  expect(path.cells.slice(mateRow + 1)).toEqual([[mateRow, 1], [mateRow, 2], [mateRow, 3], [mateRow, 4]]) // right along the dashes, over the ┬ at 3, to the ─ at 4
  const alpha = flightPath(open, { from: 'firstmate', to: 'alpha-mate', dir: 'down' })!
  expect(alpha.cells).toEqual([[0, 1], [1, 1], [1, 2], [1, 3], [1, 4]])
  const up = flightPath(open, { from: 'beta-mate', to: 'firstmate', dir: 'up' })!
  expect(up.cells).toEqual([...path.cells].reverse()) // a dot leaves the mate on the ─ right of its ┬
})

test('a worker flight runs between the cell right of the ┬ and its worker line, one hop', () => {
  const up = flightPath(open, { from: 'w2', to: 'alpha-mate', dir: 'up' })!
  expect(up.key).toBe('lanes')
  expect(up.cells).toEqual([[3, 4], [3, 3], [2, 3], [1, 3], [1, 4]])
  const down = flightPath(open, { from: 'beta-mate', to: 'w3', dir: 'down' })!
  expect(down.key).toBe('lanes')
  expect(down.cells).toEqual([[4, 4], [4, 3], [5, 3], [5, 4]]) // from the ─ right of the ┬ at (4, 3), the cell the flight into the mate ended on
})

test('a hop that is not drawn has no path', () => {
  const collapsed = plan(crew(deckOf('a', NOW - 50 * MIN)), { now: NOW })
  expect(flightPath(collapsed, { from: 'w1', to: 'a', dir: 'up' })).toBeNull()
  expect(flightPath(open, { from: 'ghost', to: 'firstmate', dir: 'up' })).toBeNull()
  expect(flightPath(open, { from: 'alpha-mate', to: 'nobody', dir: 'down' })).toBeNull()
})

test('a flight arrives after length-1 frames and is gone after its trail leaves', () => {
  const path = flightPath(open, { from: 'beta-mate', to: 'w3', dir: 'down' })!
  const f = makeFlight(path, { dir: 'down' })
  const L = path.cells.length
  let frames = 0
  while (f.pos < f.cells.length - 1) {
    f.pos += 1
    frames += 1
  }
  expect(frames).toBe(L - 1)
  while (!f.gone) f.pos += 1
  expect(f.pos).toBe(L + TRAIL)
})

const cell = (cells: string, columns: number, r: number, c: number) => {
  const bytes = Uint8Array.from(atob(cells), (ch) => ch.charCodeAt(0))
  const words = new Uint32Array(bytes.buffer)
  const i = (r * columns + c) * 3
  return { ch: String.fromCodePoint(words[i]), fg: words[i + 1] }
}
const pack = (words: number[]) => btoa(String.fromCharCode(...new Uint8Array(Uint32Array.from(words).buffer)))

test('painting puts the dot at the head and a fading trail behind, and leaves the lane thin gray', () => {
  const rows = ['│ ', '├─', '└─']
  const path = { key: 'lanes', cells: [[0, 0], [1, 0], [1, 1], [2, 1]] }
  const f = Object.assign(makeFlight(path, { dir: 'down' }), { pos: 3 })
  const at = (words: number[], r: number, c: number) => cell(pack(words), 2, r, c)
  const w = paintTriplets(rows, 'lanes', [f])
  expect(at(w, 2, 1).ch).toBe('●')
  expect(at(w, 1, 1).ch).toBe('•')
  expect(at(w, 1, 0).ch).toBe('∙')
  expect(at(w, 0, 0).ch).toBe('·')
  expect(new Set([at(w, 2, 1).fg, at(w, 1, 1).fg, at(w, 1, 0).fg, at(w, 0, 0).fg]).size).toBe(4)
  const rest = paintTriplets(rows, 'lanes', [])
  expect(rest).toEqual(paintTriplets(rows, 'other', [f])) // the lane after the flight is the base rows
  expect([0, 1, 2].every((r) => [0, 1].every((c) => at(rest, r, c).fg === 0x808080))).toBe(true)
  expect(String.fromCodePoint(...rest.filter((_, i) => i % 3 === 0))).toBe('│ ├─└─') // no heavy glyph, no dot
  expect(paintTriplets(rows, 'other', [f])).toEqual(paintTriplets(rows, 'other', [])) // another Raster is untouched
})

// --- timers through the mod ---

const iso = (ms: number) => new Date(ms).toISOString().replace('.000Z', 'Z')
const statusOf = (id: string) => `${id === 'alpha-sample' ? MATE_HOME : ROOT}/state/${id}.status`

async function started($: any, on: any, over: Record<string, unknown> = {}) {
  const w = world(on, { now: NOW, ...over })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await w.clock.advance(0)
  return w
}

test('the first poll flies nothing, and a new worker report flies up from its worker line frame by frame', async ($, on) => {
  const { clock, fs, journal } = await started($, on)
  expect(journal.blits).toHaveLength(0)
  const path = statusOf('alpha-sample')
  fs.set(path, fs.get(path) + `working [at=${NOW / 1000}]: step\n`)
  await clock.advance(2000) // the poll sees the line and starts one flight
  expect(journal.blits).toHaveLength(0)
  await clock.advance(FRAME_MS * 3)
  expect(journal.blits.map((b) => b.key)).toEqual(['lanes', 'lanes', 'lanes']) // 4 cells: arrives after 3 frames
  await clock.advance(FRAME_MS * 4) // the trail leaves
  expect(journal.blits).toHaveLength(7)
  await clock.advance(1000)
  expect(journal.blits).toHaveLength(7) // no frame timer while no flight is active
})

test('after arrival the lane returns to thin gray: no heavy glyph, no colour, and no timer is left', async ($, on) => {
  const { clock, fs, journal } = await started($, on)
  const path = statusOf('alpha-sample')
  fs.set(path, fs.get(path) + `working [at=${NOW / 1000}]: step\n`)
  await clock.advance(2000)
  await clock.advance(FRAME_MS * 3) // arrived
  await clock.advance(FRAME_MS * 4) // the trail has left
  const last = journal.blits.at(-1)!
  const all = Array.from({ length: last.rows! * 4 }, (_, i) => cell(last.cells, 4, Math.floor(i / 4), i % 4))
  expect(all.every((c) => c.fg === 0x808080 || c.fg === 0xd75fd7)).toBe(true) // the lane gray, or the identity colour of the one mate's junction and branch
  expect(all.map((c) => c.ch).join('')).not.toMatch(/[━┃┏┓┗┛┣┫┳┻╋●•∙·]/)
  const n = journal.blits.length
  await clock.advance(5000) // nothing repaints 5 s later: there is no bold path to clear
  expect(journal.blits.length).toBe(n)
})

test('two messages in one refresh fly at the same time on their own paths', async ($, on) => {
  const { clock, fs, journal } = await started($, on)
  const path = statusOf('alpha-sample')
  fs.set(path, fs.get(path) + `working [at=${NOW / 1000}]: step\n`)
  fs.set(`${ROOT}/state/alpha-mate.inbox/003.msg`, MSG(iso(NOW), 'go on'))
  await clock.advance(2000)
  await clock.advance(FRAME_MS)
  expect(new Set(journal.blits.map((b) => b.key))).toEqual(new Set(['lanes'])) // one Raster: both dots are in the same blit
  expect(grid(journal.blits[0], 1, 0)).toEqual({ ch: '●', fg: BLUE }) // the instruction, down the lane
  expect(grid(journal.blits[0], 2, 2)).toEqual({ ch: '●', fg: GREEN }) // the report, up from the worker line
})

test('/quarterdeck cap and /quarterdeck collapse switch the mode and keep it in the store', async ($, on) => {
  const { journal } = world(on, { now: NOW })
  await $.session.start(START)
  const cap = await $.command.run({ ...COMMAND, args: 'cap' })
  expect(cap.text).toMatch(/cap mode/)
  expect(journal.opened).toBe(0) // a mode switch does not open the pane
  expect((await $.command.run({ ...COMMAND, args: 'collapse' })).text).toMatch(/collapse mode/)
  expect((await $.command.run({ ...COMMAND, args: 'nonsense' })).text).toMatch(/usage/)
})

test('a stored cap mode applies at session start and caps a deck of 4 workers', async ($, on) => {
  const fs = tree()
  for (const n of ['b', 'c', 'd']) {
    fs.set(`${MATE_HOME}/state/${n}-sample.meta`, `window=sess:fm-${n}-sample\nkind=ship\n`)
    fs.set(`${MATE_HOME}/state/${n}-sample.status`, `done [at=${NOW / 1000 - 60}]: ok\n`)
  }
  const { clock } = world(on, { now: NOW, fs, store: { mode: 'cap' } })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  const ui = await $.ui.mount({ ...RENDER, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: '+2 more' })).toBeDefined()
  await ui.unmount()
})

// --- direction, colour, frame count, close mid-flight, quiet deck, burst, layout change ---

const BLUE = 0x87afff
const GREEN = 0x00d75f
const grid = (b: { cells: string; columns?: number }, r: number, c: number) => cell(b.cells, b.columns!, r, c)
const append = (fs: Map<string, string>, path: string, line: string) => fs.set(path, (fs.get(path) ?? '') + line)

test('an instruction flies down its lane in blue, one cell per frame', async ($, on) => {
  const { clock, fs, journal } = await started($, on)
  fs.set(`${ROOT}/state/alpha-mate.inbox/003.msg`, MSG(iso(NOW), 'go on'))
  await clock.advance(2000)
  await clock.advance(FRAME_MS) // frame 1: the dot is on the second cell of the path
  const first = journal.blits[0]
  expect(first.key).toBe('lanes')
  expect(grid(first, 1, 0)).toEqual({ ch: '●', fg: BLUE })
  expect(grid(first, 0, 0).ch).toBe('•') // the trail behind it
  await clock.advance(FRAME_MS)
  expect(grid(journal.blits[1], 1, 1).ch).toBe('●') // round the corner and along the ─ to the ╮
})

test('a worker report flies up from its worker line in green and arrives on the last cell after length-1 frames', async ($, on) => {
  const { clock, fs, journal } = await started($, on)
  append(fs, statusOf('alpha-sample'), `working [at=${NOW / 1000}]: step\n`)
  await clock.advance(2000)
  await clock.advance(FRAME_MS)
  expect(journal.blits[0].key).toBe('lanes')
  expect(grid(journal.blits[0], 2, 2)).toEqual({ ch: '●', fg: GREEN })
  await clock.advance(FRAME_MS)
  expect(grid(journal.blits[1], 1, 2).ch).toBe('●') // the dot is over the ┬; the path has 4 cells and ends right of it after 3 frames
})

test('closing the pane mid-flight stops every blit and timer', async ($, on) => {
  const { clock, fs, journal } = await started($, on)
  append(fs, statusOf('alpha-sample'), `working [at=${NOW / 1000}]: step\n`)
  await clock.advance(2000)
  await clock.advance(FRAME_MS * 2)
  const n = journal.blits.length
  await $.command.run(COMMAND) // toggle: closes at once
  await clock.advance(10_000)
  expect(journal.blits.length).toBe(n)
})

test('an Escape close mid-flight stops the animation within one poll tick', async ($, on) => {
  const { clock, fs, journal, escape } = await started($, on)
  append(fs, statusOf('alpha-sample'), `working [at=${NOW / 1000}]: step\n`)
  await clock.advance(2000)
  await clock.advance(FRAME_MS * 2)
  escape()
  await clock.advance(2100) // the next poll sees the pane gone
  const n = journal.blits.length
  await clock.advance(10_000)
  expect(journal.blits.length).toBe(n)
})

test('a message into a quiet deck opens it and flies', async ($, on) => {
  const { clock, fs, journal } = await started($, on, { now: NOW + 60 * MIN })
  let ui = await $.ui.mount({ ...RENDER, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /alpha-mate ▸ 1 worker · quiet/ })).toBeDefined()
  await ui.unmount()
  append(fs, statusOf('alpha-sample'), `working [at=${(NOW + 60 * MIN) / 1000}]: step\n`)
  await clock.advance(2000)
  await clock.advance(FRAME_MS)
  expect(journal.blits.some((b) => b.key === 'lanes')).toBe(true)
  ui = await $.ui.mount({ ...RENDER, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /alpha-mate ▸/ })).toBeUndefined()
  await ui.unmount()
})

test('a burst of 50 reports on one path makes one flight', async ($, on) => {
  const { clock, fs, journal } = await started($, on)
  for (let i = 0; i < 50; i++) append(fs, statusOf('alpha-sample'), `working [at=${NOW / 1000}]: step ${i}\n`)
  await clock.advance(2000)
  await clock.advance(FRAME_MS * 8)
  expect(journal.blits.length).toBe(7) // one flight: 7 frames until its trail has left
  await clock.advance(3000)
  expect(journal.blits.length).toBe(7) // nothing repaints after the trail has left
})

test('a layout change moves a flight to its hop on the new lanes, and drops it when the hop is not drawn', () => {
  const m = { from: 'w2', to: 'beta-mate', dir: 'up' }
  const a = plan(crew(deckOf('alpha-mate', NOW - MIN, [st('w1')]), deckOf('beta-mate', NOW - MIN, [st('w2')])), { now: NOW })
  const f = Object.assign(makeFlight(flightPath(a, m)!, m), { pos: 1 })
  expect(f.follow(a)).toEqual(f) // same layout: nothing changes
  const reordered = plan(crew(deckOf('beta-mate', NOW - MIN, [st('w2')]), deckOf('alpha-mate', NOW - MIN, [st('w1')])), { now: NOW })
  const moved = f.follow(reordered)!
  expect(moved.cells).toEqual(flightPath(reordered, m)!.cells) // beta-mate is on the first row and the right lane now
  expect(moved.cells).not.toEqual(f.cells)
  expect(moved.pos).toBe(1) // the dot keeps its step
  const third = plan(crew(deckOf('alpha-mate', NOW - MIN, [st('w1')]), deckOf('beta-mate', NOW - MIN, [st('w2')]), deckOf('gamma-mate', NOW - MIN, [])), { now: NOW })
  expect(f.follow(third)!.cells).toEqual(flightPath(third, m)!.cells) // a third lane moves every mate's lane, the flight follows
  const collapsed = plan(crew(deckOf('alpha-mate', NOW - MIN, [st('w1')]), deckOf('beta-mate', NOW - 99 * MIN, [st('w2')])), { now: NOW })
  expect(f.follow(collapsed)).toBeNull() // the worker is not drawn
  const late = Object.assign(makeFlight(flightPath(a, m)!, m), { pos: 99 })
  expect(late.follow(reordered)!.pos).toBe(moved.cells.length - 1 + TRAIL) // a long dot waits at the end of a shorter path
})

test('a crew past the lane cap draws no lanes and no flight path, and a crew at the cap draws them', () => {
  const mates = (n: number) => Array.from({ length: n }, (_, i) => deckOf(`m${i}`, NOW - MIN, [st(`w${i}`)]))
  const at50 = plan(crew(...mates(34)), { now: NOW, cols: 50 })
  expect(at50.gutter).toBe(38)
  expect(at50.lanes).toHaveLength(1 + 34 * 2)
  const over = plan(crew(...mates(35)), { now: NOW, cols: 50 })
  expect(over).toMatchObject({ lanes: [], gutter: 0 })
  expect(over.decks).toHaveLength(35) // every deck still draws its lines
  expect(flightPath(over, { from: 'firstmate', to: 'm0', dir: 'down' })).toBeNull()
  expect(flightPath(over, { from: 'w0', to: 'm0', dir: 'up' })).toBeNull()
  expect(plan(crew(...mates(8)), { now: NOW, cols: 24 }).gutter).toBe(12)
  expect(plan(crew(...mates(9)), { now: NOW, cols: 24 }).gutter).toBe(0)
})
