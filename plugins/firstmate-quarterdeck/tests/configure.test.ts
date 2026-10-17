// /quarterdeck-configure: the presets, the picker drawing, the command, the stored choice.
import { expect, test } from 'claude-code/testing'
import { CONFIGURE_PANE, configurePane, sampleView } from '../hooks/configure.js'
import { quarterdeck } from '../hooks/draw.js'
import { FRAME_MS } from '../hooks/anim.js'
import { DIR, STATE } from '../hooks/layout.js'
import { PRESETS, PRESET_NAMES, ROLES, presetName, themeOf } from '../hooks/theme.js'
import { COMMAND, RENDER, START, world } from './support.ts'

const NOW = Date.UTC(2026, 0, 2, 10, 0, 0)
const CONFIGURE = { ...COMMAND, command: 'quarterdeck-configure' }
const PICKER = { ...RENDER, requestId: CONFIGURE_PANE, props: { ...RENDER.props, bodyColumns: 50 } }
const hexOf = (n: number) => '#' + n.toString(16).padStart(6, '0')

// --- presets ---

test('there are 4 presets, each colours every role and none repeats another', () => {
  expect(PRESET_NAMES).toEqual(['default', 'high-contrast', 'colour-blind', 'monochrome'])
  expect(PRESET_NAMES.map((n) => PRESETS[n as keyof typeof PRESETS].label)).toEqual(['default', 'high-contrast', 'colour-blind safe', 'monochrome'])
  for (const n of PRESET_NAMES) for (const r of ROLES) {
    const c = (PRESETS as any)[n][r]
    expect(typeof c.text).toBe('string')
    expect(Number.isInteger(c.rgb) && c.rgb >= 0 && c.rgb <= 0xffffff).toBe(true)
  }
  const sig = PRESET_NAMES.map((n) => ROLES.map((r) => (PRESETS as any)[n][r].rgb).join())
  expect(new Set(sig).size).toBe(4)
})

test('the colour-blind preset keeps the four states and the two directions apart, and monochrome is gray only', () => {
  const cb = PRESETS['colour-blind']
  expect(new Set([cb.working, cb.idle, cb.waiting, cb.stopped].map((c) => c.rgb)).size).toBe(4)
  expect(cb.down.rgb).not.toBe(cb.up.rgb)
  const [r, g, b] = [0, 8, 16].map((s) => (PRESETS.monochrome.working.rgb >> s) & 255)
  expect(r === g && g === b).toBe(true)
  for (const role of ROLES) {
    const v = (PRESETS.monochrome as any)[role].rgb
    expect([v & 255, (v >> 8) & 255, (v >> 16) & 255].every((x, _, a) => x === a[0])).toBe(true)
  }
})

test('names resolve with aliases, and an unknown name or a bad stored value gives the default', () => {
  expect(presetName('High-Contrast')).toBe('high-contrast')
  expect(presetName(' colour-blind-safe ')).toBe('colour-blind')
  expect(presetName('color-blind')).toBe('colour-blind')
  for (const bad of ['', 'neon', undefined, null, 7, '__proto__', 'constructor', 'toString']) expect(presetName(bad as never)).toBeNull()
  expect(themeOf('neon')).toBe(PRESETS.default)
  expect(themeOf('monochrome')).toBe(PRESETS.monochrome)
})

test('the marks do not change with the preset', () => {
  expect(Object.values(STATE).map((s: any) => s.mark)).toEqual(['●', '○', '◆', '✖'])
  expect([DIR.down.mark, DIR.up.mark]).toEqual(['▼', '▲'])
})

// --- the picker drawing, pure ---

const table = {
  Box: (p: any) => ({ type: 'Box', props: p, children: p.children }),
  Text: (p: any) => ({ type: 'Text', props: p, children: p.children }),
  Raster: (p: any) => ({ type: 'Raster', props: p }),
  Button: (p: any) => ({ type: 'Button', props: p }),
}
const walk = (n: any, out: any[] = []): any[] => {
  if (typeof n === 'string') return out
  out.push(n)
  ;(n.children ?? []).forEach((c: any) => walk(c, out))
  return out
}
const textOf = (n: any): string => (typeof n === 'string' ? n : (n.children ?? []).map(textOf).join(''))
const cellsOf = (b64: string) => new Uint32Array(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer)

