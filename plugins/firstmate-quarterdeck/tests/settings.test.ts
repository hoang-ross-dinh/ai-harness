// /quarterdeck-settings: the presets, the picker drawing, the command, the stored choice.
import { expect, test } from 'claude-code/testing'
import { PRESET_ROW, SETTINGS_PANE, settingsPane, sampleLines, treeRows } from '../hooks/settings.js'
import { FRAME_MS } from '../hooks/anim.js'
import { DIR, STATE, width } from '../hooks/layout.js'
import { PRESETS, PRESET_NAMES, ROLES, presetName, themeOf } from '../hooks/theme.js'
import { BLINK_NAMES, SPEED_NAMES, STYLE_NAMES } from '../hooks/blink.js'
import { REFRESH_NAMES } from '../hooks/refresh.js'
import { COMMAND, RENDER, START, dE, world } from './support.ts'

const NOW = Date.UTC(2026, 0, 2, 10, 0, 0)
const SETTINGS = { ...COMMAND, command: 'quarterdeck-settings' }
const PICKER = { ...RENDER, requestId: SETTINGS_PANE, props: { ...RENDER.props, bodyColumns: 50 } }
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

test('the colour-blind preset gives the 4 states and the 2 directions 6 distinct colours, none of them a red-green pair', () => {
  const cb = PRESETS['colour-blind']
  expect(new Set([cb.working, cb.idle, cb.waiting, cb.stopped, cb.down, cb.up].map((c) => c.rgb)).size).toBe(6)
  // Okabe-Ito: no pure red or green hue, so a red-green deficiency still tells every pair apart by hue or lightness
  for (const c of [cb.working, cb.idle, cb.waiting, cb.stopped, cb.down, cb.up]) {
    const [r, g, b] = [16, 8, 0].map((s) => (c.rgb >> s) & 255)
    expect(g > 200 && r < 60 && b < 60).toBe(false) // pure green
    expect(r > 200 && g < 60 && b < 60).toBe(false) // pure red
  }
})

test('every preset draws instructions and reports in colours that stay apart, also for deuteranopia', () => {
  for (const name of PRESET_NAMES) {
    const { down, up } = (PRESETS as any)[name]
    expect(down.rgb).not.toBe(up.rgb)
    expect(dE(down.rgb, up.rgb)).toBeGreaterThanOrEqual(30)
    expect(dE(down.rgb, up.rgb, 'deutan')).toBeGreaterThanOrEqual(25) // high-contrast #00afff against magenta was 1 here
  }
  const d = PRESETS.default.down.rgb // the default instruction colour is blue: a later edit cannot go back to cyan
  expect([d & 255, (d >> 8) & 255, (d >> 16) & 255].map((x, _, a) => x === Math.max(...a))).toEqual([true, false, false])
  expect(d & 255).toBeGreaterThanOrEqual(0xc0)
})

test('monochrome is gray only and keeps the two flight directions a clear shade apart', () => {
  for (const role of ROLES) {
    const v = (PRESETS.monochrome as any)[role].rgb
    expect([v & 255, (v >> 8) & 255, (v >> 16) & 255].every((x, _, a) => x === a[0])).toBe(true)
  }
  const m = PRESETS.monochrome
  expect(Math.abs((m.down.rgb & 255) - (m.up.rgb & 255))).toBeGreaterThanOrEqual(64)
  expect(Math.abs((m.up.rgb & 255) - (m.lane.rgb & 255))).toBeGreaterThanOrEqual(24) // a report is not lost on the lane
})

test('the row words of the Preset row are names the command accepts', () => {
  expect(Object.keys(PRESET_ROW)).toEqual(PRESET_NAMES) // a preset without a row text fails here
  expect(Object.entries(PRESET_ROW).map(([name, word]) => presetName(word as string))).toEqual(PRESET_NAMES) // and each word names its own preset
  expect(Object.values(PRESET_ROW)).toEqual(['default', 'contrast', 'colour-blind', 'mono'])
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
  const tree = settingsPane(table as never, { saved: 'monochrome', picked: 'monochrome', cols: 50, press: () => {} })
  const buttons = walk(tree).filter((n) => n.type === 'Button' && n.props.key.startsWith('preset:'))
  expect(buttons.map((b) => b.props.key)).toEqual(PRESET_NAMES.map((n) => 'preset:' + n))
  expect(buttons.map((b) => b.props.autoFocus)).toEqual([undefined, undefined, undefined, true])
  expect(buttons.map((b) => b.props.label)).toEqual(['default', 'contrast', 'colour-blind', 'mono ✓'])
})

