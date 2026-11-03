// The bottom dock: the messages box at a fixed height on the bottom rows, the map cut with a `+N more` line, the Box setting
// and the worker report line. Pure drawings at several heights and widths, then the Box setting through the mod.
import { expect, test } from 'claude-code/testing'
import type { Crew, Message, State, Station } from '../hooks/types.js'
import { BOX_MAX, BOX_MIN, BOX_NAMES, DEFAULT_BOX, boxName, boxRows } from '../hooks/model/box.js'
import { FRAME_MS, flightPath } from '../hooks/view/anim.js'
import { INLINE_ROWS } from '../hooks/app/panes.js'
import { MAP_MIN, dockLayout, dockRows } from '../hooks/view/dock.js'
import { quarterdeck } from '../hooks/view/draw.js'
import { plan } from '../hooks/view/plan.js'
import { PICKER_ROWS, SETTINGS_PANE, settingsPane, treeRows, type Tree } from '../hooks/view/settings-pane.js'
import { PRESETS } from '../hooks/view/theme.js'
import { width } from '../hooks/view/width.js'
import { COMMAND, MATE_HOME, MSG, NOW, RENDER, ROOT, START, iso, started, tree, world } from './helpers/host.ts'
import { textOf, walk } from './helpers/tree.ts'
import { buttonTable, drawTable } from './helpers/ui.ts'

const station = (id: string, state: State = 'idle', last = 'report of ' + id): Station => ({ id, kind: 'ship', name: id, state, age: '1m', last })
// `counts` workers for each second mate, every worker with a report. `waiting` names the workers that wait. The mates have a report
// only when `mateReport` says so (the tests of the map rows count one line for a mate).
const crewOf = (counts: number[], waiting: string[] = [], mateReport = ''): Crew => ({
  firstmate: station('firstmate', 'working', ''),
  decks: counts.map((n, i) => ({
    lastAt: NOW,
    mate: { ...station(`mate-${i}`, 'working', mateReport), kind: 'secondmate' },
    workers: Array.from({ length: n }, (_, j) => station(`w-${i}-${j}`, waiting.includes(`w-${i}-${j}`) ? 'waiting' : 'working')),
  })),
  messages: [],
})
const log = (n: number): Message[] => Array.from({ length: n }, (_, i) => ({ id: 'm' + i, at: NOW - i * 60000, from: 'firstmate', to: 'mate-0', fromRole: 'fm', toRole: 'sm', dir: 'down', text: 'steer ' + i }))
const asTree = (drawn: unknown) => drawn as Tree // the element tables return host elements, whose shape the tests read
const draw = (crew: Crew, rows: number | undefined, over: Record<string, unknown> = {}) => asTree(quarterdeck(drawTable, { crew, log: log(3), now: NOW, mode: 'collapse', cols: 50, rows, box: 5, ...over }))
// The text of each row of the pane, top down: a Text is a row, the decks block is the rows of its text column, a card takes no row.
const isBox = (n: Tree | string | undefined): n is Tree => typeof n === 'object' && n.type === 'Box'
const screen = (tree: Tree): string[] => tree.children!.flatMap((c) => (isBox(c) && c.props.position === 'absolute' ? [] : isBox(c) && c.props.flexDirection === 'row' ? c.children!.flatMap((col) => (isBox(col) ? col.children!.map(textOf) : [])) : [textOf(c)]))
const rule = (s: string[]) => s.findIndex((l) => l.startsWith('── messages'))

// --- the Box setting, pure ---

test('the box has 3 to 15 message rows, 5 by default, the pane offers 8 of the values and a stored value in the range is used', () => {
  expect([BOX_MIN, BOX_MAX, DEFAULT_BOX]).toEqual([3, 15, '5'])
  expect(BOX_NAMES).toEqual(['3', '4', '5', '6', '8', '10', '12', '15'])
  for (const n of [3, 7, 9, 11, 13, 14, 15]) expect([boxName(n), boxRows(String(n))]).toEqual([String(n), n]) // also a value the row does not offer
  for (const bad of ['2', '16', '0', '-4', '5.5', '1e1', ' ', 'five', '', undefined, null, NaN, '020', '003x']) {
    expect(boxName(bad)).toBeNull()
    expect(boxRows(bad)).toBe(5)
  }
  expect(boxName(' 8 ')).toBe('8')
})

