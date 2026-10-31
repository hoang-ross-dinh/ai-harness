// The second mate report line: the report on a second line like a worker, in the open deck and in cap mode, the row budget, the cut
// with `+N more`, the lane rows and the flights through the report row, and the hover card of a cut report.
import { expect, test } from 'claude-code/testing'
import type { Crew, Message, State, Station } from '../hooks/types.js'
import { flightPath } from '../hooks/view/anim.js'
import { quarterdeck } from '../hooks/view/draw.js'
import { plan } from '../hooks/view/plan.js'
import { treeRows, type Tree } from '../hooks/view/settings-pane.js'
import { MATE_REPORT_INDENT } from '../hooks/view/text.js'
import { width } from '../hooks/view/width.js'
import { NOW } from './helpers/host.ts'
import { textOf, walk } from './helpers/tree.ts'
import { drawTable } from './helpers/ui.ts'

const LONG = 'rebased the branch onto master and reran the three flaky suites with a retry guard, then opened the merge request for the second look'
const station = (id: string, state: State = 'idle', last = ''): Station => ({ id, kind: 'ship', name: id, state, age: '1m', last })
// `counts` workers for each second mate. The mates have the report `mate`, the workers have `worker`, and `waiting` names a waiting worker.
const crewOf = (counts: number[], { mate = 'mate report', worker = 'worker report', waiting = [] as string[], quiet = false } = {}): Crew => ({
  firstmate: station('firstmate', 'working'),
  decks: counts.map((n, i) => ({
    lastAt: quiet ? NOW - 99 * 60000 : NOW,
    mate: { ...station(`mate-${i}`, 'working', mate), kind: 'secondmate' },
    workers: Array.from({ length: n }, (_, j) => station(`w-${i}-${j}`, waiting.includes(`w-${i}-${j}`) ? 'waiting' : 'working', worker)),
  })),
  messages: [],
})
const log = (n: number): Message[] => Array.from({ length: n }, (_, i) => ({ id: 'm' + i, at: NOW - i * 60000, from: 'firstmate', to: 'mate-0', fromRole: 'fm', toRole: 'sm', dir: 'down', text: 'steer ' + i }))
const asTree = (drawn: unknown) => drawn as Tree
const draw = (crew: Crew, rows: number | undefined, over: Record<string, unknown> = {}) => asTree(quarterdeck(drawTable, { crew, log: log(3), now: NOW, mode: 'collapse', cols: 50, rows, box: 5, ...over }))
const isBox = (n: Tree | string | undefined): n is Tree => typeof n === 'object' && n.type === 'Box'
// The rows of the pane, top down: a card takes no row, the decks block gives the rows of its text column.
const screen = (tree: Tree): string[] => tree.children!.flatMap((c) => (isBox(c) && c.props.position === 'absolute' ? [] : isBox(c) && c.props.flexDirection === 'row' ? c.children!.flatMap((col) => (isBox(col) ? col.children!.map(textOf) : [])) : [textOf(c)]))
const rule = (s: string[]) => s.findIndex((l) => l.startsWith('── messages'))
const cards = (tree: Tree) => walk(tree).filter((n) => n.type === 'Box' && n.props.position === 'absolute')
const hoverScopes = (tree: Tree) => walk(tree).flatMap((n) => (n.props?.hover?.scope ? [n.props.hover.scope as string] : []))
const laneRows = (tree: Tree) => walk(tree).find((n) => n.type === 'Raster')?.props.rows as number | undefined
const decksColumn = (tree: Tree) => walk(tree).find((n) => n.type === 'Box' && n.props.flexGrow === 1)?.children?.length ?? 0

// --- the line ---

test('a second mate with a report has its name line with the mark, the name and the age, and the report on the line under it, indented under the name', () => {
  const s = screen(draw(crewOf([1]), undefined))
  const i = s.findIndex((l) => l.startsWith('● mate-0'))
  expect(s[i]).toBe('● mate-0  1m') // no report on the first line
  expect(s[i + 1]).toBe('  mate report') // two columns: the name starts at column 2
  expect(s[i + 2]).toBe(' ● w-0-0  1m') // the worker line follows, one column in
  expect(s[i + 3]).toBe('   worker report') // a worker report is indented one column more
  expect(MATE_REPORT_INDENT).toBe('  ')
})

