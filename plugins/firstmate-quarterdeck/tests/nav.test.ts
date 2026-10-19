// Round 4, item 5: the settings pane is walked with the focus ring. The engine gives a pane no key name: Up, Down, Left,
// Right and Tab all move the ring to the next or previous Button, and the mod hears only `ui.focus`. These tests drive that
// event (`$.ui.focus`), Enter (`ui.press`) and Escape.
import { expect, test } from 'claude-code/testing'
import { FRAME_MS } from '../hooks/view/anim.js'
import { BLINK_NAMES, SPEED_NAMES, STYLE_NAMES } from '../hooks/view/blink.js'
import { PRESET_NAMES, PRESETS } from '../hooks/view/theme.js'
import { REFRESH_NAMES } from '../hooks/model/refresh.js'
import { TIME_NAMES } from '../hooks/model/time.js'
import { BOX_NAMES } from '../hooks/model/box.js'
import { PICKER_ROWS, SETTINGS_PANE, settingsPane, treeRows } from '../hooks/view/settings-pane.js'
import { width } from '../hooks/view/width.js'
import { COMMAND, NOW, RENDER, START, world } from './helpers/host.ts'
import { textOf, walk } from './helpers/tree.ts'
import { buttonTable as table, settingsProps } from './helpers/ui.ts'

const SETTINGS = { ...COMMAND, command: 'quarterdeck-settings' }
const pickerAt = (bodyColumns: number) => ({ ...RENDER, requestId: SETTINGS_PANE, props: { ...RENDER.props, bodyColumns } })
const PICKER = pickerAt(50)
const ORDER = [...PRESET_NAMES.map((n) => 'preset:' + n), ...TIME_NAMES.map((n) => 'time:' + n), ...BOX_NAMES.map((n) => 'box:' + n), ...BLINK_NAMES.map((n) => 'blink:' + n), ...SPEED_NAMES.map((n) => 'speed:' + n), ...STYLE_NAMES.map((n) => 'style:' + n), ...REFRESH_NAMES.map((n) => 'refresh:' + n), 'legend']
const texts = (tree: any) => walk(tree).filter((n) => n.type === 'Text').map(textOf)

async function opened($: any, on: any, store: Record<string, unknown> = {}) {
  const w = world(on, { now: NOW, store })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  return w
}
const render = ($: any, cols = 50) => $.ui.render(pickerAt(cols) as never)
const sampleTitle = async ($: any) => texts(await render($)).find((l) => l.startsWith('── sample: '))!
const sampleName = async ($: any) => walk(await render($)).find((n) => n.type === 'Text' && n.props?.bold && textOf(n) === 'alpha-mate')?.props

// --- the hint says what the keys do ---

test('the hint names the keys the ring really takes: Up, Down and Tab move, Enter saves, Esc closes, and no Left or Right', () => {
  const at = (cols: number) => texts(settingsPane(table, { saved: 'default', picked: 'default', cols, press: () => {} })).slice(1, 3)
  expect(at(50)).toEqual(['↑↓ Tab move · Enter save · Esc close', expect.stringMatching(/Preset/)])
  expect(at(50).join(' ')).not.toMatch(/section|choice|row|←|→/i) // it does not promise a section jump or a row move of its own
  for (const cols of [24, 37, 38, 77, 140]) {
    const hint = texts(settingsPane(table, { saved: 'default', picked: 'default', cols, press: () => {} })).filter((l) => /Enter/.test(l) || /↑↓/.test(l))
    expect(hint.join(' ')).toContain('↑↓ Tab move')
    expect(hint.join(' ')).toContain('Enter save')
    expect(hint.join(' ')).toContain('Esc close')
    for (const l of hint) expect(width(l)).toBeLessThanOrEqual(cols)
  }
  expect(texts(settingsPane(table, { saved: 'default', picked: 'default', cols: 24, press: () => {} })).slice(1, 3)).toEqual(['↑↓ Tab move', 'Enter save · Esc close']) // two lines when narrow
})

