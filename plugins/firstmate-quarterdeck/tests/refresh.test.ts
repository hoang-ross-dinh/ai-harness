// The Refresh setting: the interval of the record read, from the store, applied at the next refresh with no reopen.
import { expect, test } from 'claude-code/testing'
import { FRAME_MS } from '../hooks/anim.js'
import { DEFAULT_REFRESH, REFRESH_CHOICES, REFRESH_NAMES, longestWait, refreshMs, refreshName } from '../hooks/refresh.js'
import { SETTINGS_PANE, settingsPane } from '../hooks/settings.js'
import { COMMAND, MATE_HOME, RENDER, ROOT, START, world } from './support.ts'

const NOW = Date.UTC(2026, 0, 2, 10, 0, 0)
const SETTINGS = { ...COMMAND, command: 'quarterdeck-settings' }
const PICKER = { ...RENDER, requestId: SETTINGS_PANE, props: { ...RENDER.props, bodyColumns: 50 } }
const LIST = `${ROOT}/data/secondmates.md` // read once per poll
const table = {
  Box: (p: any) => ({ type: 'Box', props: p, children: p.children }),
  Text: (p: any) => ({ type: 'Text', props: p, children: p.children }),
  Raster: (p: any) => ({ type: 'Raster', props: p }),
  Button: (p: any) => ({ type: 'Button', props: p }),
}
const walk = (n: any, out: any[] = []): any[] => (typeof n === 'string' ? out : (out.push(n), (n.children ?? []).forEach((c: any) => walk(c, out)), out))
const textOf = (n: any): string => (typeof n === 'string' ? n : (n.children ?? []).map(textOf).join(''))

// --- the choices, pure ---

test('the choices are 1s, 2s, 5s and 10s, 2s is the default, and a value that names none gives 2s', () => {
  expect(REFRESH_NAMES).toEqual(['1s', '2s', '5s', '10s'])
  expect(REFRESH_CHOICES).toEqual({ '1s': 1000, '2s': 2000, '5s': 5000, '10s': 10000 })
  expect(DEFAULT_REFRESH).toBe('2s')
  expect(refreshName(' 10S ')).toBe('10s')
  for (const bad of ['', '3s', 'off', undefined, null, 5, '__proto__', 'toString']) {
    expect(refreshName(bad as never)).toBeNull()
    expect(refreshMs(bad as never)).toBe(2000)
  }
  expect([refreshMs('1s'), refreshMs('5s'), refreshMs('10s')]).toEqual([1000, 5000, 10000])
  expect(longestWait('10s')).toBe(10)
  expect(longestWait('junk')).toBe(2)
})

// --- the pane row ---

test('the Refresh row sits under Motion after the Blink row, marks the saved one and the line under it names the highlighted wait', () => {
  const pressed: string[] = []
  const tree = settingsPane(table as never, { saved: 'default', picked: 'default', refresh: '5s', pickedRefresh: '10s', cols: 50, press: () => {}, pressRefresh: (n: string) => pressed.push(n) })
  const buttons = walk(tree).filter((n) => n.type === 'Button' && n.props.key.startsWith('refresh:'))
  expect(buttons.map((b) => b.props.label)).toEqual(['1s', '2s', '5s (saved)', '10s'])
  buttons[3].props.onPress()
  expect(pressed).toEqual(['10s'])
  const l = walk(tree).filter((n) => n.type === 'Text').map(textOf)
  const at = (re: RegExp) => l.findIndex((x) => re.test(x))
  const [motion, blink, refresh, note, sample] = [at(/^── Motion /), at(/^[▸ ] Blink/), at(/^[▸ ] Refresh/), at(/^longest wait/), at(/^── sample/)]
  expect(motion).toBeLessThan(blink)
  expect(blink).toBeLessThan(refresh)
  expect(refresh).toBeLessThan(note)
  expect(note).toBeLessThan(sample)
  expect(l[note]).toBe('longest wait before a change shows: 10s')
  for (const x of l) expect([...x].length).toBeLessThanOrEqual(50)
  const row = walk(tree).find((n) => n.props?.key === 'refresh:row')!
  expect(textOf(row).trim().startsWith('Refresh') || textOf(row).startsWith('▸ Refresh')).toBe(true)
  expect(['Refresh'.padEnd(10), ...buttons.map((b) => b.props.label)].join('  ').length).toBeLessThanOrEqual(50) // the row fits
})

