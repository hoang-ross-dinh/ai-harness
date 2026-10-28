// The legend under the sample of /quarterdeck-settings: one row per symbol, in the colours of the saved preset.
import { expect, test } from 'claude-code/testing'
import { backFromLegend } from '../hooks/app/settings.js'
import { LEGEND_PANE, LEGEND_ROWS, PICKER_ROWS, SETTINGS_PANE, settingsPane, treeRows } from '../hooks/view/settings-pane.js'
import { Legend, legendPane } from '../hooks/view/legend.js'
import { PRESETS, PRESET_NAMES } from '../hooks/view/theme.js'
import { width } from '../hooks/view/width.js'
import { COMMAND, RENDER, START, world } from './helpers/host.ts'
import { textOf, walk } from './helpers/tree.ts'
import { buttonTable as table, settingsProps } from './helpers/ui.ts'

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
const legendRows = (name: string, cols = 50) => new Legend((PRESETS as any)[name]).draw(table, cols).slice(1) as any[]
const colourOf = (row: any, i: number) => row.children[i].props.color

const MEANINGS = [
  '⎈  firstmate', '●  working', '○  idle', '◆  waiting for your answer', '✖  stopped', '✓  finished (done, window closed)', '▼  instruction (messages)', '▲  report (messages)',
  '●•∙·  instruction, moving down', '●•∙·  report, moving up', '┬─  second mate junction', '│  lane',
]

test('the legend has one row per symbol, mark then meaning', () => {
  const rows = legendRows('default')
  expect(rows).toHaveLength(13)
  expect(rows.slice(0, 12).map(textOf)).toEqual(MEANINGS)
  expect(textOf(rows[12])).toBe('alpha-mate  name colour = its deck')
})

test('every row is drawn in the colours of the preset', () => {
  for (const name of PRESET_NAMES) {
    const t: any = (PRESETS as any)[name]
    const rows = legendRows(name)
    expect([1, 2, 3, 4, 5].map((i) => colourOf(rows[i], 0))).toEqual([t.working.text, t.idle.text, t.waiting.text, t.stopped.text, t.idle.text]) // finished has no colour of its own: the idle one
    expect(colourOf(rows[6], 0)).toBe(t.down.text)
    expect(colourOf(rows[7], 0)).toBe(t.up.text)
    for (const [i, dir] of [[8, 'down'], [9, 'up']] as const) {
      const cs = [0, 1, 2, 3].map((j) => colourOf(rows[i], j))
      expect(cs[0]).toBe(hex(t[dir].rgb)) // the head is the full colour of the dot
      expect(new Set(cs).size).toBe(4) // and the trail fades
    }
    expect(colourOf(rows[11], 0)).toBe(t.lane.text)
    const mate = rows[12].children[0].props
    expect(mate.color).toBe(t.identity[0]?.text) // the colour of the first deck, or none
    expect(colourOf(rows[10], 0)).toBe(t.identity[0]?.text ?? t.lane.text)
  }
  expect(colourOf(legendRows('default')[12], 0)).toBe('#d75fd7')
  expect(colourOf(legendRows('monochrome')[12], 0)).toBeUndefined()
  expect(textOf(legendRows('monochrome')[12])).toBe('alpha-mate  no colour of its own here')
  expect(legendRows('default')[8].children[0].props.color).not.toBe(legendRows('high-contrast')[8].children[0].props.color)
})

test('every legend row fits the pane at 50, 45, 30 and 24 columns', () => {
  for (const name of PRESET_NAMES) for (const cols of [50, 45, 30, 24]) {
    for (const row of new Legend((PRESETS as any)[name]).draw(table, cols) as any[]) {
      expect(width(textOf(row))).toBeLessThanOrEqual(cols)
      expect(row.props.wrap).toBe('truncate-end')
    }
  }
})

test('the settings pane ends with a Legend… button after the sample, and its rows are PICKER_ROWS', () => {
  const tree: any = settingsPane(table, { saved: 'default', picked: 'default', cols: 50, press: () => {} })
  const kids = tree.children.filter((n: any) => n.props?.position !== 'absolute') // the cards of the rows come after the button
  const last = kids.at(-1)
  expect(last.type).toBe('Button')
  expect(last.props).toMatchObject({ key: 'legend', label: 'Legend…', plain: true })
  expect(kids.findIndex((n: any) => /^── sample:/.test(textOf(n)))).toBeLessThan(kids.length - 1)
  expect(treeRows(tree)).toBe(PICKER_ROWS) // equal, not a floor
  expect(PICKER_ROWS).toBe(16)
  expect(walk(tree).some((n: any) => /^── legend/.test(textOf(n)))).toBe(false)
})

test('Enter on Legend… calls pressLegend, and the button holds the ring at once when the ring is on it', () => {
  let pressed = 0
  const at = (focused: string) => walk(settingsPane(table, settingsProps({ pressLegend: () => pressed++, focused }))).find((n: any) => n.type === 'Button' && n.props.key === 'legend')
  at('').props.onPress()
  expect(pressed).toBe(1)
  expect(at('').props.autoFocus).toBeUndefined()
  expect(at('legend').props.autoFocus).toBe(true) // the pane that comes back from the legend puts the ring on the button
})