test('the hint says the arrows scroll while the pane is taller than its window, and that they walk when it fits', async ($, on) => {
  const base = settingsProps()
  expect(treeRows(settingsPane(table, base) as never)).toBe(PICKER_ROWS)
  const hint = (bodyRows?: number) => texts(settingsPane(table, { ...base, bodyRows }))[1]
  expect(hint(PICKER_ROWS)).toBe('↑↓ Tab move · Enter save · Esc close') // it fits: the arrows walk
  expect(hint(undefined)).toBe('↑↓ Tab move · Enter save · Esc close')
  expect(hint(16)).toBe('↑↓ Tab move · Enter save · Esc close') // the usual window of about 16 rows holds the whole pane
  expect(hint(PICKER_ROWS - 1)).toBe('Tab move · ↑↓ scroll · Enter save · Esc close') // one row short: the arrows scroll
  expect(hint(10)).toBe('Tab move · ↑↓ scroll · Enter save · Esc close')
  for (const cols of [24, 37, 50, 140]) for (const bodyRows of [10, 200]) for (const l of texts(settingsPane(table, { ...base, cols, bodyRows }))) expect(width(l)).toBeLessThanOrEqual(cols)
  await opened($, on) // through the mod: the window the host reports is `scroll.bodyRows`
  const at = async (bodyRows: number) => texts(await $.ui.render({ ...PICKER, props: { ...PICKER.props, scroll: { offset: 0, bodyRows } } }))[1]
  expect(await at(10)).toBe('Tab move · ↑↓ scroll · Enter save · Esc close')
  expect(await at(16)).toBe('↑↓ Tab move · Enter save · Esc close')
  expect(await at(60)).toBe('↑↓ Tab move · Enter save · Esc close')
})

// --- the order of the ring ---

test('the ring walks every choice in the order of the pane: the Preset, Time and Box rows, the Blink, Speed, Style and Refresh rows, then the Legend… button, at every width', () => {
  for (const cols of [24, 50, 77, 140]) {
    const tree = settingsPane(table, { saved: 'default', picked: 'default', cols, press: () => {} })
    expect(walk(tree).filter((n) => n.type === 'Button').map((b) => b.props.key)).toEqual(ORDER) // wrapped rows keep the order
  }
})

// --- the preview follows the focus ---

test('the sample shows each focused choice at once: colours, blink time, speed and style', async ($, on) => {
  await opened($, on)
  for (const name of PRESET_NAMES) {
    await $.ui.focus({ requestId: SETTINGS_PANE, key: 'preset:' + name } as never)
    expect(await sampleTitle($)).toContain('sample: ' + (PRESETS as any)[name].label)
  }
  for (const name of BLINK_NAMES) {
    await $.ui.focus({ requestId: SETTINGS_PANE, key: 'blink:' + name } as never)
    expect(await sampleTitle($)).toContain('blink ' + name)
  }
  for (const name of SPEED_NAMES) {
    await $.ui.focus({ requestId: SETTINGS_PANE, key: 'speed:' + name } as never)
    expect(await sampleTitle($)).toContain(name + 'ms')
  }
  for (const name of STYLE_NAMES) {
    await $.ui.focus({ requestId: SETTINGS_PANE, key: 'style:' + name } as never)
    expect(await sampleTitle($)).toContain('ms ' + name + ' ')
  }
})