test('the picker lists the 4 presets as buttons, and the saved one holds the focus', () => {
  const tree = configurePane(table as never, { saved: 'monochrome', picked: 'monochrome', cols: 50, press: () => {} })
  const buttons = walk(tree).filter((n) => n.type === 'Button')
  expect(buttons.map((b) => b.props.key)).toEqual(PRESET_NAMES.map((n) => 'preset:' + n))
  expect(buttons.map((b) => b.props.autoFocus)).toEqual([undefined, undefined, undefined, true])
  expect(buttons.map((b) => b.props.label)).toEqual(['default', 'high-contrast', 'colour-blind safe', 'monochrome  (saved)'])
})

test('the sample draws every mark and the lanes in the highlighted preset, and nothing in another', () => {
  for (const name of PRESET_NAMES) {
    const theme = (PRESETS as any)[name]
    const tree = configurePane(table as never, { saved: 'default', picked: name, cols: 50, press: () => {} })
    const nodes = walk(tree)
    const text = nodes.filter((n) => n.type === 'Text').map(textOf).join('\n')
    for (const mark of ['⎈', '●', '○', '◆', '✖', '▼', '▲']) expect(text).toContain(mark)
    const colours = new Set(nodes.filter((n) => n.type === 'Text' && n.props.color).map((n) => n.props.color))
    for (const role of ['working', 'idle', 'waiting', 'stopped', 'down', 'up']) expect(colours.has(theme[role].text)).toBe(true)
    const lanes = nodes.find((n) => n.type === 'Raster')!
    const fg = new Set(Array.from(cellsOf(lanes.props.cells)).filter((_, i) => i % 3 === 1))
    expect(fg.has(theme.lane.rgb)).toBe(true) // the lane
    expect(fg.has(theme.down.rgb)).toBe(true) // a flight down
    expect(fg.has(theme.up.rgb)).toBe(true) // a flight up
    expect(text).toContain('sample: ' + theme.label)
  }
})

test('the sample is a real quarterdeck drawing: lanes, a turn at each mate, and it fits the pane', () => {
  for (const cols of [50, 45, 30]) {
    const v = sampleView(PRESETS.default, cols)
    const tree = quarterdeck(table as never, v)
    const lines = walk(tree).filter((n) => n.type === 'Text').map(textOf)
    for (const l of lines) expect([...l].length).toBeLessThanOrEqual(cols)
  }
  const rows = (walk(quarterdeck(table as never, sampleView(PRESETS.default, 50))).find((n) => n.type === 'Raster')!).props.rows
  expect(rows).toBe(1 + 3 + 2) // fan-out, alpha-mate and its 2 workers, beta-mate and its worker
})

// --- the command and the pane ---

test('/quarterdeck-configure opens a focused picker, and a repeat closes it', async ($, on) => {
  const { journal } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(CONFIGURE)
  expect(journal.opens).toHaveLength(1)
  expect(journal.opens[0]).toMatchObject({ id: CONFIGURE_PANE, focus: true, closeOnEscape: true })
  await $.command.run(CONFIGURE)
  expect(journal.closed).toBe(1)
  expect(journal.opened).toBe(1)
})

test('the picker pane draws 4 buttons and the sample follows the focus ring', async ($, on) => {
  world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(CONFIGURE)
  let ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  expect((await ui.findAll({ type: 'Button' })).length).toBe(4)
  expect(await ui.find({ type: 'Text', text: /sample: default/ })).toBeDefined()
  await ui.unmount()
  await $.ui.focus({ requestId: CONFIGURE_PANE, key: 'preset:monochrome' })
  ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /sample: monochrome/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /sample: default/ })).toBeUndefined()
  await ui.unmount()
})

