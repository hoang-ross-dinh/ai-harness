// Round 4, item 4: the blink speed (250, 500, 1000 ms per step) and the blink style (reverse, colour pulse, bold and
// underline, dim): the pure state, the name drawing, the timers through the mod and the settings rows.
import { expect, test } from 'claude-code/testing'
import { FRAME_MS } from '../hooks/anim.js'
import { BLINK_CHOICES, Blinks, DEFAULT_BLINK, DEFAULT_SPEED, DEFAULT_STYLE, SPEED_NAMES, STYLE_LABELS, STYLE_NAMES, blinkLook, effectiveStyle, speedMs, speedName, styleName } from '../hooks/blink.js'
import { Station, blinkProps } from '../hooks/draw.js'
import { PRESET_NAMES, PRESETS } from '../hooks/theme.js'
import { SETTINGS_PANE, SPEED_KEY, STYLE_KEY, settingsPane } from '../hooks/settings.js'
import { COMMAND, MATE_HOME, RENDER, ROOT, START, world } from './support.ts'
import { width } from '../hooks/layout.js'

const NOW = Date.UTC(2026, 0, 2, 10, 0, 0)
const table = {
  Box: (p: any) => ({ type: 'Box', props: p, children: p.children }),
  Text: (p: any) => ({ type: 'Text', props: p, children: p.children }),
  Raster: (p: any) => ({ type: 'Raster', props: p }),
  Button: (p: any) => ({ type: 'Button', props: p, children: [p.label] }),
}
const walk = (n: any, out: any[] = []): any[] => (typeof n === 'string' ? out : (out.push(n), (n.children ?? []).forEach((c: any) => walk(c, out)), out))
const textOf = (n: any): string => (typeof n === 'string' ? n : (n.children ?? []).map(textOf).join(''))
const SETTINGS = { ...COMMAND, command: 'quarterdeck-settings' }
const PICKER = { ...RENDER, requestId: SETTINGS_PANE, props: { ...RENDER.props, bodyColumns: 50 } }

// --- choices ---

test('the speeds are 250, 500 and 1000 ms and 500 is the default; the styles are reverse, pulse, bold and dim and pulse is the default', () => {
  expect(SPEED_NAMES).toEqual(['250', '500', '1000'])
  expect(DEFAULT_SPEED).toBe('500')
  expect(speedMs('1000')).toBe(1000)
  expect(speedName(' 250 ')).toBe('250')
  for (const bad of ['', '300', 'fast', undefined, null, '__proto__']) expect(speedName(bad as never)).toBeNull()
  expect(speedMs('junk')).toBe(500) // an invalid stored value is the default
  expect(STYLE_NAMES).toEqual(['reverse', 'pulse', 'bold', 'dim'])
  expect(STYLE_LABELS).toEqual({ reverse: 'reverse', pulse: 'colour pulse', bold: 'underline', dim: 'dim' })
  expect(DEFAULT_STYLE).toBe('pulse')
  expect(styleName(' DIM ')).toBe('dim')
  for (const bad of ['', 'blink', 'colour pulse', undefined, null, '__proto__']) expect(styleName(bad as never)).toBeNull()
})

test('colour pulse falls back to bold and underline in monochrome, and every other style and preset is as chosen', () => {
  for (const name of PRESET_NAMES) {
    const theme = (PRESETS as any)[name]
    for (const style of STYLE_NAMES) expect(effectiveStyle(style, theme)).toBe(style === 'pulse' && name === 'monochrome' ? 'bold' : style)
  }
})

// --- the pure phase: every speed, every duration, exact times ---

for (const speed of SPEED_NAMES) {
  test(`speed ${speed} ms: on for one step, off for the next, normal from the blink time on, for every duration`, () => {
    const step = speedMs(speed)
    for (const ms of Object.values(BLINK_CHOICES).filter(Boolean)) {
      const b = new Blinks(ms, step)
      b.start('x', 1000, 'down')
      for (let k = 0; k * step < ms; k++) {
        const on = k % 2 === 0
        expect(b.phase('x', 1000 + k * step)).toBe(on ? 'down' : null) // the first instant of step k
        expect(b.phase('x', 1000 + (k + 1) * step - 1) === 'down').toBe(on) // the last instant of step k
      }
      expect(b.phase('x', 1000 + ms)).toBeNull() // the duration is the same whatever the speed: normal from here
      expect(b.phase('x', 1000 + ms + step)).toBeNull()
      expect(b.phase('x', 999)).toBeNull()
      expect(b.untilNext(1000)).toBe(step)
      expect(b.untilNext(1000 + step - 1)).toBe(1)
    }
  })
}

