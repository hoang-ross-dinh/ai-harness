// The Time setting: the pure text of a log row time at the boundaries, the choices, the pane row and the log through the pane.
import { expect, test } from 'claude-code/testing'
import { DEFAULT_TIME, MISSING_TIME, TIME_NAMES, timeName, timeText } from '../hooks/model/time.js'
import { quarterdeck } from '../hooks/view/draw.js'
import { settingsPane } from '../hooks/view/settings-pane.js'
import { COMMAND, NOW, RENDER, START, started, world } from './helpers/host.ts'
import { textOf, walk } from './helpers/tree.ts'
import { buttonTable, drawTable } from './helpers/ui.ts'

const S = 1000
const M = 60 * S
const H = 60 * M
const NOON = new Date(2026, 9, 19, 12, 0, 0).getTime() // 19 Oct 2026, 12:00 local
const at = (age: number) => NOON - age

// --- the choices ---

test('the choices are relative, clock and dynamic, dynamic is the default, and a value that names none is null', () => {
  expect(TIME_NAMES).toEqual(['relative', 'clock', 'dynamic'])
  expect(DEFAULT_TIME).toBe('dynamic')
  expect(timeName(' Clock ')).toBe('clock')
  for (const bad of ['', 'abs', undefined, null, 5, '__proto__', 'toString']) expect(timeName(bad)).toBeNull()
  expect(timeText(at(5 * M), NOON, 'nonsense')).toBe('5m') // a name that is none gives the default, dynamic
  expect(timeText(at(5 * M), NOON, undefined)).toBe('5m')
})

// --- relative ---

test('relative: now under 10 s, then seconds, minutes, hours with minutes, and days', () => {
  const rel = (age: number) => timeText(at(age), NOON, 'relative')
  expect([rel(0), rel(9 * S), rel(9999)]).toEqual(['now', 'now', 'now'])
  expect([rel(10 * S), rel(45 * S), rel(59 * S), rel(59999)]).toEqual(['10s', '45s', '59s', '59s'])
  expect([rel(60 * S), rel(12 * M), rel(59 * M), rel(59 * M + 59 * S)]).toEqual(['1m', '12m', '59m', '59m'])
  expect([rel(H), rel(2 * H + 40 * M), rel(3 * H - S), rel(23 * H + 59 * M)]).toEqual(['1h', '2h40m', '2h59m', '23h59m'])
  expect([rel(24 * H), rel(2 * 24 * H), rel(2 * 24 * H + 23 * H)]).toEqual(['1d', '2d', '2d'])
})

// --- clock ---

test('clock: HH:MM today, and the day with the month for a message of another day', () => {
  const clock = (ms: number, now = NOON) => timeText(ms, now, 'clock')
  expect(clock(new Date(2026, 9, 19, 9, 5).getTime())).toBe('09:05')
  expect(clock(new Date(2026, 9, 17, 10, 42).getTime())).toBe('17 Oct 10:42')
  expect(clock(new Date(2026, 0, 2, 0, 0).getTime())).toBe('2 Jan 00:00')
  expect(clock(new Date(2025, 9, 19, 12, 0).getTime())).toBe('19 Oct 12:00') // the same date a year ago is another day
})

test('midnight: 23:59 and the next 00:01 are two days, 00:00 of the same day is not', () => {
  const [late, early] = [new Date(2026, 9, 18, 23, 59).getTime(), new Date(2026, 9, 19, 0, 1).getTime()]
  expect(timeText(late, early, 'clock')).toBe('18 Oct 23:59')
  expect(timeText(late, early, 'dynamic')).toBe('2m') // dynamic is relative here: only 2 minutes old
  expect(timeText(new Date(2026, 9, 19, 0, 0).getTime(), early, 'clock')).toBe('00:00')
  expect(timeText(late, new Date(2026, 9, 18, 23, 59, 30).getTime(), 'clock')).toBe('23:59')
})

// --- dynamic ---