test('Enter on a preset saves it in the store, closes the picker and recolours the live pane', async ($, on) => {
  const { journal, clock, stored } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(CONFIGURE)
  const ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  await ui.press({ key: 'preset:high-contrast' })
  await ui.unmount()
  expect(stored.colours).toBe('high-contrast')
  expect(journal.closed).toBe(1)
  expect(journal.writes).toBe(0) // the mod writes no record: the store holds the one choice
  await $.command.run(COMMAND)
  await clock.advance(0)
  const tree = JSON.stringify(await $.ui.render({ ...RENDER, props: { ...RENDER.props } } as never))
  expect(tree).toContain('"color":"#00ff00"') // working mate, in the high-contrast green
  expect(tree).not.toContain('"color":"green"')
})

test('/quarterdeck-configure <name> sets a preset at once, and a wrong name changes nothing', async ($, on) => {
  const { journal, stored } = world(on, { now: NOW })
  await $.session.start(START)
  expect((await $.command.run({ ...CONFIGURE, args: 'colour-blind' })).text).toBe('quarterdeck: colours set to colour-blind safe')
  expect(stored.colours).toBe('colour-blind')
  expect((await $.command.run({ ...CONFIGURE, args: 'Monochrome' })).text).toMatch(/monochrome/)
  const bad = await $.command.run({ ...CONFIGURE, args: 'neon' })
  expect(bad.text).toBe('usage: /quarterdeck-configure [default|high-contrast|colour-blind|monochrome]')
  expect(stored.colours).toBe('monochrome')
  expect(journal.opened).toBe(0) // a name never opens the picker
  expect(journal.writes).toBe(0)
})

test('the choice survives a restart: a new session draws the stored preset', async ($, on) => {
  const { clock } = world(on, { now: NOW, store: { colours: 'monochrome' } })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  const tree = JSON.stringify(await $.ui.render({ ...RENDER } as never))
  expect(tree).toContain(`"color":"${hexOf(PRESETS.monochrome.working.rgb)}"`)
  expect(tree).not.toContain('"color":"green"')
  await $.command.run({ ...CONFIGURE, args: 'high-contrast' })
  await $.command.run(COMMAND) // close
  await $.session.start(START) // a restart reads the store again
  await $.command.run(COMMAND)
  await clock.advance(0)
  expect(JSON.stringify(await $.ui.render({ ...RENDER } as never))).toContain('"color":"#00ff00"')
})

test('a stored value that names no preset draws the default', async ($, on) => {
  const { clock } = world(on, { now: NOW, store: { colours: 'neon' } })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  expect(JSON.stringify(await $.ui.render({ ...RENDER } as never))).toContain('"color":"green"')
})

test('a flight in the air takes the new colour, and the demo draws the saved preset', async ($, on) => {
  const { clock, journal } = world(on, { now: NOW, store: { colours: 'high-contrast' }, env: { FM_QUARTERDECK_HOME: '' } })
  await $.session.start(START)
  await $.command.run({ ...COMMAND, command: 'quarterdeck-demo' })
  await clock.advance(1000)
  await clock.advance(FRAME_MS * 3)
  const fgs = (b: any) => new Set(Array.from(cellsOf(b.cells)).filter((_, i) => i % 3 === 1))
  expect(journal.blits.some((b) => fgs(b).has(PRESETS['high-contrast'].down.rgb))).toBe(true) // the first instruction, in high-contrast cyan
  expect(journal.blits.some((b) => fgs(b).has(PRESETS.default.down.rgb))).toBe(false)
  const before = journal.blits.length
  await $.command.run({ ...CONFIGURE, args: 'monochrome' })
  await clock.advance(FRAME_MS * 2)
  expect(journal.blits.length).toBeGreaterThanOrEqual(before)
  const seen = journal.blits.slice(before).flatMap((b) => [...fgs(b)])
  expect(seen).not.toContain(PRESETS['high-contrast'].down.rgb) // an old-colour flight is not painted after the change
})

test('the mod stays view only while the picker runs', async ($, on) => {
  const { journal, calls } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(CONFIGURE)
  const ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  await ui.press({ key: 'preset:colour-blind' })
  await ui.unmount()
  expect(journal.writes).toBe(0)
  expect(calls.runs).toEqual([]) // no tmux, no command
  expect(calls.reads).toEqual([])
})