test('the duration does not change with the speed: the time the blink can show is the blink time', () => {
  for (const ms of [1000, 2000, 3000, 5000]) {
    for (const speed of SPEED_NAMES) {
      const b = new Blinks(ms, speedMs(speed))
      b.start('x', 0, 'up')
      let last = -1
      for (let t = 0; t < ms + 2000; t += 10) if (b.phase('x', t)) last = t
      expect(last).toBeLessThan(ms) // never on at or after the blink time
      expect(b.prune(ms - 1)).toBe(true)
      expect(b.prune(ms)).toBe(false) // forgotten exactly at the blink time
    }
  }
})

test('a blink keeps the direction of its arrival, and a new arrival sets it again', () => {
  const b = new Blinks(2000, 500)
  b.start('x', 0, 'up')
  expect(b.phase('x', 100)).toBe('up')
  b.start('x', 100, 'down')
  expect(b.phase('x', 150)).toBe('down')
  expect(blinkLook(b, 'x', 150, 'pulse', PRESETS.default)).toEqual({ style: 'pulse', dir: 'down' })
  expect(blinkLook(b, 'x', 700, 'pulse', PRESETS.default)).toBe(false) // off step: normal
  expect(blinkLook(b, 'x', 150, 'pulse', PRESETS.monochrome)).toEqual({ style: 'bold', dir: 'down' }) // the fallback
})

// --- the name drawing: each style, name only ---

const mate = { id: 'alpha-mate', kind: 'secondmate', name: 'alpha-mate', state: 'working', age: '1m', last: 'on track' }
const nameOf = (look: any, over: Record<string, unknown> = {}) => {
  const t: any = new Station(mate, { theme: PRESETS.default, identity: PRESETS.default.identity[0], reversed: look, ...over }).draw(table as never, 'k', 50)
  return t.children[2]
}

test('each style draws the name only, and the normal name is the same in every style', () => {
  const rest = nameOf(false)
  expect(rest.props).toMatchObject({ bold: true, color: '#d75fd7' })
  expect(nameOf({ style: 'reverse', dir: 'down' }).props.inverse).toBe(true)
  expect(nameOf(true).props.inverse).toBe(true) // the older `true` is reverse
  expect(nameOf({ style: 'pulse', dir: 'down' }).props.color).toBe(PRESETS.default.down.text) // an instruction: the down colour
  expect(nameOf({ style: 'pulse', dir: 'up' }).props.color).toBe(PRESETS.default.up.text) // a report: the up colour
  expect(nameOf({ style: 'pulse', dir: 'down' }).props.inverse).toBeUndefined() // no reverse video
  expect(nameOf({ style: 'bold', dir: 'up' }).props).toMatchObject({ bold: true, underline: true, color: '#d75fd7' }) // same colour
  expect(nameOf(false).props).toMatchObject({ bold: true }) // F2: the name is bold at rest ...
  expect(nameOf(false).props.underline).toBeUndefined() // ... so the blink shows as the underline, and still keeps the bold
  expect(nameOf({ style: 'dim', dir: 'up' }).props).toMatchObject({ dimColor: true, color: '#d75fd7' })
  for (const style of STYLE_NAMES) {
    const t: any = new Station(mate, { theme: PRESETS.default, identity: PRESETS.default.identity[0], reversed: { style, dir: 'down' } }).draw(table as never, 'k', 50)
    const [, markNode, , tail] = t.children
    expect(markNode.props.inverse ?? markNode.props.underline ?? markNode.props.dimColor).toBeUndefined() // the mark is untouched
    expect(tail.props).toEqual({ dimColor: true, children: [textOf(tail)] }) // so is the tail
    expect(textOf(t)).toBe(textOf(new Station(mate, { theme: PRESETS.default, identity: PRESETS.default.identity[0] }).draw(table as never, 'k', 50))) // same text, same width
  }
  expect(blinkProps(false, PRESETS.default)).toEqual({})
})

