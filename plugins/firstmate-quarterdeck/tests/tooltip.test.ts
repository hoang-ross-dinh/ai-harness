// The tooltip of a cut report: the card, its hover group and its place, drawn by the pane. The mods API has no pointer event for a
// Pane, only a declarative hover (a Box and its card share a scope), so the card is drawn in the tree and the host shows it.
import { expect, test } from 'claude-code/testing'
import type { Crew, Message, Station } from '../hooks/types.js'
import { quarterdeck } from '../hooks/view/draw.js'
import { plan } from '../hooks/view/plan.js'
import { treeRows, type Tree } from '../hooks/view/settings-pane.js'
import { CARD_ROWS, cardRows, reportLine } from '../hooks/view/text.js'
import { clean, width } from '../hooks/view/width.js'
import { NOW } from './helpers/host.ts'
import { textOf, walk } from './helpers/tree.ts'
import { drawTable } from './helpers/ui.ts'

const LONG = 'wrote the migration and ran the whole suite twice, three tests are flaky on the second run and need a retry guard before the merge request can open'
const station = (id: string, last: string): Station => ({ id, kind: 'ship', name: id, state: 'idle', age: '1m', last })
const crewOf = (...reports: string[]): Crew => ({
  firstmate: { ...station('firstmate', ''), state: 'working' },
  decks: [{ lastAt: NOW, mate: { ...station('mate-0', ''), kind: 'secondmate', state: 'working' }, workers: reports.map((r, i) => station(`w-${i}`, r)) }],
  messages: [],
})
const draw = (crew: Crew, cols = 50, rows?: number, log: Message[] = [], box = 5) => quarterdeck(drawTable, { crew, log, now: NOW, mode: 'collapse', cols, rows, box }) as unknown as Tree
const msg = (i: number, text: string): Message => ({ id: 'm' + i, at: NOW - i * 60000, from: 'firstmate', to: 'mate-0', fromRole: 'fm', toRole: 'sm', dir: 'down', text })
const cards = (tree: Tree) => walk(tree).filter((n) => n.type === 'Box' && n.props.position === 'absolute')
const hoverScopes = (tree: Tree) => walk(tree).flatMap((n) => (n.props?.hover?.scope ? [n.props.hover.scope as string] : []))

test('reportLine tells the part the line shows and whether the line cuts the report', () => {
  expect(reportLine(station('w', 'draft is up'), 24)).toEqual({ text: 'draft is up', shown: 'draft is up', cut: false })
  const cut = reportLine(station('w', LONG), 24)
  expect(cut.cut).toBe(true)
  expect(width(cut.shown)).toBeLessThanOrEqual(21)
  expect(cut.shown.endsWith('…')).toBe(true)
  expect(reportLine(station('w', '  '), 24).text).toBe('')
})

test('the card wraps the whole report at blanks, pads every row to one width and cuts the last row with an ellipsis', () => {
  const rows = cardRows(LONG, 40)
  expect(rows.length).toBeGreaterThan(1)
  expect(rows.every((r) => width(r) === 40)).toBe(true)
  expect(rows.map((r) => r.trim()).join(' ')).toBe(LONG) // no word is cut in two, nothing is lost
  expect(cardRows('x'.repeat(100), 20).every((r) => width(r) === 20)).toBe(true) // a word wider than a row is broken
  const huge = cardRows('word '.repeat(200), 30)
  expect(CARD_ROWS).toBe(6)
  expect(huge).toHaveLength(6)
  expect(Math.max(...huge.map((r) => r.trim().length))).toBeLessThanOrEqual(28) // one blank column at each end
  expect(cardRows('aaaa bbbb cccc', 8)).toEqual([' aaaa   ', ' bbbb   ', ' cccc   ']) // the blank at a break is dropped
  expect(huge.at(-1)!.trim().endsWith('…')).toBe(true)
  expect(cardRows('日本語のレポート'.repeat(6), 21).every((r) => width(r) === 21)).toBe(true) // wide marks, two columns each
  expect(cardRows('a', 1).every((r) => width(r) >= 1)).toBe(true) // no room: no crash
})