test('a row that the ring leaves without Enter goes back to its saved value, and so does the sample', async ($, on) => {
  await opened($, on, { colours: 'high-contrast', blink: '3s', blinkSpeed: '1000', blinkStyle: 'dim', refresh: '5s' })
  expect(await sampleTitle($)).toContain('sample: high-contrast · blink 3s 1000ms dim') // the saved values at the opening
  for (const cols of [24, 50, 140]) expect(width(texts(await render($, cols)).find((l) => l.startsWith('── sample: '))!)).toBe(cols) // the title fills the line exactly
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'preset:monochrome' } as never)
  expect(await sampleTitle($)).toContain('sample: monochrome · blink 3s 1000ms dim')
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'blink:1s' } as never) // leaves the preset row: back to high-contrast
  expect(await sampleTitle($)).toContain('sample: high-contrast · blink 1s 1000ms dim')
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'speed:250' } as never) // leaves the Blink row: back to 3s
  expect(await sampleTitle($)).toContain('sample: high-contrast · blink 3s 250ms dim')
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'style:reverse' } as never) // leaves the Speed row: back to 1000
  expect(await sampleTitle($)).toContain('blink 3s 1000ms reverse')
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'refresh:1s' } as never) // leaves the Style row: back to dim
  expect(await sampleTitle($)).toContain('blink 3s 1000ms dim')
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'blink:1s' } as never)
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'legend' } as never) // the Legend… button is no row of choices: every row is saved again
  expect(await sampleTitle($)).toContain('sample: high-contrast · blink 3s 1000ms dim')
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'close' } as never) // one of the engine's own stops (its close mark): every row is saved again
  expect(await sampleTitle($)).toContain('sample: high-contrast · blink 3s 1000ms dim')
})

// --- Enter and Escape ---

test('Enter saves the focused choice of each row, writes that one key only and closes the pane', async ($, on) => {
  const rows: [string, string, unknown][] = [
    ['preset:high-contrast', 'colours', 'high-contrast'],
    ['blink:5s', 'blink', '5s'],
    ['speed:250', 'blinkSpeed', '250'],
    ['style:bold', 'blinkStyle', 'bold'],
    ['refresh:10s', 'refresh', '10s'],
  ]
  const { stored, journal } = await opened($, on)
  let saved = 0
  for (const [key, store, value] of rows) {
    if (saved) await $.command.run(SETTINGS) // the last Enter closed the pane: open it again
    await $.ui.focus({ requestId: SETTINGS_PANE, key } as never)
    const ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
    await ui.press({ key })
    await ui.unmount()
    saved += 1
    expect(stored[store]).toBe(value) // the focused choice
    expect(Object.keys(stored)).toHaveLength(saved) // that one key only
    expect(journal.closed).toBe(saved) // the pane closed
    expect(journal.writes).toBe(0)
  }
})

test('IF the write is refused, THEN a choice of any row leaves the pane open, the saved mark where it was and nothing applied', async ($, on) => {
  const refuse = ((name: string, ...rest: unknown[]) => (name === 'store.set' ? on('store.set', async () => ({ deny: 'read only' })) : (on as any)(name, ...rest))) as typeof on
  const w = world(refuse, { now: NOW })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  const marks = async () => walk(await render($)).filter((n) => n.type === 'Button' && / ✓$/.test(n.props.label)).map((n) => n.props.label)
  const before = await marks()
  expect(before).toHaveLength(7) // one saved mark in each row
  for (const key of ['preset:high-contrast', 'time:relative', 'box:8', 'blink:5s', 'speed:250', 'style:bold', 'refresh:10s']) {
    await $.ui.focus({ requestId: SETTINGS_PANE, key } as never)
    const ui = await $.ui.mount({ ...pickerAt(50), surface: 'terminal' })
    await ui.press({ key })
    await ui.unmount()
    expect(w.journal.closed).toBe(0) // the pane stays open
    expect(w.pane.ups.has(SETTINGS_PANE)).toBe(true)
    expect(w.stored).toEqual({})
  }
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'legend' } as never) // the ring leaves the rows: the sample shows what is saved
  expect(await marks()).toEqual(before) // no saved mark moved: nothing was applied
  expect(await sampleTitle($)).toContain('sample: default · blink 2s')
})