test('a worker and the firstmate pulse from their plain colour to the arrow colour, in every preset', () => {
  for (const name of PRESET_NAMES) {
    const theme = (PRESETS as any)[name]
    const look = blinkLook(Object.assign(new Blinks(1000, 500), { starts: new Map([['w', { t: 0, dir: 'up' }]]) }), 'w', 0, 'pulse', theme)
    expect(look).toBeTruthy()
    const props = blinkProps(look, theme)
    if (name === 'monochrome') expect(props).toEqual({ bold: true, underline: true }) // the arrow colours are grays: it shows bold and underline
    else expect(props).toEqual({ color: theme.up.text })
  }
})

// --- the timers through the mod ---

const statusOf = (id: string) => `${id === 'alpha-sample' ? MATE_HOME : ROOT}/state/${id}.status`
const nameProps = async ($: any, name: string) => walk(await $.ui.render({ ...RENDER } as never)).find((n) => n.type === 'Text' && n.props.bold && textOf(n) === name)?.props
async function started($: any, on: any, store: Record<string, unknown> = {}) {
  const w = world(on, { now: NOW, store })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await w.clock.advance(0)
  return w
}
const ARRIVE = FRAME_MS * 3 // the report of a worker reaches the mate's name 3 frames after the poll sees it
const report = (fs: Map<string, string>, id: string) => fs.set(statusOf(id), fs.get(statusOf(id)) + `working [at=${NOW / 1000}]: step\n`)
const isOn = (style: string, p: any) => (style === 'reverse' ? p.inverse === true : style === 'pulse' ? p.color === '#00d75f' : style === 'bold' ? p.underline === true : p.dimColor === true)

for (const style of STYLE_NAMES) {
  for (const speed of SPEED_NAMES) {
    test(`style ${style} at ${speed} ms: the name is on at the arrival, changes at each step, and is normal at the end of the blink time`, async ($, on) => {
      const step = Number(speed)
      const { clock, fs } = await started($, on, { blinkStyle: style, blinkSpeed: speed }) // blink time 2 s
      report(fs, 'alpha-sample')
      await clock.advance(2000 + ARRIVE - 1)
      expect(isOn(style, await nameProps($, 'alpha-mate'))).toBe(false) // the dot has not arrived
      await clock.advance(1)
      let t = 0 // ms since the arrival
      const goto = async (to: number) => {
        await clock.advance(to - t)
        t = to
      }
      for (let k = 0; k * step < 2000; k++) {
        await goto(k * step) // the first instant of step k
        expect(isOn(style, await nameProps($, 'alpha-mate'))).toBe(k % 2 === 0)
        await goto((k + 1) * step - 1) // the last instant of step k
        expect(isOn(style, await nameProps($, 'alpha-mate'))).toBe(k % 2 === 0)
      }
      await goto(2000)
      // 2000 ms are over: the name is normal and stays normal
      const rest = await nameProps($, 'alpha-mate')
      expect(rest).toMatchObject({ bold: true, color: '#d75fd7' })
      expect(rest.inverse).toBeUndefined()
      expect(rest.underline).toBeUndefined()
      expect(rest.dimColor).toBeUndefined()
      await clock.advance(10000)
      expect(await nameProps($, 'alpha-mate')).toEqual(rest)
    })
  }
}