test('dynamic: relative under 3 hours, the clock form from 3 hours and the day for another day', () => {
  const dyn = (age: number) => timeText(at(age), NOON, 'dynamic')
  expect([dyn(9 * S), dyn(10 * S), dyn(59 * S), dyn(60 * S), dyn(59 * M)]).toEqual(['now', '10s', '59s', '1m', '59m'])
  expect(dyn(3 * H - S)).toBe('2h59m')
  expect(dyn(3 * H)).toBe('09:00')
  expect(dyn(3 * H + M)).toBe('08:59')
  expect(dyn(2 * 24 * H)).toBe('17 Oct 12:00')
})

// --- edge values ---

test('a time outside the range of a Date reads --:-- in every choice, and the days stop at 99d', () => {
  for (const choice of TIME_NAMES) for (const bad of [1e18, -1e18, 1e300, -1e300]) expect(timeText(bad, NOON, choice)).toBe(MISSING_TIME)
  for (const choice of TIME_NAMES) expect(timeText(NOON, 1e18, choice)).toBe(MISSING_TIME)
  expect(timeText(at(500 * 24 * H), NOON, 'relative')).toBe('99d')
  expect(timeText(at(99 * 24 * H), NOON, 'relative')).toBe('99d')
  expect(timeText(at(98 * 24 * H), NOON, 'relative')).toBe('98d')
})

test('a future time is an age of 0, and a missing time reads --:--', () => {
  expect(timeText(NOON + 5 * M, NOON, 'relative')).toBe('now')
  expect(timeText(NOON + 5 * M, NOON, 'dynamic')).toBe('now')
  expect(timeText(NOON + 5 * M, NOON, 'clock')).toBe('12:05')
  for (const choice of TIME_NAMES) for (const bad of [undefined, null, NaN, Infinity, '12:00']) expect(timeText(bad, NOON, choice)).toBe(MISSING_TIME)
  expect(timeText(NOON, NaN, 'relative')).toBe(MISSING_TIME)
})

// --- the pane row ---

test('the Time row sits after the Preset row, marks the saved choice and Enter on one calls pressTime', () => {
  const pressed: string[] = []
  const tree = settingsPane(buttonTable, { saved: 'default', picked: 'default', time: 'clock', cols: 50, press: () => {}, pressTime: (n: string) => pressed.push(n) })
  const buttons = walk(tree).filter((n) => n.type === 'Button' && n.props.key.startsWith('time:'))
  expect(buttons.map((b) => b.props.label)).toEqual(['relative', 'clock ✓', 'dynamic'])
  buttons[2].props.onPress()
  expect(pressed).toEqual(['dynamic'])
  const rows = walk(tree).filter((n) => n.type === 'Box' && /:row/.test(n.props.key ?? '')).map((n) => n.props.key)
  expect(rows.slice(0, 2)).toEqual(['preset:row', 'time:row'])
  expect(textOf(walk(tree).find((n) => n.props?.key === 'time:row')!).trim().startsWith('Time')).toBe(true)
})

test('the sample log line follows the highlighted Time choice: 42 minutes old', () => {
  const sampleRow = (time: string) => walk(settingsPane(buttonTable, { saved: 'default', picked: 'default', time: 'dynamic', pickedTime: time, cols: 50, press: () => {} })).filter((n) => n.type === 'Text').map(textOf).find((l) => /new task/.test(l))!
  expect(sampleRow('relative')).toMatch(/^42m /)
  expect(sampleRow('dynamic')).toMatch(/^42m /)
  expect(sampleRow('clock')).toMatch(/^\d\d:\d\d /)
})

// --- the log rows ---

const crew = { firstmate: { id: 'firstmate', name: 'firstmate', state: 'working', age: 'now', last: '' }, decks: [], messages: [] }
const msg = (age: number, text: string) => ({ at: at(age), from: 'firstmate', to: 'alpha-mate', fromRole: 'fm', toRole: 'sm', dir: 'down', text })
const logTexts = (time: string | undefined, log: ReturnType<typeof msg>[]) => {
  const tree = quarterdeck(drawTable, { crew, log, now: NOON, mode: 'collapse', time } as never)
  return walk(tree).filter((n) => n.type === 'Text' && n.props?.key?.startsWith('log-')).map(textOf)
}