test('dockLayout gives the box its rows first (N message rows and the rule), then the map, and shrinks the box toward 3 message rows only when the map cannot keep its 3', () => {
  expect(MAP_MIN).toBe(3)
  expect(dockLayout(40, 5, 9)).toEqual({ box: 6, budget: 34, blanks: 25, cut: false }) // 5 message rows and the rule
  expect(dockLayout(15, 5, 9)).toEqual({ box: 6, budget: 9, blanks: 0, cut: false }) // exactly full
  expect(dockLayout(14, 5, 9)).toEqual({ box: 6, budget: 8, blanks: 0, cut: true })
  expect(dockLayout(9, 5, 9)).toEqual({ box: 6, budget: 3, blanks: 0, cut: true }) // the map keeps header, firstmate line and `+N more`
  expect(dockLayout(8, 5, 9)).toEqual({ box: 5, budget: 3, blanks: 0, cut: true }) // the box shrinks
  expect(dockLayout(7, 5, 9)).toEqual({ box: 4, budget: 3, blanks: 0, cut: true })
  expect(dockLayout(4, 5, 9).box).toBe(4) // never below 3 message rows and the rule
  expect(dockLayout(40, 15, 9).box).toBe(16)
  expect(dockLayout(undefined, 5, 9)).toEqual({ box: 6, budget: 9, blanks: 0, cut: false }) // no row count: no dock
})

// --- the drawing at heights and widths ---

const HEIGHTS = [10, 16, 24, 40]
const WIDTHS = [50, 100]

test('the pane is as tall as the host gives it and the box is on the bottom rows, at 4 heights and 2 widths', () => {
  for (const cols of WIDTHS) for (const rows of HEIGHTS) {
    const tree = draw(crewOf([3, 3, 3, 3]), rows, { cols })
    expect(treeRows(tree)).toBe(rows)
    const s = screen(tree)
    expect(rule(s)).toBe(rows - 6) // the rule is the first row of a box of 6 rows
    const box = s.slice(rule(s) + 1)
    expect(box).toHaveLength(5) // the 5 message rows under the rule
    expect(box.map((l) => /steer/.test(l))).toEqual([true, true, true, false, false]) // 3 messages and 2 blank rows
    for (const l of s) expect(width(l)).toBeLessThanOrEqual(cols)
  }
})

test('with room to spare, blank rows sit between the map and the box, and the box does not move when agents come and go', () => {
  const at = (counts: number[]) => rule(screen(draw(crewOf(counts), 40)))
  expect(at([1])).toBe(34)
  expect(at([1, 2])).toBe(34)
  expect(at([3, 3, 3])).toBe(34)
  const s = screen(draw(crewOf([1]), 40, { log: log(5) }))
  expect([s[0]!.slice(0, 1), s[1]!.slice(0, 1)]).toEqual(['⎈', '⎈']) // the title row and the firstmate line
  expect(s.filter((l) => l.trim() === '').length).toBe(3 + 26) // the 3 fan-out rows and the 26 blank rows: 40 less the map (8) and the box (6)
  const blank = s.flatMap((l, i) => (l.trim() === '' && (i < 2 || i > 4) ? [i] : []))
  expect(blank).toEqual(Array.from({ length: 26 }, (_, i) => rule(s) - 26 + i)) // one block of blank rows, right above the rule: the map is at the top
})

test('a card of a cut line is no row of the screen', () => {
  const cut = log(3).map((m) => ({ ...m, text: 'long text '.repeat(20) }))
  expect(walk(draw(crewOf([1]), 40, { log: cut })).some((n) => n.props?.position === 'absolute')).toBe(true) // the cards are drawn
  expect(screen(draw(crewOf([1]), 40, { log: cut }))).toHaveLength(40)
})

test('with no row count the pane draws the whole map and a box of N rows, with no blank row', () => {
  const tree = draw(crewOf([3, 3, 3, 3]), undefined)
  const s = screen(tree)
  expect(s.filter((l) => l.trim() === '').length).toBe(5) // the 3 fan-out rows, and the 2 blank rows of the box (3 messages in 5 rows)
  expect(s.length - rule(s)).toBe(6)
  expect(s.some((l) => /more/.test(l))).toBe(false)
})