test('the sample draws its marks and the lanes in the highlighted preset, and nothing in another', () => {
  for (const name of PRESET_NAMES) {
    const theme = (PRESETS as any)[name]
    const tree = settingsPane(table as never, { saved: 'default', picked: name, cols: 50, press: () => {} })
    const nodes = walk(tree)
    const sample = sampleLines(table as never, theme, 50)
    const text = sample.flatMap((n) => walk(n)).filter((n) => n.type === 'Text').map(textOf).join('\n')
    for (const mark of ['⎈', '●', '◆', '▼']) expect(text).toContain(mark) // firstmate, working, waiting, instruction
    const colours = new Set(sample.flatMap((n) => walk(n)).filter((n) => n.type === 'Text' && n.props.color).map((n) => n.props.color))
    for (const role of ['working', 'waiting', 'down']) expect(colours.has(theme[role].text)).toBe(true)
    const lanes = nodes.find((n) => n.type === 'Raster')!
    const fg = new Set(Array.from(cellsOf(lanes.props.cells)).filter((_, i) => i % 3 === 1))
    expect(fg.has(theme.lane.rgb)).toBe(true) // the lane
    expect(fg.has(theme.down.rgb)).toBe(true) // a flight down
    expect(fg.has(theme.up.rgb)).toBe(true) // a flight up
    expect(nodes.filter((n) => n.type === 'Text').map(textOf).join('\n')).toContain('sample: ' + theme.label)
  }
})

test('the sample is 4 lines: the firstmate, a second mate, a worker and a log line, and it fits the pane', () => {
  for (const cols of [50, 45, 30, 24]) {
    const lines = sampleLines(table as never, PRESETS.default, cols)
    expect(lines.reduce((n, l) => n + treeRows(l), 0)).toBe(4)
    for (const l of lines.flatMap((n) => walk(n)).filter((n) => n.type === 'Text').map(textOf)) expect(width(l)).toBeLessThanOrEqual(cols)
  }
  const [deck, log] = sampleLines(table as never, PRESETS.default, 50)
  const stations = walk(deck).filter((n) => n.type === 'Text' && (n.props.key === 'fm' || /^st-/.test(n.props.key ?? ''))).map(textOf)
  expect(stations).toHaveLength(3)
  expect(stations.map((t) => /(firstmate|alpha-mate|alpha-worker-1)/.exec(t)![1])).toEqual(['firstmate', 'alpha-mate', 'alpha-worker-1'])
  expect(walk(deck).find((n) => n.type === 'Raster')!.props.rows).toBe(3) // fan-out row (beside the firstmate), the mate row, the worker row
  expect(textOf(log)).toMatch(/\[fm\] firstmate ▼ \[sm\] alpha-mate  new task/)
})

// --- the command and the pane ---

test('/quarterdeck-settings opens a focused picker, and a repeat closes it', async ($, on) => {
  const { journal } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  expect(journal.opens).toHaveLength(1)
  expect(journal.opens[0]).toMatchObject({ id: SETTINGS_PANE, focus: true, closeOnEscape: true })
  await $.command.run(SETTINGS)
  expect(journal.closed).toBe(1)
  expect(journal.opened).toBe(1)
})

test('the picker pane draws the preset and blink buttons and the sample follows the focus ring', async ($, on) => {
  world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  let ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  expect((await ui.findAll({ type: 'Button' })).length).toBe(4 + 5 + 3 + 4 + 4 + 1) // 4 presets, 5 blink times, 3 speeds, 4 styles, 4 refresh intervals and the Legend… button
  expect(await ui.find({ type: 'Text', text: /sample: default/ })).toBeDefined()
  await ui.unmount()
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'preset:monochrome' })
  ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /sample: monochrome/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /sample: default/ })).toBeUndefined()
  await ui.unmount()
})