// --- the poll interval through the mod ---

async function opened($: any, on: any, over: Record<string, unknown> = {}) {
  const w = world(on, { now: NOW, ...over })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await w.clock.advance(0)
  return w
}
// The times (ms from the start of the call) at which a poll read the list, sampled every 50 ms.
async function pollTimes(clock: any, calls: any, ms: number) {
  const times: number[] = []
  let seen = calls.exists.filter((p: string) => p === LIST).length
  for (let t = 0; t < ms; t += 50) {
    await clock.advance(50)
    const n = calls.exists.filter((p: string) => p === LIST).length
    for (; seen < n; seen++) times.push(t + 50)
  }
  return times
}
const gaps = (t: number[]) => t.slice(1).map((x, i) => x - t[i])

for (const [label, store, gap] of [
  ['the default is 2s', {}, 2000],
  ['a stored 1s', { refresh: '1s' }, 1000],
  ['a stored 5s', { refresh: '5s' }, 5000],
  ['a stored 10s', { refresh: '10s' }, 10000],
  ['a stored value that names no interval gives 2s', { refresh: '3s' }, 2000],
  ['a stored number gives 2s', { refresh: 5 }, 2000],
] as const) {
  test(`${label}: the records are read every ${gap / 1000}s`, async ($, on) => {
    const { clock, calls } = await opened($, on, { store })
    const times = await pollTimes(clock, calls, gap * 4 + 100)
    expect(times).toHaveLength(4)
    expect(gaps(times)).toEqual([gap, gap, gap])
  })
}

test('a change applies at the next refresh with no reopen: 2s, then 10s, then 1s', async ($, on) => {
  const { clock, calls, stored, journal } = await opened($, on)
  const all: number[] = []
  let t0 = 0
  const run = async (ms: number) => {
    for (const t of await pollTimes(clock, calls, ms)) all.push(t0 + t)
    t0 += ms
  }
  await run(4100) // polls at 2000 and 4000 (the first poll was at the opening)
  await $.command.run(SETTINGS)
  let ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  await ui.press({ key: 'refresh:10s' })
  await ui.unmount()
  expect(stored.refresh).toBe('10s')
  expect(journal.writes).toBe(0)
  const opens = journal.opened
  await run(30000)
  await $.command.run(SETTINGS)
  ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  await ui.press({ key: 'refresh:1s' })
  await ui.unmount()
  await run(30000)
  expect(stored.refresh).toBe('1s')
  expect(journal.opened).toBe(opens + 1) // only the settings pane was opened again: the live pane never reopened
  const g = gaps(all)
  // 2 s gaps until the change; the next poll still comes at the old rhythm (2 s) and takes the new value, so the gap after
  // it is 10 s. Likewise from 10 s to 1 s: one more 10 s gap, then 1 s gaps.
  expect(g.slice(0, 2)).toEqual([2000, 2000])
  const tenth = g.indexOf(10000)
  expect(tenth).toBe(2)
  expect(g.slice(tenth, tenth + 3).every((x) => x === 10000)).toBe(true)
  const oneS = g.indexOf(1000)
  expect(oneS).toBeGreaterThan(tenth)
  expect(g.slice(oneS).every((x) => x === 1000)).toBe(true)
  expect(g.slice(oneS).length).toBeGreaterThanOrEqual(10)
})

test('the animation and the blink do not follow the refresh interval', async ($, on) => {
  const iso = NOW / 1000
  const { clock, fs, journal } = await opened($, on, { store: { refresh: '10s', blinkSpeed: '250', blinkStyle: 'reverse' } })
  const path = `${MATE_HOME}/state/alpha-sample.status`
  fs.set(path, fs.get(path) + `working [at=${iso}]: step\n`)
  await clock.advance(10000) // the poll sees the line (10 s rhythm), and one flight starts
  const before = journal.blits.length
  await clock.advance(FRAME_MS * 3)
  expect(journal.blits.length - before).toBe(3) // 83 ms frames, as with the 2 s rhythm
  const names = async () => walk(await $.ui.render({ ...RENDER } as never)).filter((n) => n.props?.inverse).map(textOf)
  expect(await names()).toEqual(['alpha-mate']) // arrived: reverse
  await clock.advance(250)
  expect(await names()).toEqual([]) // 250 ms later: normal
  await clock.advance(250)
  expect(await names()).toEqual(['alpha-mate']) // 500 ms: reverse again
})