test('a mate with no report, or a blank one, has one line and takes one row', () => {
  for (const mate of ['', '   ', '\n\t']) {
    const s = screen(draw(crewOf([1], { mate }), undefined))
    const i = s.findIndex((l) => l.startsWith('● mate-0'))
    expect(s[i]).toBe('● mate-0  1m')
    expect(s[i + 1]).toBe(' ● w-0-0  1m')
    expect(cards(draw(crewOf([1], { mate }), undefined))).toEqual([])
  }
})

test('the report line is cut by display width with an ellipsis at 24, 50 and 100 columns, and fits the text column', () => {
  for (const cols of [24, 50, 100]) {
    const crew = crewOf([1, 0], { mate: LONG })
    const gutter = plan(crew, { now: NOW, cols }).gutter
    const s = screen(draw(crew, undefined, { cols }))
    const line = s.find((l) => /^ {2}rebased/.test(l))!
    expect(width(line)).toBeLessThanOrEqual(cols - gutter)
    expect(line.endsWith('…') || line.trim() === LONG).toBe(true)
    expect(width(line) === cols - gutter || !line.endsWith('…')).toBe(true) // it fills the column when it cuts
  }
  expect(screen(draw(crewOf([0], { mate: LONG }), undefined, { cols: 200 })).find((l) => /^ {2}rebased/.test(l))).toBe('  ' + LONG) // a wide pane shows it whole
})

test('a report of CJK and emoji text is cut by display width, two columns for a wide mark', () => {
  for (const text of ['日本語のレポート'.repeat(8), '🚀'.repeat(60), 'a🚀日'.repeat(30)]) for (const cols of [24, 50]) {
    const crew = crewOf([0], { mate: text })
    const gutter = plan(crew, { now: NOW, cols }).gutter
    const line = screen(draw(crew, undefined, { cols })).find((l) => l.startsWith('  ') && !l.startsWith('   '))!
    expect(width(line)).toBeLessThanOrEqual(cols - gutter)
    expect(line.endsWith('…')).toBe(true)
  }
})

test('the firstmate line keeps its report at the end of its line and takes one row', () => {
  const crew = crewOf([0])
  crew.firstmate.last = 'standing by'
  const s = screen(draw(crew, undefined))
  expect(s[1]).toBe('⎈ firstmate  1m  standing by')
  expect(s.slice(2, 5).every((l) => l.trim() === '')).toBe(true) // the 3 rows of the fan-out, not a report line
})

test('a collapsed deck shows its summary line only, with no report line, and opens with the report line when a message is recent', () => {
  const s = screen(draw(crewOf([2, 2], { quiet: true }), undefined))
  expect(s.filter((l) => /▸/.test(l))).toEqual(['mate-0 ▸ 2 workers · quiet 1h', 'mate-1 ▸ 2 workers · quiet 1h'])
  expect(s.some((l) => /mate report/.test(l))).toBe(false)
  expect(screen(draw(crewOf([2]), undefined)).some((l) => /mate report/.test(l))).toBe(true)
})

test('cap mode draws the mate report line, then 2 workers with their report lines and `+2 more`', () => {
  const s = screen(draw(crewOf([4], { quiet: true }), undefined, { mode: 'cap' }))
  const i = s.findIndex((l) => l.startsWith('● mate-0'))
  expect(s.slice(i, i + 7)).toEqual(['● mate-0  1m', '  mate report', ' ● w-0-0  1m', '   worker report', ' ● w-0-1  1m', '   worker report', ' +2 more'])
})

test('a remote deck shows its text as the report line under the mark and the name', () => {
  const crew = crewOf([0])
  crew.decks[0]!.mate.last = 'remote, not shown'
  crew.decks[0]!.remote = true
  const s = screen(draw(crew, undefined))
  const i = s.findIndex((l) => l.startsWith('● mate-0'))
  expect(s.slice(i, i + 2)).toEqual(['● mate-0  1m', '  remote, not shown'])
})