test('the map is cut first: the box keeps its rows and a `+N more` line stands in the place of the dropped lines', () => {
  for (const rows of [10, 16, 24]) {
    const s = screen(draw(crewOf([3, 3, 3, 3]), rows))
    const more = s.findIndex((l) => /^ \+\d+ more/.test(l))
    expect(more).toBeGreaterThan(1)
    expect(s[rule(s) - 1]!.startsWith(' +') || s[rule(s) - 1]!.trim() === '').toBe(true) // the line is above the box, then at most blank rows
    const shown = s.slice(2, more).filter((l) => /^ ?[●○◆✖] /.test(l)).length // station lines above the cut
    const hidden = Number(/^ \+(\d+) more/.exec(s[more]!)![1])
    expect(shown + hidden).toBe(4 + 12) // every agent is in the map or in the count
  }
  expect(screen(draw(crewOf([3, 3, 3, 3]), 40)).some((l) => /more/.test(l))).toBe(false) // it fits at 40
})

test('a waiting agent is never out of sight: the line of the cut map carries its diamond at widths 50 and 100 and heights 10, 16, 24 and 40', () => {
  for (const cols of WIDTHS) for (const rows of HEIGHTS) {
    const line = screen(draw(crewOf([3, 3, 3, 3], ['w-3-2']), rows, { cols })).find((l) => /more/.test(l))
    if (rows === 40) expect(line).toBeUndefined() // everything fits
    else expect(line).toMatch(/^ \+\d+ more, 1 ◆$/)
  }
})

test('a hidden agent that waits shows `, W ◆` on the line, and no waiting agent shows no diamond', () => {
  const tall = crewOf([3, 3, 3, 3], ['w-3-2']) // the last worker of the last deck waits
  const s = screen(draw(tall, 16))
  expect(s.find((l) => /more/.test(l))).toMatch(/^ \+\d+ more, 1 ◆$/)
  const two = screen(draw(crewOf([3, 3, 3, 3], ['w-3-2', 'w-3-1']), 16)).find((l) => /more/.test(l))
  expect(two).toMatch(/^ \+\d+ more, 2 ◆$/)
  expect(screen(draw(crewOf([3, 3, 3, 3]), 16)).find((l) => /more/.test(l))).toMatch(/^ \+\d+ more$/)
  // the diamond is drawn in the waiting colour
  const line = walk(draw(tall, 16, { theme: PRESETS.default })).find((n) => n.type === 'Text' && n.props?.key === 'more')!
  expect(walk(line).find((n) => n.type === 'Text' && textOf(n) === '◆')!.props.color).toBe('yellow')
  // a waiting agent that is drawn is not counted
  expect(screen(draw(crewOf([3, 3, 3, 3], ['w-0-0']), 16)).find((l) => /more/.test(l))).toMatch(/^ \+\d+ more$/)
})

test('the `+N more` line of a hidden waiting agent fits 12, 16, 20 and 24 columns, keeps its diamond and its indent', () => {
  for (const cols of [12, 16, 20, 24]) {
    const line = screen(draw(crewOf([3, 3, 3, 3, 3, 3, 3, 3], ['w-7-2']), 12, { cols })).find((l) => /◆/.test(l))!
    expect(line).toBeDefined()
    expect(line.startsWith(' +')).toBe(true) // one column in
    expect(width(line)).toBeLessThanOrEqual(cols === 24 ? 12 : cols) // only at 24 columns do 8 mates keep their lanes (a gutter of 12); below it the lanes are dropped
  }
})

test('at 24 columns the `+N more` line cuts its count and never its diamond (8 mates, one hidden waiting agent)', () => {
  const crew = crewOf([3, 3, 3, 3, 3, 3, 3, 3], ['w-7-2'])
  const s = screen(draw(crew, 12, { cols: 24 }))
  const line = s.find((l) => /more|◆/.test(l))!
  expect(line).toContain('◆')
  expect(width(line)).toBeLessThanOrEqual(24 - 12) // the gutter of 8 mates is 12 columns
  const wide = screen(draw(crewOf([3, 3, 3, 3, 3, 3, 3, 3], ['w-7-2']), 12, { cols: 50 })).find((l) => /more/.test(l))!
  expect(wide).toMatch(/^ \+\d+ more, 1 ◆$/) // the room of 50 columns keeps the count
})