test('the pulse takes the colour of the arriving arrow: a report is green and an instruction to a worker is blue', async ($, on) => {
  const { clock, fs } = await started($, on) // the defaults: 500 ms and colour pulse
  report(fs, 'alpha-sample')
  await clock.advance(2000 + ARRIVE)
  expect((await nameProps($, 'alpha-mate')).color).toBe('#00d75f') // a report up: green
  await clock.advance(500)
  expect((await nameProps($, 'alpha-mate')).color).toBe('#d75fd7') // off step: the identity colour again
  fs.set(`${MATE_HOME}/state/alpha-sample.inbox/001.msg`, `schema=fm-task-inbox.v1\nat=${new Date(NOW + 5000).toISOString().replace('.000Z', 'Z')}\n--\ngo on\n`)
  await clock.advance(500) // the report's blink is over
  const seen: unknown[] = []
  for (let f = 0; f < 2000 / FRAME_MS + 8; f++) { // the instruction flies down to the worker, then its name pulses
    await clock.advance(FRAME_MS)
    seen.push(walk(await $.ui.render({ ...RENDER } as never)).find((n) => n.type === 'Text' && textOf(n) === 'alpha-sample')?.props.color)
  }
  expect(seen).toContain(PRESETS.default.down.text) // an instruction: the down colour, not the report colour
  expect(seen).not.toContain(PRESETS.default.up.text)
  await clock.advance(1000)
  expect(walk(await $.ui.render({ ...RENDER } as never)).find((n) => n.type === 'Text' && textOf(n) === 'alpha-sample')?.props.color).not.toBe(PRESETS.default.down.text) // the off step: plain again
})

test('a pulse in monochrome shows bold and underline', async ($, on) => {
  const { clock, fs } = await started($, on, { colours: 'monochrome' })
  report(fs, 'alpha-sample')
  await clock.advance(2000 + ARRIVE)
  expect(await nameProps($, 'alpha-mate')).toMatchObject({ bold: true, underline: true })
})

// --- the settings rows ---

test('the Motion section has the Speed row and the Style row after Blink and before Refresh, with the saved choice marked', () => {
  const tree = settingsPane(table as never, { saved: 'default', picked: 'default', speed: '1000', style: 'bold', cols: 50, press: () => {} })
  const rows = walk(tree).filter((n) => n.type === 'Box' && /:row/.test(n.props.key ?? '')).map((n) => n.props.key)
  expect(rows).toEqual(['blink:row', 'speed:row', 'style:row', 'style:row-1', 'refresh:row']) // the Style row wraps at 50 columns
  const labels = (prefix: string) => walk(tree).filter((n) => n.type === 'Button' && n.props.key.startsWith(prefix)).map((b) => b.props.label)
  expect(labels(SPEED_KEY)).toEqual(['250 ms', '500 ms', '1000 ms (saved)'])
  expect(labels(STYLE_KEY)).toEqual(['reverse', 'colour pulse', 'underline (saved)', 'dim'])
  const lines = walk(tree).filter((n) => n.type === 'Text').map(textOf)
  expect(lines.some((l) => l.trim().startsWith('Speed'))).toBe(true)
  expect(lines.some((l) => l.trim().startsWith('Style'))).toBe(true)
})

test('the pane puts the label of a row on its own line when it is narrow, and no row is wider than the pane', () => {
  for (const cols of [24, 30, 39]) {
    const tree = settingsPane(table as never, { saved: 'default', picked: 'default', speed: '1000', style: 'pulse', cols, press: () => {} })
    for (const n of walk(tree).filter((x) => x.type === 'Box' && /:row/.test(x.props.key ?? ''))) expect(width(textOf(n))).toBeLessThanOrEqual(cols)
    for (const l of walk(tree).filter((x) => x.type === 'Text').map(textOf)) expect(width(l)).toBeLessThanOrEqual(cols)
    const keys = walk(tree).filter((x) => x.type === 'Text').map((x) => x.props.key)
    expect(keys).toEqual(expect.arrayContaining(['speed:label', 'style:label', 'blink:label', 'refresh:label']))
  }
})

test('Enter on a speed saves blinkSpeed, on a style saves blinkStyle, each applies to the live pane and closes the settings pane', async ($, on) => {
  const { stored, journal, clock, fs } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  let ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  await ui.press({ key: 'speed:1000' })
  await ui.unmount()
  expect(stored.blinkSpeed).toBe('1000')
  expect(stored.blinkStyle).toBeUndefined() // only the one setting is written
  expect(stored.blink).toBeUndefined()
  expect(journal.closed).toBe(1)
  await $.command.run(SETTINGS)
  ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  await ui.press({ key: 'style:dim' })
  await ui.unmount()
  expect(stored.blinkStyle).toBe('dim')
  expect(journal.writes).toBe(0)
  await $.command.run(COMMAND)
  await clock.advance(0)
  report(fs, 'alpha-sample')
  await clock.advance(2000 + ARRIVE)
  expect((await nameProps($, 'alpha-mate')).dimColor).toBe(true) // dim, from the arrival
  await clock.advance(999)
  expect((await nameProps($, 'alpha-mate')).dimColor).toBe(true) // 1000 ms per step: still on
  await clock.advance(1)
  expect((await nameProps($, 'alpha-mate')).dimColor).toBeUndefined()
})