// --- the rows: the dock arithmetic, the cut and the lanes ---

const HEIGHTS = [10, 16, 24, 40]
const WIDTHS = [24, 50, 100]

test('a mate with a report takes 2 rows: the pane is as tall as the host gives it and the box stays on the bottom rows, at 4 heights and 3 widths', () => {
  for (const cols of WIDTHS) for (const rows of HEIGHTS) {
    const tree = draw(crewOf([2, 2, 2]), rows, { cols })
    expect(treeRows(tree)).toBe(Math.max(rows, 7))
    const s = screen(tree)
    expect(rule(s)).toBe(rows - 6)
    for (const l of s) expect(width(l)).toBeLessThanOrEqual(cols)
  }
})

test('one blank row less sits above the box for a mate with a report than for a mate with none', () => {
  const blanks = (mate: string) => {
    const s = screen(draw(crewOf([1], { mate }), 40))
    return s.slice(2, rule(s)).filter((l) => l.trim() === '').length
  }
  expect(blanks('') - blanks('mate report')).toBe(1)
})

test('the lane rows equal the drawn rows at every height and width, with mate reports, in the open, cap and cut forms', () => {
  for (const counts of [[0], [1], [2, 0], [2, 3, 1], [3, 3, 3, 3]]) for (const mode of ['collapse', 'cap'] as const) for (const cols of WIDTHS) for (const rows of [undefined, ...HEIGHTS]) {
    const tree = draw(crewOf(counts), rows, { cols, mode })
    const lanes = laneRows(tree)
    if (lanes === undefined) continue // no lanes
    const p = plan(crewOf(counts), { now: NOW, cols, mode, rows, box: 5 })
    expect([counts, mode, cols, rows, lanes]).toEqual([counts, mode, cols, rows, p.lanes.length])
    const text = walk(tree).find((n) => n.type === 'Box' && n.props.flexGrow === 1)!.children!
    expect(text.length).toBe(lanes) // the fan-out row, then one text row for each lane row: the `+N more` line included
  }
})

test('a collapsed deck above an open deck takes one lane row and no spacer row, and the later deck and its flights follow', () => {
  const crew = crewOf([1, 1])
  crew.decks[0]!.lastAt = NOW - 99 * 60000 // quiet: one summary line
  const p = plan(crew, { now: NOW, cols: 50 })
  expect(p.decks.map((d) => d.collapsed)).toEqual([true, false])
  expect(p.decks.map((d) => d.mateRow)).toEqual([3, 4])
  const tree = draw(crew, undefined)
  expect(p.lanes.length).toBe(decksColumn(tree)) // the 3 fan-out rows, the summary line, then the 4 rows of the open deck
  expect(laneRows(tree)).toBe(p.lanes.length)
  expect(flightPath(p, { from: 'mate-1', to: 'w-1-0', dir: 'down' })!.cells.at(-1)![0]).toBe(6) // under the mate line (4) and its report line (5)
})

test('the cut test of a mate report uses the indent of 2: a report of width cols - gutter - 2 fits and has no card, one column more is cut and has one', () => {
  for (const cols of [24, 50]) {
    const gutter = plan(crewOf([0]), { now: NOW, cols }).gutter
    const room = cols - gutter - MATE_REPORT_INDENT.length
    const fits = draw(crewOf([0], { mate: 'x'.repeat(room) }), undefined, { cols, log: [] })
    expect(screen(fits).some((l) => l === '  ' + 'x'.repeat(room))).toBe(true)
    expect(cards(fits)).toEqual([])
    const cut = draw(crewOf([0], { mate: 'x'.repeat(room + 1) }), undefined, { cols, log: [] })
    expect(screen(cut).some((l) => l.endsWith('…'))).toBe(true)
    expect(cards(cut)).toHaveLength(1)
  }
})