test('the lanes have one row per drawn line at every height, also when the cut hides lines of a deck and no whole deck', () => {
  for (const counts of [[1, 3], [3, 3], [2, 2, 2, 2], [3, 3, 3, 3, 3]]) {
    for (const rows of HEIGHTS) {
      const decks = draw(crewOf(counts), rows).children!.find(isBox)
      if (!decks) continue
      const raster = decks.children!.find((c): c is Tree => typeof c === 'object' && c.type === 'Raster')
      if (!raster) continue // no lanes
      expect(raster.props.rows).toBe(decks.children!.find(isBox)!.children!.length)
    }
  }
  const p = plan(crewOf([1, 3]), { now: NOW, rows: 14, box: 5 }) // the last deck keeps its mate line and loses its workers
  expect(p.decks).toHaveLength(2)
  expect(p.more).not.toBeNull()
  expect(p.gap).toBe(0) // the cut leaves no fan-out row
  expect(p.lanes).toHaveLength(p.decks.reduce((s, d) => s + d.lines.length + (d.workers ? d.workers.filter((w) => w.last).length : 0), p.gap) + 1) // the fan-out rows, the lines and the `+N more` row
})

test('a pane with no agents never draws `+0 more`, however short the pane is', () => {
  for (const rows of [3, 4, 5, 6, 8]) {
    const s = screen(draw(crewOf([]), rows, { box: 3 }))
    expect(s.some((l) => /more/.test(l))).toBe(false)
    expect(s).toHaveLength(Math.max(6, rows)) // the header and the firstmate line over the box of 3 message rows and the rule, which cannot shrink further, and blank rows between them in a taller pane
  }
})

test('a dropped collapsed deck counts its mate and its workers, and a dropped cap-mode line counts the workers it hides', () => {
  const quiet = crewOf([2, 2, 2, 2])
  quiet.decks.forEach((d) => (d.lastAt = NOW - 99 * 60000)) // every deck is quiet: one line each in collapse mode
  const s = screen(draw(quiet, 9, { box: 3 })) // 9 rows, a box of 3 message rows and the rule: the map has 5 rows: the header, the firstmate line, 2 decks and the `+N more` line, and no fan-out row
  expect(s.find((l) => /more/.test(l))).toBeDefined()
  expect(s.filter((l) => /▸/.test(l))).toHaveLength(2) // two decks fit
  expect(s.find((l) => /more/.test(l))).toBe(' +6 more') // the two other decks hold 3 agents each
  const cap = screen(draw(crewOf([5, 5]), 12, { mode: 'cap', box: 3 }))
  const hidden = Number(/^ \+(\d+) more/.exec(cap.find((l) => /^ \+\d+ more/.test(l))!)![1])
  expect(hidden).toBe(9) // room for 5 rows: the mate (1) and 2 workers (2 rows each) stay. Dropped: the cap line (3 hidden) and the second deck (its mate, 2 workers, 3 hidden: 6)
})

test('a short pane shrinks the box toward 3 message rows and keeps the header, the firstmate line and the `+N more` line', () => {
  const s7 = screen(draw(crewOf([2, 2]), 7))
  expect(s7).toHaveLength(7)
  expect(rule(s7)).toBe(3) // a box of 4 rows
  expect(s7[2]).toMatch(/^ \+\d+ more/)
  const s6 = screen(draw(crewOf([2, 2]), 6))
  expect(rule(s6)).toBe(3) // below 7 rows the box stays at 3 message rows and the rule, and the pane is taller than the host window
  expect(s6).toHaveLength(7)
  for (const box of [3, 8, 15]) expect(screen(draw(crewOf([1]), 40, { box })).length - rule(screen(draw(crewOf([1]), 40, { box })))).toBe(box + 1)
})

test('the box shows the newest messages first, as many as its N message rows, and leaves a row blank when there is no message', () => {
  const many = (box: number) => screen(draw(crewOf([1]), 40, { box, log: log(30) }))
  for (const box of [3, 5, 15]) {
    const s = many(box)
    const rows = s.slice(rule(s) + 1)
    expect(rows).toHaveLength(box)
    expect(rows.map((l) => /steer (\d+)/.exec(l)![1])).toEqual(Array.from({ length: box }, (_, i) => String(i))) // newest first
  }
  const few = screen(draw(crewOf([1]), 40, { box: 8, log: log(2) }))
  expect(few.slice(rule(few) + 1).map((l) => l.trim() === '')).toEqual([false, false, true, true, true, true, true, true])
  const none = screen(draw(crewOf([1]), 40, { box: 5, log: [] }))
  expect(none.slice(rule(none) + 1)[0]).toBe('no messages yet')
  expect(none).toHaveLength(40)
})

