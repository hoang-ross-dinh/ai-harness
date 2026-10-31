// The gap between the firstmate line and the first second mate line: 3 blank rows with the lanes running through them, a gap that gives way
// (3, 2, 1, 0) before the cut drops a mate line, and no gap with no second mate.
import { expect, test } from 'claude-code/testing'
import type { Crew, Message, State, Station } from '../hooks/types.js'
import { flightPath } from '../hooks/view/anim.js'
import { quarterdeck } from '../hooks/view/draw.js'
import { MATE_GAP } from '../hooks/view/lanes.js'
import { plan } from '../hooks/view/plan.js'
import type { Tree } from '../hooks/view/settings-pane.js'
import { NOW } from './helpers/host.ts'
import { textOf, walk } from './helpers/tree.ts'
import { drawTable } from './helpers/ui.ts'

const station = (id: string, state: State = 'idle', last = ''): Station => ({ id, kind: 'ship', name: id, state, age: '1m', last })
// `counts` workers for each second mate. The mates and the workers have a report, so a mate and a worker take two rows each.
const crewOf = (counts: number[]): Crew => ({
  firstmate: station('firstmate', 'working'),
  decks: counts.map((n, i) => ({
    lastAt: NOW,
    mate: { ...station(`mate-${i}`, 'working', 'mate report'), kind: 'secondmate' },
    workers: Array.from({ length: n }, (_, j) => station(`w-${i}-${j}`, 'working', 'worker report')),
  })),
  messages: [],
})
const log: Message[] = [{ id: 'm0', at: NOW, from: 'firstmate', to: 'mate-0', fromRole: 'fm', toRole: 'sm', dir: 'down', text: 'steer' }]
const draw = (crew: Crew, rows: number | undefined, over: Record<string, unknown> = {}) => quarterdeck(drawTable, { crew, log, now: NOW, mode: 'collapse', cols: 50, rows, box: 5, ...over }) as unknown as Tree
const isBox = (n: Tree | string | undefined): n is Tree => typeof n === 'object' && n.type === 'Box'
const screen = (tree: Tree): string[] => tree.children!.flatMap((c) => (isBox(c) && c.props.position === 'absolute' ? [] : isBox(c) && c.props.flexDirection === 'row' ? c.children!.flatMap((col) => (isBox(col) ? col.children!.map(textOf) : [])) : [textOf(c)]))
const blanksAfterFirstmate = (s: string[]) => s.slice(2).findIndex((l) => l.trim() !== '') // the blank rows between the firstmate line and the line under it

test('the gap is 3 blank rows between the firstmate line and the first second mate line', () => {
  expect(MATE_GAP).toBe(3)
  const s = screen(draw(crewOf([1, 1]), undefined))
  expect(s[1]).toMatch(/^⎈ firstmate/)
  expect(s.slice(2, 5).every((l) => l.trim() === '')).toBe(true)
  expect(s[5]).toMatch(/^● mate-0/)
  expect(blanksAfterFirstmate(s)).toBe(3)
  expect(plan(crewOf([1, 1]), { now: NOW }).gap).toBe(3)
})

test('the lane lines stay connected across the 3 rows', () => {
  const p = plan(crewOf([1, 1]), { now: NOW })
  expect(p.lanes.slice(0, 3)).toEqual(['││    ', '││    ', '││    ']) // every lane runs through the 3 rows
  expect(p.lanes[3]).toBe('│╰─┬─ ') // the first mate takes the lane next to the junction
  p.decks.forEach((d, i) => {
    const c = 1 - i
    for (let r = 0; r < d.mateRow!; r++) expect([...p.lanes[r]!][c]).toBe('│') // no row of the lane is blank above its mate
  })
  const raster = walk(draw(crewOf([1, 1]), undefined)).find((n) => n.type === 'Raster')!
  expect(raster.props.rows).toBe(p.lanes.length) // one lane row for each drawn row, the 3 blank rows included
  expect(p.lanes).toHaveLength(MATE_GAP + 2 * 4)
})