test('a cut report gets a card in its hover group, drawn last and placed under the report row; a whole report gets none', () => {
  const tree = draw(crewOf(LONG, 'standing by'), 50)
  const [card, ...rest] = cards(tree)
  expect(rest).toEqual([]) // only the cut report
  expect(card!.props.display).toBe('none')
  expect(card!.props.hover).toMatchObject({ display: 'flex' })
  expect(tree.children!.at(-1)).toBe(card) // the last child of the pane: painted over the rows after the line
  expect(textOf(card!).replace(/\s+/g, ' ').trim()).toBe(LONG)
  const scopes = hoverScopes(tree)
  expect(scopes).toHaveLength(2) // the report row and its card
  expect(new Set(scopes).size).toBe(1)
  expect(scopes[0]!.length).toBeLessThanOrEqual(64)
  expect(hoverScopes(draw(crewOf('draft is up'), 50))).toEqual([])
  expect(cards(draw(crewOf('draft is up'), 50))).toEqual([])
})

test('the card sits on the row under its report row, at the column of the report text, as wide as the rest of the pane', () => {
  const tree = draw(crewOf('draft is up', LONG), 50)
  const lines = tree.children!.flatMap((c) => (typeof c === 'object' && c.type === 'Box' && c.props.position !== 'absolute' ? walkLines(c) : [textOf(c)]))
  const at = lines.findIndex((l) => l.startsWith('   ' + LONG.slice(0, 10))) // the report row of w-1
  const card = cards(tree)[0]!
  expect(card.props.top).toBe(at + 1)
  expect(card.props.left + card.props.width).toBe(50)
  expect(lines[at]).toMatch(/…$/)
})

// The rows of a decks block, top down: the lanes are a Raster (no text), so only the text column gives rows.
const walkLines = (n: Tree): string[] =>
  (n.children ?? []).flatMap((c) => (typeof c === 'string' || c.type === 'Raster' ? [] : c.type === 'Box' && c.props.flexDirection === 'column' ? (c.children ?? []).map(textOf) : walkLines(c)))

test('a card takes no row of the pane: the height of the tree is the same with and without cut reports', () => {
  const plain = draw(crewOf('a', 'b'), 50, 30)
  const cut = draw(crewOf(LONG, LONG), 50, 30)
  expect(cards(cut)).toHaveLength(2)
  expect(treeRows(cut)).toBe(treeRows(plain))
  expect(treeRows(cut)).toBe(30)
})

test('the cut pane keeps a card only for a worker that is drawn', () => {
  const crew = crewOf(LONG, LONG, LONG, LONG, LONG, LONG)
  const short = draw(crew, 50, 12)
  const drawn = walk(short).filter((n) => n.type === 'Text' && /^ {3}wrote the migration/.test(textOf(n))).length
  expect(cards(short)).toHaveLength(drawn)
})

// The rows of the pane, top down, as plain text: the cards take no row, the decks block gives the rows of its text column.
const rowsOf = (tree: Tree): string[] => tree.children!.flatMap((c) => (typeof c === 'string' ? [c] : c.props?.position === 'absolute' ? [] : c.type === 'Box' && c.props.flexDirection === 'row' ? walkLines(c) : [textOf(c)]))

test('the card starts at the column of the report text, and a collapsed deck above it takes one row', () => {
  const quiet = { lastAt: NOW - 99 * 60000, mate: { ...station('quiet-mate', ''), kind: 'secondmate' as const }, workers: [station('q-w', 'done')] }
  const crew = crewOf('a', LONG)
  crew.decks.unshift(quiet)
  const tree = draw(crew, 50, 40)
  const rows = rowsOf(tree)
  const line = rows.findIndex((l) => l.startsWith('   wrote the') && l.endsWith('…'))
  const card = cards(tree)[0]!
  expect(card.props.top).toBe(line + 1) // the collapsed deck is one row, not zero
  const gutter = plan(crew, { now: NOW, cols: 50 }).gutter
  expect(gutter).toBeGreaterThan(0)
  expect(card.props.left + 1).toBe(gutter + 3) // the blank column of the card, then the report text
})

test('a report that fits the pane but not the text column is cut and has its card: the gutter takes columns from the line', () => {
  const crew = crewOf('x'.repeat(44))
  crew.decks.push({ ...crew.decks[0]!, mate: { ...station('mate-1', ''), kind: 'secondmate' as const, state: 'working' as const }, workers: [] })
  const tree = draw(crew, 50, 40)
  expect(rowsOf(tree).some((l) => l.startsWith('   x') && l.endsWith('…'))).toBe(true)
  expect(cards(tree)).toHaveLength(1)
})