test('Escape closes the pane with nothing saved, after any walk of the ring, and stops the sample', async ($, on) => {
  const { stored, journal, escape, clock } = await opened($, on)
  for (const key of ['preset:monochrome', 'blink:5s', 'speed:250', 'style:dim', 'refresh:10s', 'preset:colour-blind']) await $.ui.focus({ requestId: SETTINGS_PANE, key } as never)
  escape(SETTINGS_PANE) // Escape drops the pane without the close hook
  await clock.advance(3000) // the sample timer notices the pane is gone
  const n = journal.invalidations
  await clock.advance(10000)
  expect(stored).toEqual({}) // nothing saved
  expect(journal.writes).toBe(0)
  expect(journal.invalidations).toBe(n) // no timer is left
  await $.command.run(SETTINGS) // a new opening starts from the saved values
  expect(await sampleTitle($)).toContain('sample: default · blink 2s 500ms pulse')
})

// --- a focus event during a blink ---

test('a focus event in the middle of a blink restarts the sample blink in the focused style and ends it on normal', async ($, on) => {
  const { clock } = await opened($, on, { blink: '2s' })
  await clock.advance(700) // the opening blink is part way (pulse, 500 ms steps)
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'style:dim' } as never)
  expect((await sampleName($)).dimColor).toBe(true) // restarted: on at once, in dim
  await clock.advance(FRAME_MS)
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'style:bold' } as never) // a second event right after
  expect((await sampleName($)).underline).toBe(true)
  await clock.advance(500)
  expect((await sampleName($)).underline).toBeUndefined() // off step
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'refresh:2s' } as never) // leaves the Style row mid-blink: back to the saved pulse, restarted
  expect((await sampleName($)).color).toBe(PRESETS.default!.down.text)
  await clock.advance(2000)
  expect(await sampleName($)).toMatchObject({ bold: true, color: '#d75fd7' }) // the end is normal
  expect((await sampleName($)).underline).toBeUndefined()
  expect((await sampleName($)).dimColor).toBeUndefined()
})

// --- the row marker follows the ring ---

test('a marker ▸ shows the row that holds the ring, and moves with it', async ($, on) => {
  await opened($, on)
  const marked = async (cols = 50) => walk(await render($, cols)).filter((n) => n.type === 'Text' && /^▸ /.test(textOf(n))).map(textOf)
  expect((await marked()).map((l) => l.trim())).toEqual(['▸ Preset']) // the ring is on the saved preset at the opening
  for (const [key, label] of [['blink:2s', 'Blink'], ['speed:500', 'Speed'], ['style:pulse', 'Style'], ['refresh:2s', 'Refresh']]) {
    await $.ui.focus({ requestId: SETTINGS_PANE, key } as never)
    expect((await marked()).map((l) => l.trim())).toEqual(['▸ ' + label]) // one marker, on that row
  }
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'preset:monochrome' } as never)
  expect((await marked()).map((l) => l.trim())).toEqual(['▸ Preset'])
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'legend' } as never)
  expect(await marked()).toEqual([]) // the Legend… button has no row marker
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'speed:1000' } as never)
  expect((await marked(24)).map((l) => l.trim())).toEqual(['▸ Speed']) // narrow: the label has its own line
  expect((await marked(140)).map((l) => l.trim())).toEqual(['▸ Speed'])
})

// --- widths: the same walk and a fitting pane at 24, 50 and 140 columns ---

test('at 24, 50 and 140 columns the ring walk, the marker and the preview hold and no line is wider than the pane', async ($, on) => {
  await opened($, on)
  for (const cols of [24, 50, 140]) {
    for (const key of ORDER) {
      await $.ui.focus({ requestId: SETTINGS_PANE, key } as never)
      const tree = await render($, cols)
      for (const l of texts(tree)) expect(width(l)).toBeLessThanOrEqual(cols)
      expect(walk(tree).filter((n) => n.type === 'Button').map((b) => b.props.key)).toEqual(ORDER)
    }
  }
})