test('Enter on a preset saves it in the store, closes the picker and recolours the live pane', async ($, on) => {
  const { journal, clock, stored } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(SETTINGS)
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

test('/quarterdeck-settings <name> sets a preset at once, and a wrong name changes nothing', async ($, on) => {
  const { journal, stored } = world(on, { now: NOW })
  await $.session.start(START)
  expect((await $.command.run({ ...SETTINGS, args: 'colour-blind' })).text).toBe('quarterdeck: colours set to colour-blind safe')
  expect(stored.colours).toBe('colour-blind')
  expect((await $.command.run({ ...SETTINGS, args: 'Monochrome' })).text).toMatch(/monochrome/)
  const bad = await $.command.run({ ...SETTINGS, args: 'neon' })
  expect(bad.text).toBe('usage: /quarterdeck-settings [default|high-contrast|colour-blind|monochrome]')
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
  await $.command.run({ ...SETTINGS, args: 'high-contrast' })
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

const fgs = (b: any) => new Set(Array.from(cellsOf(b.cells)).filter((_, i) => i % 3 === 1))

test('the demo draws the saved preset', async ($, on) => {
  const { clock, journal } = world(on, { now: NOW, store: { colours: 'high-contrast' }, cwd: '/work' })
  await $.session.start(START)
  await $.command.run({ ...COMMAND, command: 'quarterdeck-demo' })
  await clock.advance(1000)
  await clock.advance(FRAME_MS * 3)
  expect(journal.blits.some((b) => fgs(b).has(PRESETS['high-contrast'].down.rgb))).toBe(true) // the first instruction, in high-contrast blue
  expect(journal.blits.some((b) => fgs(b).has(PRESETS.default.down.rgb))).toBe(false)
})

test('a flight in the air takes the new colour at the next frame', async ($, on) => {
  const { clock, journal } = world(on, { now: NOW, store: { colours: 'high-contrast' }, cwd: '/work' })
  await $.session.start(START)
  await $.command.run({ ...COMMAND, command: 'quarterdeck-demo' })
  await clock.advance(1000) // the first instruction is sent at 1 s and its flight starts
  await clock.advance(FRAME_MS * 3) // it is 3 cells along its 5-cell path
  const before = journal.blits.length
  await $.command.run({ ...SETTINGS, args: 'monochrome' })
  await clock.advance(FRAME_MS)
  const after = journal.blits.slice(before)
  expect(after.length).toBeGreaterThan(0) // the flight was alive and drew a frame
  const grayOnly = (b: any) => [...fgs(b)].every((v) => (v & 255) === ((v >> 8) & 255) && (v & 255) === ((v >> 16) & 255))
  expect(after.every(grayOnly)).toBe(true) // no blue of the old preset is left in the air
  expect(after.some((b) => [...fgs(b)].some((v) => v !== PRESETS.monochrome.lane.rgb))).toBe(true) // and a trail is still drawn
})

test('the mod stays view only while the picker runs', async ($, on) => {
  const { journal, calls } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  const ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  await ui.press({ key: 'preset:colour-blind' })
  await ui.unmount()
  expect(journal.writes).toBe(0)
  expect(calls.runs).toEqual([]) // no tmux, no command
  expect(calls.reads).toEqual([])
})

test('extra words in a name change nothing, an alias works, and a name while the picker is open keeps it open', async ($, on) => {
  const { journal, stored } = world(on, { now: NOW })
  await $.session.start(START)
  for (const args of ['high contrast', 'monochrome now', 'default high-contrast']) {
    expect((await $.command.run({ ...SETTINGS, args })).text).toMatch(/^usage: /)
  }
  expect(stored.colours).toBeUndefined()
  expect(journal.opened).toBe(0)
  await $.command.run(SETTINGS) // open the picker
  expect((await $.command.run({ ...SETTINGS, args: 'mono' })).text).toBe('quarterdeck: colours set to monochrome')
  expect(stored.colours).toBe('monochrome')
  expect(journal.opened).toBe(1)
  expect(journal.closed).toBe(0) // the picker stays open
  const ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  expect(await ui.find({ type: 'Button', text: 'mono ✓' })).toBeDefined() // its saved label moved
  await ui.unmount()
})

for (const how of ['escape', 'repeat', 'enter'] as const) {
  test(`after the picker closes by ${how}, nothing draws, reads or polls`, async ($, on) => {
    const w = world(on, { now: NOW })
    await $.session.start(START)
    await $.command.run(SETTINGS)
    if (how === 'escape') w.escape(SETTINGS_PANE)
    if (how === 'repeat') await $.command.run(SETTINGS)
    if (how === 'enter') {
      const ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
      await ui.press({ key: 'preset:default' })
      await ui.unmount()
    }
    const seen = [w.journal.blits.length, w.journal.panesCalls, w.calls.reads.length, w.calls.runs.length]
    await w.clock.advance(10_000)
    const now = [w.journal.blits.length, w.journal.panesCalls, w.calls.reads.length, w.calls.runs.length]
    expect([now[0], now[2], now[3]]).toEqual([seen[0], seen[2], seen[3]])
    // after Escape the sample timer asks once whether its pane is up, finds it gone and stops
    expect(now[1] - seen[1]).toBeLessThanOrEqual(how === 'escape' ? 1 : 0)
  })
}

test('a second Enter on the same preset does not crash and stores it once', async ($, on) => {
  const { journal, stored } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  const ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  await ui.press({ key: 'preset:default' })
  await ui.press({ key: 'preset:default' }) // a second Enter lands on a closed picker or the same press: no crash
  await ui.unmount()
  expect(stored.colours).toBe('default')
  expect(journal.opens).toHaveLength(1)
})

// --- the settings pane: title, sections and the Blink row ---

const lines = (tree: any) => walk(tree).filter((n) => n.type === 'Text').map(textOf)

test('the pane is titled QUARTERDECK SETTINGS and has the sections Colours and Motion, in this order, above the sample and the Legend… button', () => {
  const tree = settingsPane(table as never, { saved: 'default', picked: 'default', cols: 50, press: () => {} })
  const l = lines(tree)
  expect(l[0]).toBe('⎈ QUARTERDECK SETTINGS')
  expect(l.join('\n')).not.toContain('COLOURS')
  const at = (re: RegExp) => l.findIndex((x) => re.test(x))
  const [colours, motion, sample] = [at(/^── Colours /), at(/^── Motion /), at(/^── sample: /)]
  expect([colours, motion, sample].every((i) => i > 0)).toBe(true)
  expect(colours).toBeLessThan(motion)
  expect(motion).toBeLessThan(sample)
  expect(l.some((x) => /^── legend/.test(x))).toBe(false) // the legend has a pane of its own
  for (const x of l) expect([...x].length).toBeLessThanOrEqual(50)
  // the presets sit under Colours and the Blink row under Motion
  const keys = walk(tree).filter((n) => n.type === 'Button').map((b) => b.props.key)
  expect(keys).toEqual([...PRESET_NAMES.map((n) => 'preset:' + n), ...BLINK_NAMES.map((n) => 'blink:' + n), ...SPEED_NAMES.map((n) => 'speed:' + n), ...STYLE_NAMES.map((n) => 'style:' + n), ...REFRESH_NAMES.map((n) => 'refresh:' + n), 'legend'])
})

test('the Blink row offers off, 1s, 2s, 3s and 5s, marks the saved one, and Enter on one calls pressBlink', () => {
  const pressed: string[] = []
  const tree = settingsPane(table as never, { saved: 'default', picked: 'default', blink: '3s', cols: 50, press: () => {}, pressBlink: (n: string) => pressed.push(n) })
  const buttons = walk(tree).filter((n) => n.type === 'Button' && n.props.key.startsWith('blink:'))
  expect(buttons.map((b) => b.props.label)).toEqual(['off', '1s', '2s', '3s ✓', '5s'])
  buttons[4].props.onPress()
  expect(pressed).toEqual(['5s'])
  const row = walk(tree).find((n) => n.type === 'Box' && n.props.key === 'blink:row')!
  expect(textOf(row).trim().startsWith('Blink') || textOf(row).startsWith('▸ Blink')).toBe(true)
  expect(textOf(row).length).toBeLessThanOrEqual(50)
})

test('the sample names the highlighted blink time and reverses the name the host says', () => {
  const on = settingsPane(table as never, { saved: 'default', picked: 'monochrome', blink: '2s', pickedBlink: '5s', reversed: (id: string) => id === 'alpha-mate', cols: 50, press: () => {} })
  expect(lines(on).find((x) => x.startsWith('── sample: '))).toMatch(/^── sample: monochrome · blink 5s 500ms pulse ─+$/)
  const names = walk(on).filter((n) => n.type === 'Text' && n.props.inverse)
  expect(names.map(textOf)).toEqual(['alpha-mate'])
  const off = settingsPane(table as never, { saved: 'default', picked: 'default', cols: 50, press: () => {} })
  expect(walk(off).some((n) => n.props?.inverse)).toBe(false)
})

test('the settings pane opens with the sample blinking for the highlighted time: 250 ms steps, then normal', async ($, on) => {
  const { clock } = world(on, { now: NOW, store: { blink: '1s', blinkSpeed: '250', blinkStyle: 'reverse' } })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  const names = async () => walk(await $.ui.render({ ...PICKER })).filter((n) => n.props?.inverse).map(textOf)
  const seen: boolean[] = []
  for (let t = 0; t < 1500; t += 50) {
    seen.push((await names()).length > 0)
    await clock.advance(50)
  }
  const bits = seen.map((b) => (b ? 1 : 0)).join('')
  expect(bits).toBe('11111' + '00000' + '11111' + '00000' + '0'.repeat(10)) // on 250, off 250, on 250, off 250, then normal
})

test('Enter on a blink time saves it under blink, closes the pane and sets the live blink; the sample follows the ring', async ($, on) => {
  const { journal, stored, clock } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'blink:5s' })
  let ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /sample: default · blink 5s/ })).toBeDefined()
  await ui.press({ key: 'blink:5s' })
  await ui.unmount()
  expect(stored.blink).toBe('5s')
  expect(stored.colours).toBeUndefined() // only the one setting is written
  expect(journal.closed).toBe(1)
  expect(journal.writes).toBe(0)
  await clock.advance(10000)
  expect(journal.invalidations).toBeGreaterThan(0)
  await $.command.run(SETTINGS) // reopen: the saved one is marked
  ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  expect(await ui.find({ type: 'Button', label: '5s ✓' })).toBeDefined()
  await ui.unmount()
})

