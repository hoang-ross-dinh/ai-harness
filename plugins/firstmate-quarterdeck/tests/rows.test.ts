// Round 5: the settings pane is short enough that the arrows walk its rows at a usual terminal height. One row for the
// presets, one row for each setting, no wait note, so the pane is PICKER_ROWS rows at 50 columns and wider.
import { expect, test } from 'claude-code/testing'
import { PICKER_ROWS, settingsPane, treeRows } from '../hooks/settings.js'
import { width } from '../hooks/layout.js'
import { PRESETS, PRESET_NAMES } from '../hooks/theme.js'

const table = {
  Box: (p: any) => ({ type: 'Box', props: p, children: p.children }),
  Text: (p: any) => ({ type: 'Text', props: p, children: p.children }),
  Raster: (p: any) => ({ type: 'Raster', props: p }),
  Button: (p: any) => ({ type: 'Button', props: p, children: [p.label] }),
}
const walk = (n: any, out: any[] = []): any[] => (typeof n === 'string' ? out : (out.push(n), (n.children ?? []).forEach((c: any) => walk(c, out)), out))
const textOf = (n: any): string => (typeof n === 'string' ? n : (n.children ?? []).map(textOf).join(''))
const draw = (cols: number, over: Record<string, unknown> = {}) => settingsPane(table as never, { saved: 'default', picked: 'default', cols, press: () => {}, ...over })
// Pinned counts, a change of wording or of a width breaks them on purpose: 24 columns has 5 labels on their own lines, wrapped choices and a 2-line hint; 40 to 48 columns wrap the Preset and Style rows.
const NARROW_ROWS = 36
const MID_ROWS = 29

test('PICKER_ROWS is the drawn row count at 50 columns and at any wider width', () => {
  for (const cols of [50, 77, 140]) expect(treeRows(draw(cols))).toBe(PICKER_ROWS)
})

test('at 24 columns the labels take their own line and the rows wrap, so the pane is taller', () => {
  expect(treeRows(draw(24))).toBe(NARROW_ROWS)
})

test('from 40 to 48 columns the Preset and Style rows wrap and from 49 columns every row is one row', () => {
  for (const cols of [40, 45, 48]) expect(treeRows(draw(cols))).toBe(MID_ROWS)
  expect(treeRows(draw(49))).toBe(PICKER_ROWS)
})

test('every row of choices is one row at 50 and 140 columns, with every saved choice marked', () => {
  const names = ['default', 'high-contrast', 'colour-blind', 'monochrome']
  for (const cols of [50, 140]) for (const saved of names) {
    const tree = draw(cols, { saved, picked: saved, blink: '5s', speed: '1000', style: 'bold', refresh: '10s' })
    const rows = walk(tree).filter((n) => n.type === 'Box' && /^[a-z]+:row/.test(n.props.key ?? ''))
    expect(rows.map((r) => r.props.key)).toEqual(['preset:row', 'blink:row', 'speed:row', 'style:row', 'refresh:row'])
    for (const r of rows) expect(width(textOf(r))).toBeLessThanOrEqual(cols)
    expect(walk(tree).filter((n) => n.type === 'Button' && / ✓$/.test(n.props.label)).length).toBe(5) // one saved choice in each row
  }
})

test('the pane has no wait note and the Colours section is one Preset row', () => {
  const lines = walk(draw(50)).filter((n) => n.type === 'Text').map(textOf)
  expect(lines.some((l) => /longest wait/.test(l))).toBe(false)
  const at = lines.findIndex((l) => /^── Colours /.test(l))
  expect(lines[at + 1].trim()).toBe('Preset')
  const next = lines.findIndex((l, i) => i > at && /^── /.test(l))
  expect(lines.slice(at + 1, next).map((l) => l.trim()).filter(Boolean)).toEqual(['Preset']) // only the label sits between the rule and the next rule
  expect(lines.filter((l) => /^── /.test(l)).map((l) => l.split(' ')[1].replace(':', ''))).toEqual(['Colours', 'Motion', 'sample', 'legend'])
})

// --- the 4-line sample keeps a flight dot and the blink ---

test('the sample shows a flight dot of each direction in the highlighted preset, and blinks the name of its second mate', () => {
  for (const name of PRESET_NAMES) {
    const theme = (PRESETS as any)[name]
    const tree = draw(50, { picked: name, reversed: (id: string) => (id === 'alpha-mate' ? { style: 'reverse', dir: 'down' } : false) })
    const cells = new Uint32Array(Uint8Array.from(atob(walk(tree).find((n) => n.type === 'Raster')!.props.cells), (c) => c.charCodeAt(0)).buffer)
    const at = (row: number, col: number) => [cells[(row * 5 + col) * 3], cells[(row * 5 + col) * 3 + 1]] // the gutter is 5 columns wide
    expect(at(1, 1)).toEqual([0x25cf, theme.down.rgb]) // the head of the instruction flight (step 2: row 1, column 1), in the preset's colour
    expect(at(2, 2)).toEqual([0x25cf, theme.up.rgb]) // the head of the report flight (step 1: row 2, column 2)
    expect(walk(tree).filter((n) => n.props?.inverse).map(textOf)).toEqual(['alpha-mate']) // the blink
  }
})