test('no agents: the header and the firstmate line are at the top and the box on the bottom rows', () => {
  for (const rows of HEIGHTS) {
    const s = screen(draw(crewOf([]), rows))
    expect(s).toHaveLength(rows)
    expect(rule(s)).toBe(rows - 6)
    expect(s[1]).toMatch(/^⎈ firstmate/)
  }
})

// --- the lanes and the flights under a cut ---

test('the lanes keep their width under a cut, the lane of a hidden second mate runs down to the `+N more` row, and its flights are not drawn', () => {
  const crew = crewOf([2, 2, 2, 2])
  const full = plan(crew, { now: NOW })
  const cut = plan(crew, { now: NOW, rows: 12, box: 5 })
  expect(cut.gutter).toBe(full.gutter)
  expect(cut.lanes.every((r) => [...r].length === full.gutter)).toBe(true)
  expect(cut.decks.length).toBeLessThan(4)
  const more = cut.lanes.length - 1
  expect(more).toBeGreaterThan(0)
  const hidden = 4 - cut.decks.length
  for (let c = 0; c < hidden; c++) expect([...cut.lanes[more]!][c]).toBe('│') // the lanes of the hidden mates end on the `+N more` row
  expect(flightPath(cut, { from: 'firstmate', to: 'mate-3', dir: 'down' })).toBeNull()
  expect(flightPath(cut, { from: 'w-3-0', to: 'mate-3', dir: 'up' })).toBeNull()
  expect(flightPath(cut, { from: 'firstmate', to: 'mate-0', dir: 'down' })).not.toBeNull()
  const same = plan(crew, { now: NOW, rows: 12, box: 5 })
  expect(same.lanes).toEqual(cut.lanes) // the plan is a function of its input: flights and drawing agree
})

test('a unit is cut whole: a worker and its report line go together, and the leftover row is blank between the `+N more` line and the box', () => {
  const s = screen(draw(crewOf([3]), 11, { box: 5 })) // header, firstmate, then room for 2 rows (the fan-out gave way): the mate line (1) and a worker with its report (2) do not both fit
  expect(s[2]).toMatch(/mate-0/)
  expect(s[3]).toBe(' +3 more') // the three workers, none of them drawn half
  expect(s[4]!.trim()).toBe('') // the leftover row
  expect(rule(s)).toBe(5)
  expect(s).toHaveLength(11)
})

// --- the worker report line ---

test('a worker has its report on a second line, indented under the name and cut with an ellipsis; no report, one line', () => {
  const crew = crewOf([2])
  crew.decks[0]!.workers[0]!.last = 'draft is up'
  crew.decks[0]!.workers[1]!.last = ''
  const s = screen(draw(crew, undefined, { cols: 24 }))
  const i = s.findIndex((l) => l.startsWith(' ● w-0-0'))
  expect(s[i]).toBe(' ● w-0-0  1m')
  expect(s[i + 1]).toBe('   draft is up')
  expect(s[i + 2]).toMatch(/^ ● w-0-1/) // no report: no second line
  const long = crewOf([1])
  long.decks[0]!.workers[0]!.last = 'x'.repeat(80)
  const l = screen(draw(long, undefined, { cols: 24 }))
  const report = l.find((x) => /^ {3}x/.test(x))!
  expect(report.endsWith('…')).toBe(true)
  expect(width(report)).toBeLessThanOrEqual(24 - plan(long, { now: NOW, cols: 24 }).gutter) // cut to the text width
  expect(screen(draw(long, undefined, { cols: 140 })).find((x) => /^ {3}x/.test(x))).toBe('   ' + 'x'.repeat(80)) // a wide pane keeps it whole
})

test('the blink is on the name of the first line only, and a mate line has no report on it', () => {
  const crew = crewOf([1], [], 'report of mate-0')
  const t = draw(crew, undefined, { reversed: (id: string) => (id === 'w-0-0' ? { style: 'reverse', dir: 'down' } : false) })
  expect(screen(t).find((l) => l.startsWith('● mate-0'))).toBe('● mate-0  1m')
  expect(walk(t).filter((n) => n.props?.inverse).map(textOf)).toEqual(['w-0-0'])
})