test('a stored blink that names no time falls back to 2s, and closing the pane stops the sample timer', async ($, on) => {
  const { journal, clock } = world(on, { now: NOW, store: { blink: '7s' } })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  const ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  expect(await ui.find({ type: 'Button', label: '2s ✓' })).toBeDefined()
  await ui.unmount()
  await $.command.run(SETTINGS) // close
  await clock.advance(0)
  const n = journal.invalidations
  await clock.advance(5000)
  expect(journal.invalidations).toBe(n)
})

test('the sample timer ends with its pane: Enter on a preset, and Escape', async ($, on) => {
  const { journal, clock, escape } = world(on, { now: NOW, store: { blink: '5s' } })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  let ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  await ui.press({ key: 'preset:monochrome' }) // saves, applies and closes the pane
  await ui.unmount()
  await clock.advance(0)
  const n = journal.invalidations
  await clock.advance(5000)
  expect(journal.invalidations).toBe(n) // no timer calls for a pane that is gone
  await $.command.run(SETTINGS) // open again: the sample blinks
  await clock.advance(0)
  escape(SETTINGS_PANE) // Escape: the engine drops the pane and the ui.close hook does not run
  await clock.advance(250) // the next sample step finds the pane gone
  const m = journal.invalidations
  await clock.advance(5000)
  expect(journal.invalidations).toBe(m)
})

