// The tooltip of each row of the settings pane: a hover card with one short meaning, drawn in the tree like the cards of the live pane.
import { expect, test } from 'claude-code/testing'
import { BLINK_KEY, BOX_KEY, LEGEND_KEY, PRESET_KEY, REFRESH_KEY, SPEED_KEY, STYLE_KEY, TIME_KEY, TIPS, PICKER_ROWS, settingsPane, treeRows, type Tree } from '../hooks/view/settings-pane.js'
import { CARD_ROWS } from '../hooks/view/text.js'
import { width } from '../hooks/view/width.js'
import { textOf, walk } from './helpers/tree.ts'
import { buttonTable, settingsProps } from './helpers/ui.ts'

const ROWS = [PRESET_KEY, TIME_KEY, BOX_KEY, BLINK_KEY, SPEED_KEY, STYLE_KEY, REFRESH_KEY]
const draw = (cols = 50, over = {}) => settingsPane(buttonTable, settingsProps({ cols, ...over })) as unknown as Tree & { children: any[] }
const cardsOf = (tree: Tree) => walk(tree).filter((n) => n.type === 'Box' && n.props.position === 'absolute')
const flat = (card: any) => textOf(card).replace(/\s+/g, ' ').trim()

test('every row of choices has one short meaning, and the Box one is the captain\'s', () => {
  expect(Object.keys(TIPS).sort()).toEqual([...ROWS].sort())
  for (const text of Object.values(TIPS)) expect(text.length).toBeLessThanOrEqual(160)
  expect(TIPS[BOX_KEY]).toBe('Message rows of the box at the bottom of the pane: 3 to 15, default 5. The rule is extra.')
})

test('the pane has 7 cards, one in the hover group of each row of choices, and none for Legend…', () => {
  const tree = draw()
  const cards = cardsOf(tree)
  expect(cards).toHaveLength(7)
  for (const prefix of ROWS) {
    const scope = 'tip-' + prefix
    const rows = walk(tree).filter((n) => n.type === 'Box' && n.props.hover?.scope === scope && n.props.position !== 'absolute')
    expect(rows.length).toBeGreaterThan(0) // the row of choices is in the group
    expect(cards.find((c) => c.props.hover.scope === scope)).toBeDefined()
    expect(flat(cards.find((c) => c.props.hover.scope === scope))).toBe(TIPS[prefix])
  }
  const legend = walk(tree).find((n) => n.props?.key === LEGEND_KEY)
  expect(legend.props.hover).toBeUndefined()
  for (const c of cards) {
    expect(c.props.display).toBe('none')
    expect(c.props.hover).toMatchObject({ display: 'flex' })
  }
  expect(tree.children.slice(-7)).toEqual(cards) // the last children of the pane
})

test('the cards take no row: the pane stays 16 rows at 50 columns, and every card stays inside the pane', () => {
  for (const cols of [50, 49, 40, 39, 30, 24, 140]) {
    const tree = draw(cols)
    const total = treeRows(tree)
    expect(total).toBe(treeRows({ ...tree, children: tree.children.filter((n: any) => n.props?.position !== 'absolute') }))
    for (const c of cardsOf(tree)) {
      const n = c.children.length
      expect(n).toBeLessThanOrEqual(CARD_ROWS)
      expect(c.props.top + n).toBeLessThanOrEqual(total)
      expect(c.props.left + c.props.width).toBeLessThanOrEqual(cols)
      for (const t of c.children) expect(width(textOf(t))).toBe(cols) // each card row is padded to the width of the pane
    }
  }
  expect(treeRows(draw(50))).toBe(PICKER_ROWS)
})

test('a card stands right under the last line of its row', () => {
  const tree = draw(50)
  // title and hint (2), then Preset (3), Time (4), Box (5): the Box card is at row 5, under row 4 (0-based)
  const top = (prefix: string) => cardsOf(tree).find((c) => c.props.hover.scope === 'tip-' + prefix).props.top
  expect([top(PRESET_KEY), top(TIME_KEY), top(BOX_KEY)]).toEqual([3, 4, 5])
  expect(top(BLINK_KEY)).toBe(7) // the Motion rule is row 5
  expect(top(REFRESH_KEY)).toBe(10)
})

test('a narrow pane wraps a row of choices, and the card stands under the last line of it', () => {
  const tree = draw(30)
  const style = walk(tree).filter((n) => n.type === 'Box' && n.props.hover?.scope === 'tip-' + STYLE_KEY && n.props.position !== 'absolute')
  expect(style.length).toBeGreaterThan(1)
  const before = (n: any) => walk(tree).indexOf(n)
  expect(before(style.at(-1))).toBeGreaterThan(before(style[0]))
})

test('no card ends in an ellipsis at 24 and 30 columns: the whole meaning shows', () => {
  for (const cols of [24, 30, 50]) {
    for (const c of cardsOf(draw(cols))) {
      expect(flat(c).endsWith('…')).toBe(false)
      expect(flat(c).replace(/ /g, '')).toBe(TIPS[c.props.hover.scope.slice(4)]!.replace(/ /g, '')) // nothing is lost at a break
    }
  }
})

test('at 30 columns each card top is the number of rows above the next element', () => {
  const tree = draw(30)
  const kids = tree.children.filter((n: any) => n.props?.position !== 'absolute')
  const rowsTo = (stop: (n: any) => boolean) => {
    let rows = 0
    for (const k of kids) {
      if (stop(k)) return rows
      rows += treeRows(k as Tree)
    }
    return rows
  }
  const top = (prefix: string) => cardsOf(tree).find((c) => c.props.hover.scope === 'tip-' + prefix).props.top
  const first = (key: string) => (n: any) => walk(n).some((m) => m.props?.key?.startsWith?.(key))
  expect(top(PRESET_KEY)).toBe(rowsTo(first(TIME_KEY)))
  expect(top(TIME_KEY)).toBe(rowsTo(first(BOX_KEY)))
  expect(top(BOX_KEY)).toBe(rowsTo((n) => textOf(n).startsWith('── Motion')))
  expect(top(REFRESH_KEY)).toBe(rowsTo((n) => textOf(n).startsWith('── sample')))
})