test('a mate unit is cut whole with its report line, and the count of `+N more` counts agents, not rows', () => {
  // 11 rows, box 5 (6 rows): the map has 5 rows: the header, the firstmate line (the fan-out rows gave way), then room for 2 rows and the `+N more` line
  const s = screen(draw(crewOf([2, 2]), 11))
  expect(s[2]).toBe('● mate-0  1m')
  expect(s[3]).toBe('  mate report')
  expect(s[4]).toMatch(/^ \+5 more$/) // 2 workers of mate-0, mate-1 and its 2 workers: 5 agents
  expect(rule(s)).toBe(5) // no blank row is left
  // 10 rows: room for 1 row, so the mate and its report line (2 rows) do not fit: the whole map is dropped into the line
  const t = screen(draw(crewOf([2, 2]), 10))
  expect(t.find((l) => /more/.test(l))).toBe(' +6 more') // 2 mates and 4 workers
  expect(t.slice(0, rule(t)).some((l) => /mate-0/.test(l))).toBe(false)
})

test('a hidden waiting agent shows its diamond on the `+N more` line, with mate reports in the map', () => {
  for (const cols of [50, 100]) for (const rows of [10, 16, 24]) {
    const line = screen(draw(crewOf([3, 3, 3, 3], { waiting: ['w-3-2'] }), rows, { cols })).find((l) => /more/.test(l))
    expect(line).toMatch(/^ \+\d+ more, 1 ◆$/)
  }
})

test('the 7-row floor holds: the header, the firstmate line, the `+N more` line and a box of 3 message rows and the rule', () => {
  for (const rows of [4, 5, 6, 7]) {
    const s = screen(draw(crewOf([1, 1]), rows))
    expect(s).toHaveLength(7)
    expect(s[2]).toMatch(/^ \+4 more/)
    expect(rule(s)).toBe(3)
  }
})

test('the lane gutter draws the junction through the report row of a mate, and a blank when the mate has no worker', () => {
  const p = plan(crewOf([2, 0]), { now: NOW })
  expect(p.lanes).toEqual(['││    ', '││    ', '││    ', '│╰─┬─ ', '│  │  ', '│  ├─ ', '│  │  ', '│  └─ ', '│     ', '╰──── ', '      '])
  expect(p.decks.map((d) => d.mateRow)).toEqual([3, 9])
  const two = plan(crewOf([0]), { now: NOW })
  expect(two.lanes).toEqual(['│    ', '│    ', '│    ', '╰─── ', '     '])
})

test('a mate with a worker and no report draws no spacer row', () => {
  expect(plan(crewOf([1], { mate: '' }), { now: NOW }).lanes).toEqual(['│    ', '│    ', '│    ', '╰─┬─ ', '  └─ ', '     '])
})

// --- the flights ---

const adjacent = (a: readonly number[], b: readonly number[]) => Math.abs(a[0]! - b[0]!) + Math.abs(a[1]! - b[1]!) === 1

test('a flight to a worker crosses the report row of its mate one cell at a time, and a flight to the mate ends on its first line', () => {
  const p = plan(crewOf([2, 1]), { now: NOW })
  const down = flightPath(p, { from: 'mate-0', to: 'w-0-1', dir: 'down' })!
  expect(down.cells).toEqual([[3, 4], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3], [7, 4]]) // the stub, the junction, the report row of the mate, the first worker with its report row, the second worker
  for (let i = 1; i < down.cells.length; i++) expect(adjacent(down.cells[i - 1]!, down.cells[i]!)).toBe(true)
  const up = flightPath(p, { from: 'w-0-1', to: 'mate-0', dir: 'up' })!
  expect(up.cells).toEqual([...down.cells].reverse())
  const toMate = flightPath(p, { from: 'firstmate', to: 'mate-0', dir: 'down' })!
  expect(toMate.cells.at(-1)).toEqual([3, 4]) // beside the mark on the first line of the mate
  expect(toMate.cells.at(-2)).toEqual([3, 3])
  const fromMate = flightPath(p, { from: 'mate-1', to: 'firstmate', dir: 'up' })!
  expect(fromMate.cells[0]).toEqual([p.decks[1]!.mateRow, 4])
})

