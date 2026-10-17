// The legend under the sample of /quarterdeck-configure: one row per symbol, in the colours of the highlighted preset.
import { expect, test } from 'claude-code/testing'
import { CONFIGURE_PANE, Legend, PICKER_ROWS, configurePane } from '../hooks/configure.js'
import { PRESETS, PRESET_NAMES } from '../hooks/theme.js'
import { width } from '../hooks/layout.js'
import { COMMAND, RENDER, START, world } from './support.ts'

const table = {
  Box: (p: any) => ({ type: 'Box', props: p, children: p.children }),
  Text: (p: any) => ({ type: 'Text', props: p, children: p.children }),
  Raster: (p: any) => ({ type: 'Raster', props: p }),
  Button: (p: any) => ({ type: 'Button', props: p }),
}
const textOf = (n: any): string => (typeof n === 'string' ? n : (n.children ?? []).map(textOf).join(''))
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
const legendRows = (name: string, cols = 50) => new Legend((PRESETS as any)[name]).draw(table as never, cols).slice(1) as any[]
const colourOf = (row: any, i: number) => row.children[i].props.color

const MEANINGS = [
  '⎈  firstmate', '●  working', '○  idle', '◆  waiting on the captain', '✖  stopped', '▼  instruction (log)', '▲  report (log)',
  '●•∙·  instruction, moving down', '●•∙·  report, moving up', '┬─  second mate junction', '│  lane',
]

test('the legend has one row per symbol, mark then meaning', () => {
  const rows = legendRows('default')
  expect(rows).toHaveLength(12)
  expect(rows.slice(0, 11).map(textOf)).toEqual(MEANINGS)
  expect(textOf(rows[11])).toBe('alpha-mate  name colour = its deck')
})

test('every row is drawn in the colours of the preset', () => {
  for (const name of PRESET_NAMES) {
    const t: any = (PRESETS as any)[name]
    const rows = legendRows(name)
    expect([1, 2, 3, 4].map((i) => colourOf(rows[i], 0))).toEqual([t.working.text, t.idle.text, t.waiting.text, t.stopped.text])
    expect(colourOf(rows[5], 0)).toBe(t.down.text)
    expect(colourOf(rows[6], 0)).toBe(t.up.text)
    for (const [i, dir] of [[7, 'down'], [8, 'up']] as const) {
      const cs = [0, 1, 2, 3].map((j) => colourOf(rows[i], j))
      expect(cs[0]).toBe(hex(t[dir].rgb)) // the head is the full colour of the dot
      expect(new Set(cs).size).toBe(4) // and the trail fades
    }
    expect(colourOf(rows[10], 0)).toBe(t.lane.text)
    const mate = rows[11].children[0].props
    expect(mate.color).toBe(t.identity[0]?.text) // the colour of the first deck, or none
    expect(colourOf(rows[9], 0)).toBe(t.identity[0]?.text ?? t.lane.text)
  }
  expect(colourOf(legendRows('default')[11], 0)).toBe('#d75fd7')
  expect(colourOf(legendRows('monochrome')[11], 0)).toBeUndefined()
  expect(textOf(legendRows('monochrome')[11])).toBe('alpha-mate  no colour of its own here')
  expect(legendRows('default')[7].children[0].props.color).not.toBe(legendRows('high-contrast')[7].children[0].props.color)
})

test('every legend row fits the pane at 50, 45, 30 and 24 columns', () => {
  for (const name of PRESET_NAMES) for (const cols of [50, 45, 30, 24]) {
    for (const row of new Legend((PRESETS as any)[name]).draw(table as never, cols) as any[]) {
      expect(width(textOf(row))).toBeLessThanOrEqual(cols)
      expect(row.props.wrap).toBe('truncate-end')
    }
  }
})

test('the legend comes after the preset list and the sample, and the pane has rows for it', () => {
  const tree: any = configurePane(table as never, { saved: 'default', picked: 'default', cols: 50, press: () => {} })
  const kids = tree.children
  const at = (pred: (n: any) => boolean) => kids.findIndex(pred)
  const last = at((n: any) => n.type === 'Button' && n.props.key === 'preset:monochrome')
  const sample = at((n: any) => /^── sample:/.test(textOf(n)))
  const legend = at((n: any) => /^── legend/.test(textOf(n)))
  expect(last).toBeLessThan(sample)
  expect(sample).toBeLessThan(legend)
  expect(kids.slice(legend)).toHaveLength(13) // the rule and the 12 rows are the last children, so a short pane cuts from the bottom
  expect(PICKER_ROWS).toBeGreaterThanOrEqual(37)
})

test('the legend in the open picker follows the focus ring and uses invented text only', async ($, on) => {
  world(on, { now: 0 })
  await $.session.start(START)
  await $.command.run({ ...COMMAND, command: 'quarterdeck-configure' })
  const props = { ...RENDER, requestId: CONFIGURE_PANE, props: { ...RENDER.props, bodyColumns: 50 } }
  let ui = await $.ui.mount({ ...props, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /name colour = its deck/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /no colour of its own/ })).toBeUndefined()
  await ui.unmount()
  await $.ui.focus({ requestId: CONFIGURE_PANE, key: 'preset:monochrome' })
  ui = await $.ui.mount({ ...props, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /no colour of its own/ })).toBeDefined() // the legend changed with the preset
  await ui.unmount()
})