// --- the instruction colour is light enough ---

const luminance = (rgb: number) => {
  const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin((rgb >> 16) & 255) + 0.7152 * lin((rgb >> 8) & 255) + 0.0722 * lin(rgb & 255)
}

test('the default instruction colour is the light blue #87afff, close to the report green in lightness and not cyan', () => {
  const { down, up } = PRESETS.default
  expect(down.rgb).toBe(0x87afff)
  expect(down.text).toBe('#87afff')
  expect(luminance(down.rgb)).toBeGreaterThanOrEqual(0.4)
  expect(Math.abs(luminance(down.rgb) - luminance(up.rgb))).toBeLessThan(0.1) // the green stays: its lightness is the aim
  expect(up.rgb).toBe(0x00d75f)
  expect(down.rgb & 255).toBeGreaterThan((down.rgb >> 8) & 255) // blue above green: it reads blue, not cyan
  expect(dE(down.rgb, up.rgb)).toBeGreaterThanOrEqual(100)
})

test('no preset draws instructions in a dark colour, and every preset keeps them apart from reports', () => {
  for (const name of PRESET_NAMES) {
    const { down, up } = (PRESETS as any)[name]
    expect(luminance(down.rgb)).toBeGreaterThanOrEqual(0.35)
    expect(down.rgb).not.toBe(up.rgb)
  }
})

test('the ring on the blink choice off redraws the pane at once: the sample line names it', async ($, on) => {
  const { journal } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  const before = journal.invalidations
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'blink:off' })
  expect(journal.invalidations).toBeGreaterThan(before) // a draw is asked for, although no name blinks
  const ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /sample: default · blink off/ })).toBeDefined()
  await ui.unmount()
})