test('the lane draws the branch through the report row of a worker that is not the last, and a flight walks that row', () => {
  const p = plan(crewOf([2, 1]), { now: NOW })
  expect(p.lanes).toEqual(['││    ', '││    ', '││    ', '│╰─┬─ ', '│  ├─ ', '│  │  ', '│  └─ ', '│     ', '╰──┬─ ', '   └─ ', '      '])
  const up = flightPath(p, { from: 'w-0-1', to: 'mate-0', dir: 'up' })!
  expect(up.cells).toEqual([[6, 4], [6, 3], [5, 3], [4, 3], [3, 3], [3, 4]]) // a cell for every row of the branch
  for (let i = 1; i < up.cells.length; i++) expect(Math.abs(up.cells[i]![0] - up.cells[i - 1]![0]) + Math.abs(up.cells[i]![1] - up.cells[i - 1]![1])).toBe(1)
})

// --- the settings pane and the Box setting through the mod ---

test('the settings pane is PICKER_ROWS rows and fits the 16-row window, so the arrows walk the ring', () => {
  expect(PICKER_ROWS).toBe(16)
  for (const cols of [49, 50, 100, 140]) {
    const tree = settingsPane(buttonTable, { saved: 'default', picked: 'default', cols, bodyRows: 16, press: () => {} })
    expect(treeRows(asTree(tree))).toBe(16)
    expect(walk(tree).filter((n) => n.type === 'Text').map(textOf)[1]).toBe('↑↓ Tab move · Enter save · Esc close') // not `↑↓ scroll`
  }
  const small = settingsPane(buttonTable, { saved: 'default', picked: 'default', cols: 50, bodyRows: 15, press: () => {} })
  expect(walk(small).filter((n) => n.type === 'Text').map(textOf)[1]).toContain('scroll') // a 15-row window scrolls
})

test('the Box row follows the Time row, marks the saved height and Enter on one calls pressBox; a height the row does not offer marks nothing', () => {
  const pressed: string[] = []
  const tree = settingsPane(buttonTable, { saved: 'default', picked: 'default', box: '8', cols: 50, press: () => {}, pressBox: (n: string) => pressed.push(n) })
  const buttons = walk(tree).filter((n) => n.type === 'Button' && n.props.key.startsWith('box:'))
  expect(buttons.map((b) => b.props.label)).toEqual(['3', '4', '5', '6', '8 ✓', '10', '12', '15'])
  buttons[7].props.onPress()
  expect(pressed).toEqual(['15'])
  expect(walk(tree).filter((n) => n.type === 'Box' && /:row/.test(n.props.key ?? '')).map((n) => n.props.key).slice(0, 3)).toEqual(['preset:row', 'time:row', 'box:row'])
  const seven = settingsPane(buttonTable, { saved: 'default', picked: 'default', box: '7', cols: 50, press: () => {} })
  expect(walk(seven).filter((n) => n.type === 'Button' && n.props.key.startsWith('box:') && / ✓$/.test(n.props.label))).toHaveLength(0)
})

const SETTINGS = { ...COMMAND, command: 'quarterdeck-settings' }
// The host drops the keys of a Text, so a live tree is read by its shape: the rows of the whole tree, and the rows from the rule down.
const shape = (tree: unknown) => {
  const root = asTree(JSON.parse(JSON.stringify(tree)))
  const at = root.children!.findIndex((c) => typeof c === 'object' && c.type === 'Text' && /^── messages/.test(textOf(c)))
  return { rows: treeRows(root), box: root.children!.length - at }
}
type Mod = Parameters<Extract<Parameters<typeof test>[1], (...a: never[]) => unknown>>[0] // the `$` of a test
const renderWith = ($: Mod, over: Partial<Omit<typeof RENDER.props, 'placement'>> & { placement?: 'dock' | 'inline' }) => $.ui.render({ ...RENDER, props: { ...RENDER.props, ...over } })
const render = ($: Mod, rows: number) => renderWith($, { scroll: { offset: 0, bodyRows: rows } })

test('the live pane docks its box to the rows the host gives it, at the saved height; Enter on a height saves boxRows and redraws', async ($, on) => {
  const w = await started($, on, { store: { boxRows: '8' } })
  expect(shape(await render($, 40))).toEqual({ rows: 40, box: 9 }) // the rule and 8 message rows
  expect(shape(await render($, 20))).toEqual({ rows: 20, box: 9 })
  await $.command.run(SETTINGS)
  const before = w.journal.invalidations
  const ui = await $.ui.mount({ ...RENDER, requestId: SETTINGS_PANE, props: { ...RENDER.props, bodyColumns: 50 } })
  await ui.press({ key: 'box:12' })
  await ui.unmount()
  expect(w.stored.boxRows).toBe('12')
  expect(w.journal.invalidations).toBeGreaterThan(before)
  expect(shape(await render($, 40))).toEqual({ rows: 40, box: 13 })
  expect(w.journal.writes).toBe(0)
})