test('a stored value that names no speed or style falls back to 500 ms and colour pulse, and settings saved by round 3 still load', async ($, on) => {
  const { clock, fs } = world(on, { now: NOW, store: { blinkSpeed: '123', blinkStyle: 'flash' } })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  report(fs, 'alpha-sample')
  await clock.advance(2000 + ARRIVE)
  expect((await nameProps($, 'alpha-mate')).color).toBe('#00d75f') // colour pulse
  await clock.advance(499)
  expect((await nameProps($, 'alpha-mate')).color).toBe('#00d75f')
  await clock.advance(1)
  expect((await nameProps($, 'alpha-mate')).color).toBe('#d75fd7') // 500 ms
  const state = await $.command.run({ ...SETTINGS })
  expect(state).toBeDefined()
})

test('a round 3 install has colours, mode, blink and refresh but no speed or style: it gets the new defaults and keeps what it saved', async ($, on) => {
  const { clock, fs } = world(on, { now: NOW, store: { colours: 'high-contrast', mode: 'cap', blink: '1s', refresh: '5s' } })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  report(fs, 'alpha-sample')
  await clock.advance(5000 + ARRIVE) // the poll runs every 5 s now
  const p = await nameProps($, 'alpha-mate')
  expect(p.color).toBe('#ff00ff') // the high-contrast report colour: pulse is the default style
  await clock.advance(500)
  expect((await nameProps($, 'alpha-mate')).color).not.toBe('#ff00ff') // 500 ms: off
  await clock.advance(500) // 1 s from the arrival: the saved 1 s blink is over (on for 500 ms, off for 500 ms)
  expect((await nameProps($, 'alpha-mate')).color).not.toBe('#ff00ff')
  expect(DEFAULT_BLINK).toBe('2s')
})

// --- the sample shows the highlighted style and speed ---

test('the sample blinks its name in the highlighted style and at the highlighted speed, restarted by each move of the ring', async ($, on) => {
  const { clock } = world(on, { now: NOW, store: { blink: '2s' } })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  const sampleName = async () => walk(await $.ui.render({ ...PICKER })).find((n) => n.type === 'Text' && n.props?.bold && textOf(n) === 'alpha-mate')?.props
  // the defaults: colour pulse every 500 ms; the sample name is an instruction: the down colour
  expect((await sampleName()).color).toBe(PRESETS.default.down.text)
  await clock.advance(499)
  expect((await sampleName()).color).toBe(PRESETS.default.down.text)
  await clock.advance(1)
  expect((await sampleName()).color).toBe('#d75fd7')
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'style:dim' }) // the ring moves onto a style: the sample restarts in it
  expect((await sampleName()).dimColor).toBe(true)
  await clock.advance(500)
  expect((await sampleName()).dimColor).toBeUndefined()
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'speed:1000' }) // and onto a speed: the style row is left, so it is the saved pulse again
  expect((await sampleName()).color).toBe(PRESETS.default.down.text)
  await clock.advance(999)
  expect((await sampleName()).color).toBe(PRESETS.default.down.text) // 1000 ms per step
  await clock.advance(1)
  expect((await sampleName()).color).toBe('#d75fd7')
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'speed:250' })
  await clock.advance(250)
  expect((await sampleName()).color).toBe('#d75fd7') // 250 ms per step
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'style:bold' })
  expect((await sampleName()).underline).toBe(true)
  await $.ui.focus({ requestId: SETTINGS_PANE, key: 'preset:monochrome' }) // monochrome: the pulse (the saved style) falls back
  expect(await sampleName()).toMatchObject({ bold: true, underline: true })
  expect(PRESET_NAMES).toContain('monochrome')
})