test('exactly one element holds the ring at the opening: the saved preset, or Legend… when the pane comes back from the legend', () => {
  const autos = (focused: string) => walk(settingsPane(table, settingsProps({ saved: 'monochrome', picked: 'monochrome', focused }))).filter((n: any) => n.type === 'Button' && n.props.autoFocus).map((n: any) => n.props.key)
  expect(autos('')).toEqual(['preset:monochrome'])
  expect(autos('preset:monochrome')).toEqual(['preset:monochrome'])
  expect(autos('legend')).toEqual(['legend']) // the live run showed the preset winning when both had it
})

test('the legend pane has a title, a hint, the 13 rows and a Back button, in the colours of the preset, at every width', () => {
  for (const name of PRESET_NAMES) for (const cols of [24, 50, 140]) {
    const tree: any = legendPane(table, { theme: (PRESETS as any)[name], cols })
    const lines = tree.children.map(textOf)
    expect(lines[0]).toBe(width('⎈ QUARTERDECK LEGEND') <= cols ? '⎈ QUARTERDECK LEGEND' : lines[0])
    expect(lines[1].startsWith('Enter or Esc')).toBe(true)
    expect(treeRows(tree)).toBe(LEGEND_ROWS) // the rows drawn, not the children
    expect(tree.children.at(-1).props).toMatchObject({ key: 'back', label: '← Back', autoFocus: true })
    for (const l of lines) expect(width(l)).toBeLessThanOrEqual(cols)
  }
  const rows = (legendPane(table, { theme: PRESETS.monochrome!, cols: 50 }) as any).children.slice(2, 15).map(textOf)
  expect(rows[12]).toBe('alpha-mate  no colour of its own here') // monochrome has no identity colour
  expect(rows[0]).toBe('⎈  firstmate')
})

// --- the legend in its own pane: Enter opens it, Esc comes back ---

const PICK = { ...RENDER, requestId: SETTINGS_PANE, props: { ...RENDER.props, bodyColumns: 50 } }
const LEG = { ...RENDER, requestId: LEGEND_PANE, props: { ...RENDER.props, bodyColumns: 50 } }
const SETTINGS = { ...COMMAND, command: 'quarterdeck-settings' }

test('Enter on Legend… opens the legend pane focused and closes the settings pane, started together', async ($, on) => {
  const w = world(on, { now: 0 })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  const ui = await $.ui.mount({ ...PICK, surface: 'terminal' })
  await ui.press({ key: 'legend' })
  await ui.unmount()
  expect(w.journal.opens.map((o) => o.id)).toEqual([SETTINGS_PANE, LEGEND_PANE])
  expect(w.journal.opens[1]).toMatchObject({ focus: true, closeOnEscape: true, rows: LEGEND_ROWS })
  expect(w.pane.ups.has(LEGEND_PANE)).toBe(true)
  expect(w.pane.ups.has(SETTINGS_PANE)).toBe(false)
  expect(w.stored).toEqual({}) // nothing is saved
  expect(w.journal.writes).toBe(0)
  const lv = await $.ui.mount({ ...LEG, surface: 'terminal' })
  expect(await lv.find({ type: 'Text', text: /name colour = its deck/ })).toBeDefined()
  await lv.unmount()
})

test('Enter on Legend…: the legend opens in the same tick the settings pane is closed, not after the close is waited for', async ($, on) => {
  let release = () => {}
  const w = world(on, { now: 0, holdClose: new Promise<void>((r) => (release = r)) })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  const ui = await $.ui.mount({ ...PICK, surface: 'terminal' })
  await ui.press({ key: 'legend' })
  await w.clock.advance(0)
  expect(w.journal.closed).toBe(1) // the close has started and is still pending
  expect(w.journal.opens.map((o) => o.id)).toEqual([SETTINGS_PANE, LEGEND_PANE]) // the legend open did not wait for it
  release()
  await w.clock.advance(0)
  await ui.unmount()
  expect(w.pane.ups.has(LEGEND_PANE)).toBe(true)
  expect(w.pane.ups.has(SETTINGS_PANE)).toBe(false)
})

test('the legend pane is drawn in the saved preset, not the one the ring left', async ($, on) => {
  world(on, { now: 0, store: { colours: 'monochrome' } })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'preset:high-contrast' } as never)
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'legend' } as never) // leaving the Preset row puts the preview back to saved
  const ui = await $.ui.mount({ ...PICK, surface: 'terminal' })
  await ui.press({ key: 'legend' })
  await ui.unmount()
  const lv = await $.ui.mount({ ...LEG, surface: 'terminal' })
  expect(await lv.find({ type: 'Text', text: /no colour of its own here/ })).toBeDefined()
  await lv.unmount()
})