test('a cut log line gets a card above it, in the hover group of the line; a whole line gets none', () => {
  const log = [msg(0, 'short'), msg(1, LONG), msg(2, 'short too')]
  const tree = draw(crewOf('a'), 50, 30, log)
  const [card, ...rest] = cards(tree)
  expect(rest).toEqual([])
  expect(textOf(card!).replace(/\s+/g, ' ').trim()).toBe(LONG)
  expect(tree.children!.at(-1)).toBe(card)
  const scopes = hoverScopes(tree)
  expect(scopes).toHaveLength(2)
  expect(new Set(scopes).size).toBe(1)
  const rows = rowsOf(tree)
  const line = rows.findIndex((l) => l.includes('[fm] firstmate') && l.endsWith('…')) // the cut line
  expect(line).toBe(rows.findIndex((l) => l.startsWith('── messages')) + 2)
  const n = (card!.children as unknown[]).length
  expect(card!.props.top + n).toBe(line) // the card ends on the row above the line
  expect(card!.props.left).toBe(0)
  expect(card!.props.width).toBe(50)
  expect(cards(draw(crewOf('a'), 50, 30, [msg(0, 'short')]))).toEqual([])
})

test('a card never leaves the pane, never covers the header or the firstmate line, and is never wider than the pane', () => {
  let seen = 0
  for (const cols of [24, 50, 100]) for (const rows of [undefined, 7, 8, 10, 12, 16, 24, 40]) for (const box of [3, 5, 15]) for (const mates of [[], ['a'], [LONG, 'b', LONG], [LONG, LONG, LONG, LONG, LONG]]) {
    const tree = draw(crewOf(...mates), cols, rows, [msg(0, LONG), msg(1, 'short'), msg(2, LONG), msg(3, LONG)], box)
    const total = rowsOf(tree).length
    for (const card of cards(tree)) {
      seen += 1
      const n = (card.children as unknown[]).length
      expect(card.props.top).toBeGreaterThanOrEqual(2)
      expect(card.props.top + n).toBeLessThanOrEqual(total)
      expect(card.props.left + card.props.width).toBeLessThanOrEqual(cols)
      expect(n).toBeLessThanOrEqual(CARD_ROWS)
      for (const row of card.children as Tree[]) expect(width(textOf(row))).toBe(card.props.width)
    }
  }
  expect(seen).toBeGreaterThan(200)
})

test('a report card that does not fit under its line goes above it', () => {
  const tree = draw(crewOf('a', 'b', 'c', LONG + ' ' + LONG), 24, 16, [], 3) // the cut report is the last map row, over a box of 4 rows
  const rows = rowsOf(tree)
  const card = cards(tree)[0]!
  const line = rows.findIndex((l) => l.startsWith('   wrote the') && l.endsWith('…'))
  expect(line).toBeGreaterThan(0)
  const n = (card.children as unknown[]).length
  expect(n).toBe(CARD_ROWS) // too tall for the 4 rows under the line
  expect(card.props.top + n).toBe(line) // so it ends on the row above the line
})

test('a card with no room on either side is cut to the rows it has, with an ellipsis', () => {
  const tree = draw(crewOf(LONG), 24, 8, [], 3)
  for (const card of cards(tree)) {
    const n = (card.children as unknown[]).length
    expect(card.props.top + n).toBeLessThanOrEqual(rowsOf(tree).length)
    expect(textOf(card)).toContain('…')
  }
})

test('a card that fits neither side goes to the side with more rows', () => {
  // no map, no row count, a box of 3 message rows: the cut line is the first message, with 1 row above it (under the firstmate line) and 2 below
  const tree = draw({ ...crewOf(), decks: [] }, 24, undefined, [msg(0, LONG)], 3)
  const [card] = cards(tree)
  const line = rowsOf(tree).findIndex((l) => l.includes('[fm] firstmate') && l.endsWith('…'))
  expect((card!.children as unknown[]).length).toBe(2) // cut to the rows of the side with room
  expect(card!.props.top).toBe(line + 1) // below the line: 2 rows there, 1 above
})

test('clean drops an ANSI escape sequence with its parameters and keeps the text, and the card shows the clean text', () => {
  expect(clean('a\u001b[31mred\u001b[0m b')).toBe('ared b')
  expect(clean('x\u001b[1;38;5;196my\u001b[?25lz')).toBe('xyz')
  expect(clean('tab\there\nnext\u202eend')).toBe('tab here next end') // the other controls still become blanks
  expect(clean('[31m no escape byte')).toBe('[31m no escape byte')
  const tree = draw(crewOf('\u001b[31m' + LONG + '\u001b[0m'), 50)
  expect(textOf(cards(tree)[0]!)).not.toContain('[31m')
})