test('the log rows use the Time setting, relative by default dynamic, and one time width for the rows shown', () => {
  const log = [msg(3 * M, 'a'), msg(2 * H + 40 * M, 'b'), msg(5 * H, 'c'), msg(2 * 24 * H, 'd')]
  expect(logTexts('relative', log).map((l) => l.split(' ')[0])).toEqual(['3m', '2h40m', '5h', '2d'])
  expect(logTexts('clock', log).map((l) => l.slice(0, 12).trim())).toEqual(['11:57', '09:20', '07:00', '17 Oct 12:00'])
  expect(logTexts('dynamic', log).map((l) => l.slice(0, 12).trim())).toEqual(['3m', '2h40m', '07:00', '17 Oct 12:00'])
  expect(logTexts(undefined, log)[0]).toBe(logTexts('dynamic', log)[0]) // no setting: dynamic
  const rows = logTexts('relative', log)
  expect(new Set(rows.map((l) => l.indexOf('[fm]'))).size).toBe(1) // the senders line up whatever the time text
})

test('the time of a row is read again at each redraw: 59 s, then 1 m', () => {
  const draw = (now: number) => walk(quarterdeck(drawTable, { crew, log: [msg(0, 'a')], now, mode: 'collapse', time: 'relative' } as never)).filter((n) => n.type === 'Text' && n.props?.key === 'log-0').map(textOf)[0]!
  expect(draw(NOON + 59 * S).startsWith('59s')).toBe(true)
  expect(draw(NOON + 61 * S).startsWith('1m')).toBe(true)
})

// --- through the mod ---

const SETTINGS = { ...COMMAND, command: 'quarterdeck-settings' }
const PICKER = { ...RENDER, requestId: 'quarterdeck-settings', props: { ...RENDER.props, bodyColumns: 50 } }

test('the saved choice is read at the session start, a store of an older round gives dynamic, and Enter saves timeFormat and redraws', async ($, on) => {
  const w = world(on, { now: NOW, store: { timeFormat: 'relative' } })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  let ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  expect((await ui.findAll({ type: 'Button', text: /✓/ })).map((b: any) => b.props.label)).toContain('relative ✓')
  await ui.unmount()
  const before = w.journal.invalidations
  ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  await ui.press({ key: 'time:clock' })
  await ui.unmount()
  expect(w.stored.timeFormat).toBe('clock')
  expect(w.journal.invalidations).toBeGreaterThan(before) // the log redraws at once
  expect(w.journal.writes).toBe(0)
})

test('IF the stored value names no choice, THEN the mod uses dynamic', async ($, on) => {
  world(on, { now: NOW, store: { timeFormat: 'abs' } })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  const ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  expect((await ui.findAll({ type: 'Button', text: /✓/ })).map((b: any) => b.props.label)).toContain('dynamic ✓')
  await ui.unmount()
})

test('the live pane draws the log in the stored time format', async ($, on) => {
  await started($, on, { store: { timeFormat: 'clock' } })
  const tree = JSON.stringify(await $.ui.render({ ...RENDER, surface: 'terminal' } as never))
  expect(tree).toMatch(/"children":\["\d\d:\d\d "\]/) // the time of the newest log row, the clock form
  expect(tree).not.toMatch(/"children":\["\d+m "\]/)
})

test('the settings sample follows the focused Time choice, and goes back to the saved one when the ring leaves the row', async ($, on) => {
  world(on, { now: NOW, store: { timeFormat: 'relative' } })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  const sample = async () => textOf(walk(await $.ui.render({ ...PICKER, surface: 'terminal' } as never)).find((n) => n.type === 'Text' && /new task/.test(textOf(n)))!)
  expect(await sample()).toMatch(/^42m /)
  await $.ui.focus({ requestId: 'quarterdeck-settings', key: 'time:clock' } as never)
  expect(await sample()).toMatch(/^\d\d:\d\d /)
  await $.ui.focus({ requestId: 'quarterdeck-settings', key: 'legend' } as never)
  expect(await sample()).toMatch(/^42m /)
})