async function inLegend($: any, on: any) {
  const w = world(on, { now: 0 })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  const ui = await $.ui.mount({ ...PICK, surface: 'terminal' })
  await ui.press({ key: 'legend' })
  await ui.unmount()
  return w
}

test('Enter on ← Back closes the legend and brings the settings pane back focused, with the ring on Legend…', async ($, on) => {
  const w = await inLegend($, on)
  const lv = await $.ui.mount({ ...LEG, surface: 'terminal' })
  expect((await lv.find({ type: 'Button', key: 'back' }))?.props.autoFocus).toBe(true) // Back holds the ring at once: Enter goes back
  await lv.press({ key: 'back' })
  await lv.unmount()
  expect(w.pane.ups.has(LEGEND_PANE)).toBe(false)
  expect(w.pane.ups.has(SETTINGS_PANE)).toBe(true)
  expect(w.journal.opens.at(-1)).toMatchObject({ id: SETTINGS_PANE, focus: true, closeOnEscape: true, rows: PICKER_ROWS })
  const back = await $.ui.mount({ ...PICK, surface: 'terminal' })
  expect((await back.find({ type: 'Button', key: 'legend' }))?.props.autoFocus).toBe(true)
  await back.unmount()
  w.escape(SETTINGS_PANE) // a second Esc closes the settings pane for good
  expect(w.pane.ups.size).toBe(0)
  expect(w.stored).toEqual({}) // nothing is saved on the round trip
})

test('IF the host does not place the settings pane on the way back, THEN it is closed again and nothing hidden is left', async ($, on) => {
  const w = await inLegend($, on)
  w.refuse.add(SETTINGS_PANE)
  const lv = await $.ui.mount({ ...LEG, surface: 'terminal' })
  await lv.press({ key: 'back' })
  await lv.unmount()
  expect(w.pane.ups.size).toBe(0) // the legend is gone and so is the unplaced settings pane
  await w.clock.advance(10_000)
  expect(w.pane.ups.size).toBe(0)
})

// The Esc path: the ui.close hook calls backFromLegend with the close it started. The test engine cannot raise a close by the
// person, so the function is run with a recording `$`; the live run covers the real Esc.
function recorder(placed: boolean) {
  const calls: string[] = []
  const $: any = {
    ui: { open: async (a: any) => (calls.push('open ' + a.id), { isPlaced: placed }), close: async (a: any) => void calls.push('close ' + a.id), invalidate: () => {} },
    clock: { now: async () => 0, after: () => ({ cancel() {} }) },
  }
  return { $, calls }
}

test('Esc on the legend: the settings pane is opened in the same tick as the close is waited for, and kept when placed', async () => {
  const { $, calls } = recorder(true)
  const closing = Promise.resolve().then(() => void calls.push('legend closed'))
  const done = backFromLegend($, closing)
  expect(calls).toEqual(['open quarterdeck-settings']) // started before any await
  await done
  expect(calls).toEqual(['open quarterdeck-settings', 'legend closed'])
})

test('Esc on the legend: IF the settings pane is not placed (below 110 columns), THEN it is closed again', async () => {
  const { $, calls } = recorder(false)
  await backFromLegend($, Promise.resolve())
  expect(calls).toEqual(['open quarterdeck-settings', 'close quarterdeck-settings'])
})

test('IF the host does not place the legend, THEN it is closed and the settings pane comes back, with no hidden pane', async ($, on) => {
  const w = world(on, { now: 0 })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  w.refuse.add(LEGEND_PANE)
  const ui = await $.ui.mount({ ...PICK, surface: 'terminal' })
  await ui.press({ key: 'legend' })
  await ui.unmount()
  expect([...w.pane.ups]).toEqual([SETTINGS_PANE]) // the legend is gone and the settings pane is open
  expect(w.journal.opens.map((o) => o.id)).toEqual([SETTINGS_PANE, LEGEND_PANE, SETTINGS_PANE])
  await $.command.run(SETTINGS) // the next command closes the settings pane: one command, not two
  expect(w.pane.ups.size).toBe(0)
})

test('a refused close of the legend while the settings pane opens is not an unhandled rejection', async () => {
  const $: any = {
    ui: { open: async () => { throw new Error('refused') }, close: async () => {}, invalidate: () => {} },
    clock: { now: async () => 0, after: () => ({ cancel() {} }) },
  }
  const closing = Promise.reject(new Error('close refused'))
  await backFromLegend($, closing) // the open fails first: the close rejection must be handled
  await new Promise((r) => setTimeout(r, 0)) // a rejection nobody handles would fail the run here
})

test('the command while the legend is open closes it and does not bring the settings pane back', async ($, on) => {
  const w = world(on, { now: 0 })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  const ui = await $.ui.mount({ ...PICK, surface: 'terminal' })
  await ui.press({ key: 'legend' })
  await ui.unmount()
  await $.command.run(SETTINGS)
  expect(w.pane.ups.size).toBe(0)
  expect(w.journal.opens.map((o) => o.id)).toEqual([SETTINGS_PANE, LEGEND_PANE])
})