test('the pane that is too short for 3 rows reduces the gap before it cuts a mate line', () => {
  // One mate with one worker: the map is the header, the firstmate line, the gap and 4 rows (a mate and a worker with a report each).
  // The box of 5 takes 6 rows, so a pane of 15 rows has room for the gap of 3, and each row less takes one row of the gap.
  for (const [rows, gap] of [[15, 3], [14, 2], [13, 1], [12, 0]] as const) {
    const crew = crewOf([1])
    const s = screen(draw(crew, rows))
    expect(blanksAfterFirstmate(s)).toBe(gap)
    expect(plan(crew, { now: NOW, rows, box: 5 }).gap).toBe(gap)
    expect(s.some((l) => /more/.test(l))).toBe(false) // nothing is cut
    expect(s.some((l) => /^ ● w-0-0/.test(l))).toBe(true) // the worker is drawn
    expect(s).toHaveLength(rows)
  }
  const cut = plan(crewOf([1]), { now: NOW, rows: 11, box: 5 }) // no room for the whole map even with no gap: now a unit is dropped
  expect(cut.gap).toBe(0)
  expect(cut.more).not.toBeNull()
})

test('a mate line is cut only when the gap is already 0, and a gap that gave way leaves no blank row above the box when nothing is cut', () => {
  for (const counts of [[1], [1, 1], [2, 2, 2]]) for (let rows = 8; rows <= 40; rows++) {
    const p = plan(crewOf(counts), { now: NOW, rows, box: 5 })
    if (p.more) expect(p.gap).toBe(0)
    if (p.gap < MATE_GAP && !p.more) expect(p.dock.blanks).toBe(0)
    expect(p.lanes.length).toBe(p.lanes.length ? p.gap + p.decks.reduce((sum, d) => sum + d.lines.length + d.lines.filter((l) => l.kind !== 'more' && l.a.last).length, 0) + (p.more ? 1 : 0) : 0)
  }
})

test('no second mate shown draws no gap', () => {
  const none = crewOf([])
  const s = screen(draw(none, undefined))
  expect(s[2]).toMatch(/^── messages/) // the box follows the firstmate line at once
  expect(plan(none, { now: NOW }).gap).toBe(0)
  expect(plan(none, { now: NOW }).lanes).toEqual([])
  const many = plan(crewOf(Array(40).fill(0)), { now: NOW, cols: 50 }) // more mates than the lanes keep: no lanes, so no gap
  expect(many.gutter).toBe(0)
  expect(many.gap).toBe(0)
  const bare = plan(crewOf([1]), { now: NOW, rows: 9, box: 5 }) // the header, the firstmate line and the `+N more` line only
  expect(bare.gutter).toBe(0)
  expect(bare.gap).toBe(0)
})

test('a flight from the firstmate walks the lane of a cut map, whose gap is 0, from row 0 to the stub of its mate', () => {
  const p = plan(crewOf([2, 2, 2, 2]), { now: NOW, rows: 12, box: 5 })
  expect(p.gap).toBe(0)
  expect(p.more).not.toBeNull()
  expect(p.decks[0]!.mateRow).toBe(0) // the first mate line is the first row of the lanes
  const path = flightPath(p, { from: 'firstmate', to: 'mate-0', dir: 'down' })!
  expect(path.cells.at(-1)).toEqual([0, p.gutter - 2]) // the ─ right of the ┬
  expect(path.cells[0]![0]).toBe(0) // it starts on row 0
  path.cells.slice(1).forEach((c, i) => expect(Math.abs(c[0] - path.cells[i]![0]) + Math.abs(c[1] - path.cells[i]![1])).toBe(1)) // one cell per step
  expect(flightPath(p, { from: 'firstmate', to: 'mate-3', dir: 'down' })).toBeNull() // a hidden mate has no flight
})