test('Enter on a Box height re-plans at once: the next render at the same rows has the new box', async ($, on) => {
  await started($, on, {})
  expect(shape(await render($, 20))).toEqual({ rows: 20, box: 6 })
  await $.command.run(SETTINGS)
  const ui = await $.ui.mount({ ...RENDER, requestId: SETTINGS_PANE, props: { ...RENDER.props, bodyColumns: 50 } })
  await ui.press({ key: 'box:12' })
  await ui.unmount()
  expect(shape(await render($, 20))).toEqual({ rows: 20, box: 13 }) // no size change and no refresh in between
})

test('the main pane and the demo ask the host for INLINE_ROWS body rows, so an inline frame can hold the map and the box', async ($, on) => {
  const w = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await w.clock.advance(0)
  expect(w.journal.opens[0]).toMatchObject({ id: 'quarterdeck', rows: INLINE_ROWS, columns: 50 })
  expect(INLINE_ROWS).toBeGreaterThanOrEqual(2 + 13 + 6) // the header and the firstmate line, the map of two second mates with reports (13 rows) and a box of 6 rows
  await $.command.run({ ...COMMAND, command: 'quarterdeck-demo' })
  await w.clock.advance(0)
  const demo = w.journal.opens.filter((o) => o.id === 'quarterdeck').at(-1)!
  expect(demo.rows).toBe(INLINE_ROWS)
})

test('an inline pane gets no blank rows and no cut, whatever bodyRows says', async ($, on) => {
  await started($, on, {})
  const inline = shape(await renderWith($, { placement: 'inline', scroll: { offset: 0, bodyRows: 40 } }))
  expect(inline.box).toBe(6)
  expect(inline.rows).toBe(15) // the map (header, firstmate line, 3 fan-out rows, a mate and a worker with a report) and the box, no padding to 40 rows
  expect(shape(await render($, 40)).rows).toBe(40) // the same rows docked are padded
})

// Four second mates with one worker each, every deck open (4 rows each: the mate, its report, the worker and its report): a pane of 22 rows has room for three decks above a box of 5
// (the fan-out rows gave way) and for all four above a box of 3.
const MATES = ['alpha', 'beta', 'gamma', 'delta']
function crewTree() {
  const fs = tree()
  const rows = [`- alpha-mate - Owns alpha. (home: ${MATE_HOME}; scope: alpha; projects: none; added 2026-01-01)\n`]
  for (const m of MATES.slice(1)) {
    rows.push(`- ${m}-mate - Owns ${m}. (home: /mates/${m}; scope: ${m}; projects: none; added 2026-01-01)\n`)
    fs.set(`${ROOT}/state/${m}-mate.meta`, `window=sess:fm-${m}-mate\nkind=secondmate\n`)
    fs.set(`${ROOT}/state/${m}-mate.status`, 'working [at=1767344400]: hello\n')
    fs.set(`${ROOT}/state/${m}-mate.inbox/002.msg`, MSG(iso(NOW - 120000), 'earlier steer')) // a recent message keeps the deck open
    for (const f of ['bin/fm-session-start.sh', 'AGENTS.md']) fs.set(`/mates/${m}/${f}`, '#\n')
    fs.set(`/mates/${m}/state/${m}-w.meta`, `window=sess:fm-${m}-w\nkind=ship\n`)
    fs.set(`/mates/${m}/state/${m}-w.status`, 'working [at=1767344460]: tests\n')
  }
  fs.set(`${ROOT}/data/secondmates.md`, rows.join(''))
  return fs
}
const tmuxAll = async () => ({ exitCode: 0, stdout: MATES.flatMap((m) => [`sess:fm-${m}-mate`, `sess:fm-${m === 'alpha' ? 'alpha-sample' : m + '-w'}`]).join('\n') + '\n' })