test('a flight to a worker of the second deck is drawn on the rows of the report lines above it', () => {
  const p = plan(crewOf([1, 1]), { now: NOW })
  const path = flightPath(p, { from: 'mate-1', to: 'w-1-0', dir: 'down' })!
  expect(path.cells.every(([r]) => r >= p.decks[1]!.mateRow!)).toBe(true)
  expect(path.cells.at(-1)![0]).toBe(p.decks[1]!.mateRow! + 2) // the worker line: under the mate line and its report line
})

// --- the hover card ---

test('a cut mate report gets a card in the hover group of its report line, drawn last, under the line, at the column of the report text', () => {
  const crew = crewOf([1], { mate: LONG, worker: 'short' })
  const tree = draw(crew, 40)
  const [card, ...rest] = cards(tree)
  expect(rest).toEqual([]) // only the mate report is cut
  expect(card!.props.display).toBe('none')
  expect(card!.props.hover).toMatchObject({ display: 'flex' })
  expect(tree.children!.at(-1)).toBe(card)
  expect(textOf(card!).replace(/\s+/g, ' ').trim()).toBe(LONG)
  const s = screen(tree)
  const line = s.findIndex((l) => /^ {2}rebased/.test(l))
  expect(card!.props.top).toBe(line + 1)
  const gutter = plan(crew, { now: NOW, cols: 50 }).gutter
  expect(card!.props.left + 1).toBe(gutter + MATE_REPORT_INDENT.length) // the blank column of the card, then the report text
  const scopes = hoverScopes(tree)
  expect(scopes).toHaveLength(2) // the report row and its card
  expect(new Set(scopes).size).toBe(1)
  expect(scopes[0]).toBe('tip-st-0-0') // line 0 of deck 0
  expect(treeRows(tree)).toBe(40) // a card takes no row
})

test('a whole mate report gets no card, and the cards of a mate and a worker are in two hover groups', () => {
  expect(cards(draw(crewOf([1]), 40))).toEqual([])
  expect(hoverScopes(draw(crewOf([1]), 40))).toEqual([])
  const both = draw(crewOf([1], { mate: LONG, worker: LONG }), 40)
  expect(cards(both)).toHaveLength(2)
  expect(new Set(hoverScopes(both)).size).toBe(2)
  expect(cards(both).map((c) => c.props.top)).toEqual([...cards(both).map((c) => c.props.top)].sort((a, b) => a - b))
})

test('a mate report card that does not fit under its line goes over it, and a card never covers the header or the firstmate line', () => {
  const crew = crewOf([0, 0, 0, 0], { mate: 'short' })
  crew.decks[3]!.mate.last = LONG + ' ' + LONG
  const tree = draw(crew, 16, { cols: 24, box: 3 }) // the cut report is the last map row, over a box of 4 rows
  const s = screen(tree)
  const line = s.findIndex((l) => /^ {2}rebased/.test(l))
  const [card] = cards(tree)
  const n = (card!.children as unknown[]).length
  expect(line).toBeGreaterThan(1)
  expect(n).toBe(6) // too tall for the 5 rows under the line
  expect(card!.props.top + n).toBe(line) // so it ends on the row above the line
  for (const cols of WIDTHS) for (const rows of [7, 8, 10, 12, 16, 24, 40]) for (const box of [3, 5, 15]) {
    const t = draw(crewOf([1, 2, 0], { mate: LONG, worker: LONG }), rows, { cols, box })
    const total = screen(t).length
    for (const card of cards(t)) {
      const n = (card.children as unknown[]).length
      expect(card.props.top).toBeGreaterThanOrEqual(2)
      expect(card.props.top + n).toBeLessThanOrEqual(total)
    }
  }
})

test('the card is kept only for a mate that the cut draws', () => {
  const crew = crewOf([1, 1, 1, 1], { mate: LONG, worker: 'short' })
  const short = draw(crew, 12)
  const drawn = screen(short).filter((l) => /^ {2}rebased/.test(l)).length
  expect(drawn).toBeGreaterThan(0)
  expect(cards(short)).toHaveLength(drawn)
})