test('a message to a mate that the cut hides makes no flight, one to a drawn mate does, and a Box change moves the flights with the lanes', async ($, on) => {
  const fs = crewTree()
  const w = world(on, { now: NOW, fs, tmux: tmuxAll })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await w.clock.advance(0)
  expect(shape(await render($, 22)).rows).toBe(22) // the box of 5 leaves room for three decks: delta-mate is cut
  let elapsed = 0
  const advance = async (ms: number) => {
    elapsed += ms
    await w.clock.advance(ms)
  }
  const flies = async (mate: string, n: number) => {
    const before = w.journal.blits.length
    fs.set(`${ROOT}/state/${mate}-mate.inbox/00${n}.msg`, MSG(iso(NOW + elapsed), 'steer ' + n)) // a message of this second
    await advance(2000)
    await advance(FRAME_MS * 3)
    return w.journal.blits.length > before
  }
  expect(await flies('delta', 3)).toBe(false) // its lane is not drawn
  expect(await flies('alpha', 4)).toBe(true) // its lane is
  await advance(FRAME_MS * 12) // the flights end
  await $.command.run({ ...COMMAND, command: 'quarterdeck-settings' })
  const ui = await $.ui.mount({ ...RENDER, requestId: SETTINGS_PANE, props: { ...RENDER.props, bodyColumns: 50 } })
  await ui.press({ key: 'box:3' }) // a box of 4 rows gives the map its 18 rows: all four decks are drawn
  await ui.unmount()
  expect(shape(await render($, 22)).rows).toBe(22)
  await advance(FRAME_MS * 12)
  expect(await flies('delta', 5)).toBe(true)
})

test('IF bodyRows is no finite number of 1 or more, THEN the pane is not docked, and a fraction is floored', async ($, on) => {
  expect([NaN, Infinity, -Infinity, 0, -3, 0.5, '12', null, undefined].map(dockRows)).toEqual(Array(9).fill(undefined))
  expect([dockRows(1), dockRows(1.5), dockRows(12), dockRows(30.9)]).toEqual([1, 1, 12, 30])
  await started($, on, {})
  for (const bad of [NaN, Infinity, 0, -3]) {
    const s = shape(await render($, bad))
    expect(s.box).toBe(6)
    expect(s.rows).toBe(15) // no padding to a height that is no height
  }
  expect(shape(await render($, 30.9)).rows).toBe(30) // the fraction is floored: the tree is not taller than the room
})

test('a Box above 5 shows that many messages live: 9 messages and a Box of 8 draw 8 message rows', async ($, on) => {
  const fs = tree()
  for (let n = 3; n <= 10; n++) fs.set(`${ROOT}/state/alpha-mate.inbox/0${String(n).padStart(2, '0')}.msg`, MSG(iso(NOW - n * 60000), 'steer ' + n))
  await started($, on, { fs, store: { boxRows: '8' } })
  const root = asTree(JSON.parse(JSON.stringify(await render($, 30))))
  const at = root.children!.findIndex((c) => typeof c === 'object' && /^── messages/.test(textOf(c)))
  const rows = root.children!.slice(at + 1).map(textOf).filter((l) => /\[(fm|sm|w)\]/.test(l))
  expect(rows).toHaveLength(8)
})

test('IF the stored height is no whole number from 3 to 15, THEN the live pane uses 5, and no row count means no dock', async ($, on) => {
  await started($, on, { store: { boxRows: '40' } })
  expect(shape(await render($, 40))).toEqual({ rows: 40, box: 6 })
  const undocked = shape(await renderWith($, { scroll: undefined }))
  expect(undocked.box).toBe(6)
  expect(undocked.rows).toBe(15) // the map and the box, with no blank row
})

test('the collapse rule at render level: a short pane draws `+N idle/done` for the idle workers, fills its rows, and a tall or inline pane draws them', () => {
  const crew = crewOf([5])
  crew.decks[0]!.workers.forEach((w) => (w.state = 'idle'))
  const idleRows = (s: string[]) => s.filter((l) => /^ ○ w-0-/.test(l))
  // 5 idle workers with a report line each: 11 rows of map. A pane of 12 rows has 6 rows for the map, so the rule applies.
  const short = screen(draw(crew, 12))
  expect(short).toHaveLength(12)
  expect(short.some((l) => /^ \+5 idle\/done/.test(l))).toBe(true)
  expect(idleRows(short)).toEqual([]) // no idle worker row of the trimmed deck
  expect(short.some((l) => /^● mate-0/.test(l))).toBe(true)
  const lanes = walk(draw(crew, 12)).find((n) => n.type === 'Raster')!
  expect(lanes.props.rows).toBe(plan(crew, { now: NOW, rows: 12, box: 5 }).lanes.length) // the lanes have one row for each drawn row
  expect(idleRows(screen(draw(crew, 40)))).toHaveLength(5) // the map fits: every worker
  expect(idleRows(screen(draw(crew, undefined)))).toHaveLength(5) // no pane height: no rule
})
