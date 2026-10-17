// The receiver blink: the pure Blinks state, the name drawing, and the timers through the mod.
import { expect, test } from 'claude-code/testing'
import { FRAME_MS, flightPath, makeFlight } from '../hooks/anim.js'
import { plan } from '../hooks/layout.js'
import { BLINK_CHOICES, BLINK_NAMES, Blinks, DEFAULT_BLINK, DEFAULT_SPEED, DEFAULT_STYLE, SPEED_NAMES, STYLE_NAMES, blinkLook, blinkMs, blinkName, effectiveStyle, speedMs, speedName, styleName } from '../hooks/blink.js'
import { Station } from '../hooks/draw.js'
import { PRESET_NAMES } from '../hooks/theme.js'
import { COMMAND, MATE_HOME, ROOT, MSG, RENDER, START, world } from './support.ts'

const NOW = Date.UTC(2026, 0, 2, 10, 0, 0)
const BLINK_STEP_MS = 250 // the speed the older tests keep
const OLD = { blinkSpeed: '250', blinkStyle: 'reverse' } // the look of rounds 1 to 3: 250 ms steps, reverse video
const table = { Text: (p: any) => ({ type: 'Text', props: p, children: p.children }) }
const walk = (n: any, out: any[] = []): any[] => (typeof n === 'string' ? out : (out.push(n), (n.children ?? []).forEach((c: any) => walk(c, out)), out))
const textOf = (n: any): string => (typeof n === 'string' ? n : (n.children ?? []).map(textOf).join(''))

// --- the pure state ---

test('the choices are off, 1s, 2s, 3s and 5s, and 2s is the default', () => {
  expect(BLINK_NAMES).toEqual(['off', '1s', '2s', '3s', '5s'])
  expect(BLINK_CHOICES).toEqual({ off: 0, '1s': 1000, '2s': 2000, '3s': 3000, '5s': 5000 })
  expect(DEFAULT_BLINK).toBe('2s')
  expect(blinkName(' 3S ')).toBe('3s')
  for (const bad of ['', '4s', undefined, null, 2, '__proto__', 'toString']) expect(blinkName(bad as never)).toBeNull()
  expect(blinkMs('junk')).toBe(2000)
  expect(blinkMs('off')).toBe(0)
})

test('the phase follows the elapsed time: reverse on even steps, normal on odd steps, and normal from the blink time on', () => {
    for (const ms of Object.values(BLINK_CHOICES).filter(Boolean)) {
    const b = new Blinks(ms, 250)
    b.start('x', 1000)
    for (let e = 0; e < ms; e += 125) expect(b.reversed('x', 1000 + e)).toBe(Math.floor(e / 250) % 2 === 0) // 0, 249 on; 250, 499 off ...
    expect(b.reversed('x', 1000 + 249)).toBe(true)
    expect(b.reversed('x', 1000 + 250)).toBe(false)
    expect(b.reversed('x', 1000 + 500)).toBe(true)
    expect(b.reversed('x', 1000 + ms - 1)).toBe(false) // the last step is normal
    expect(b.reversed('x', 1000 + ms)).toBe(false)
    expect(b.reversed('x', 1000 + ms + 250)).toBe(false) // stays normal
    expect(b.reversed('x', 999)).toBe(false) // before the start
  }
})

test('a late timer cannot shift the phase: the phase is read from the time, and a jump past the end gives normal', () => {
  const b = new Blinks(2000, 250)
  b.start('x', 0)
  expect(b.reversed('x', 500)).toBe(true) // a timer that skipped the steps at 250: still step 2, reverse
  expect(b.reversed('x', 750)).toBe(false)
  expect(b.prune(1999)).toBe(true)
  expect(b.reversed('x', 99999)).toBe(false) // a jump past the end
  expect(b.prune(99999)).toBe(false) // and the blink is forgotten
  expect(b.untilNext(99999)).toBeNull()
})

test('untilNext gives the time to the next step of any receiver, and null when none blinks', () => {
  const b = new Blinks(2000, 250)
  expect(b.untilNext(0)).toBeNull()
  b.start('x', 0)
  expect(b.untilNext(0)).toBe(250)
  expect(b.untilNext(100)).toBe(150)
  expect(b.untilNext(250)).toBe(250)
  b.start('y', 100) // another receiver, 100 ms later
  expect(b.untilNext(100)).toBe(150) // x steps first
  expect(b.untilNext(260)).toBe(90) // then y at 350
  expect(b.untilNext(2000)).toBe(100 + 250 - 250) // x ended at 2000: its edge is now, y steps at 2100
})

test('blink off never reverses, and a new arrival at the same receiver starts the blink again', () => {
  const off = new Blinks(0, 250)
  off.start('x', 0)
  expect(off.reversed('x', 0)).toBe(false)
  expect(off.untilNext(0)).toBeNull()
  const b = new Blinks(2000, 250)
  b.start('x', 0)
  b.start('y', 0)
  expect(b.reversed('x', 750)).toBe(false) // step 3: normal
  b.start('x', 750)
  expect(b.reversed('x', 750)).toBe(true) // restarted
  expect(b.reversed('y', 750)).toBe(false) // another receiver keeps its own start
  expect(b.reversed('nobody', 750)).toBe(false)
})

test('Flight.step reports the arrival once, and a flight that follows a new layout keeps it', () => {
  const path = { key: 'lanes', id: 'h', rows: 3, cells: [[0, 0], [1, 0], [2, 0]] }
  const f: any = makeFlight(path as never, { from: 'a', to: 'b', dir: 'down' } as never)
  expect([f.step(), f.step(), f.step(), f.step()]).toEqual([false, true, false, false]) // arrives on the last cell, once
  expect(f.arrived).toBe(true)
  const p = plan(
    { firstmate: { id: 'firstmate', name: 'firstmate', state: 'idle', age: '', last: '' }, decks: [{ mate: { id: 'b', kind: 'secondmate', name: 'b', state: 'idle', age: '', last: '' }, workers: [], lastAt: NOW }], messages: [] } as never,
    { now: NOW },
  )
  const g = Object.assign(makeFlight(flightPath(p, { from: 'firstmate', to: 'b', dir: 'down' })!, { from: 'firstmate', to: 'b', dir: 'down' } as never), { pos: 1, arrived: true }).follow(p)!
  expect(g.arrived).toBe(true)
  expect(g.step()).toBe(false)
})

// --- the drawing: the name only ---

test('a blinking station reverses its name only: the mark, the age and the text stay as they are', () => {
  const a = { id: 'alpha-mate', kind: 'secondmate', name: 'alpha-mate', state: 'working', age: '1m', last: 'on track' }
  for (const firstmate of [false, true]) {
    const on: any = new Station(a, { firstmate, reversed: true }).draw(table as never, 'k', 50)
    const off: any = new Station(a, { firstmate }).draw(table as never, 'k', 50)
    const [, mark, name, tail] = on.children
    expect(name.props.inverse).toBe(true)
    expect(textOf(name)).toBe('alpha-mate')
    expect(mark.props.inverse).toBeUndefined()
    expect(tail.props.inverse).toBeUndefined()
    expect(walk(off).some((n) => n.props?.inverse)).toBe(false)
    expect(textOf(on)).toBe(textOf(off)) // same text, same width
    expect(on.children[1]).toEqual(off.children[1])
    expect(on.children[3]).toEqual(off.children[3])
  }
})

// --- the timers through the mod ---

const statusOf = (id: string) => `${id === 'alpha-sample' ? MATE_HOME : ROOT}/state/${id}.status`
const reversedNames = async ($: any) => walk(await $.ui.render({ ...RENDER } as never)).filter((n) => n.props?.inverse).map(textOf)

async function started($: any, on: any, over: Record<string, unknown> = {}) {
  const w = world(on, { now: NOW, ...over })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await w.clock.advance(0)
  return w
}
// A report written in the file reaches the mate's name `ARRIVE` ms after the poll sees it: 3 frames (the dot ends right of the ┬).
const ARRIVE = FRAME_MS * 3
const report = (fs: Map<string, string>, id: string) => fs.set(statusOf(id), fs.get(statusOf(id)) + `working [at=${NOW / 1000}]: step\n`)

for (const [ms, blinkOver] of [[2000, {}], [1000, { blink: '1s' }], [5000, { blink: '5s' }]] as const) {
  test(`the receiver name blinks every 250 ms for ${ms} ms after the flight arrives, then stays normal`, async ($, on) => {
    const { clock, fs } = await started($, on, { store: { ...OLD, ...blinkOver } })
    report(fs, 'alpha-sample') // a worker report: the receiver is the second mate
    await clock.advance(2000 + ARRIVE - 1)
    expect(await reversedNames($)).toEqual([]) // the dot has not arrived
    await clock.advance(1)
    expect(await reversedNames($)).toEqual(['alpha-mate']) // arrival: reverse
    const steps = ms / BLINK_STEP_MS
    for (let i = 1; i <= steps; i++) {
      await clock.advance(BLINK_STEP_MS - 1)
      expect(await reversedNames($)).toEqual(i % 2 ? ['alpha-mate'] : []) // just before step i: the state of step i - 1
      await clock.advance(1)
      expect(await reversedNames($)).toEqual(i % 2 === 0 && i < steps ? ['alpha-mate'] : []) // on step i; the last step is normal
    }
    // the last step reached the blink time: nothing blinks again
    await clock.advance(10000)
    expect(await reversedNames($)).toEqual([])
  })
}

test('with blink off no name reverses',async ($, on) => {
  const { clock, fs } = await started($, on, { store: { ...OLD, blink: 'off' } })
  report(fs, 'alpha-mate')
  await clock.advance(2000 + 10 * FRAME_MS)
  expect(await reversedNames($)).toEqual([])
  await clock.advance(2000)
  expect(await reversedNames($)).toEqual([])
})

// Samples the reversed names every 50 ms for `ms` and returns the times (from the start of the call) at which each name was seen.
async function sample($: any, clock: any, ms: number) {
  const seen: Record<string, number[]> = {}
  for (let t = 0; t <= ms; t += 50) {
    for (const n of await reversedNames($)) (seen[n] ??= []).push(t)
    await clock.advance(50)
  }
  return seen
}
// The times of the first and last sample of each run of consecutive samples: the edges of the blink, to 50 ms.
const edges = (times: number[]) => times.filter((t, i) => i === 0 || t - times[i - 1] > 50).map((t) => t)

test('the firstmate and a worker blink every 250 ms for the blink time too, from their own arrival', async ($, on) => {
  const { clock, fs } = await started($, on, { store: OLD })
  report(fs, 'alpha-mate') // a mate report: the receiver is the firstmate
  const a = await sample($, clock, 4500)
  expect(Object.keys(a)).toEqual(['firstmate'])
  const starts = edges(a.firstmate) // 4 reverse periods of 250 ms, 500 ms apart
  expect(starts).toHaveLength(4)
  starts.slice(1).forEach((t, i) => expect(t - starts[i]).toBe(500))
  fs.set(`${MATE_HOME}/state/alpha-sample.inbox/001.msg`, MSG('2026-01-02T10:00:01Z', 'go on')) // an instruction: the receiver is the worker
  const w = await sample($, clock, 4500)
  expect(Object.keys(w)).toEqual(['alpha-sample'])
  const ws = edges(w['alpha-sample'])
  expect(ws).toHaveLength(4)
  ws.slice(1).forEach((t, i) => expect(t - ws[i]).toBe(500))
  expect(w['alpha-sample'].length).toBe(4 * 5) // each reverse period is 5 samples of 50 ms
})

test('two receivers blink independently, each 250 ms from its own arrival', async ($, on) => {
  const { clock, fs } = await started($, on, { store: OLD })
  report(fs, 'alpha-mate') // receiver: the firstmate
  await clock.advance(1000) // the second report arrives some time into the first blink, whatever the poll offset
  report(fs, 'alpha-sample') // receiver: the second mate
  const seen = await sample($, clock, 5000)
  const [fm, mate] = [seen.firstmate, seen['alpha-mate']]
  expect(fm?.length).toBeGreaterThan(0)
  expect(mate?.length).toBeGreaterThan(0)
  for (const times of [fm, mate]) {
    const e = edges(times)
    e.slice(1).forEach((t, i) => expect(t - e[i]).toBe(500)) // 250 ms on, 250 ms off, whatever the start
  }
})

test('a new arrival at the same receiver restarts the blink', async ($, on) => {
  const { clock, fs } = await started($, on, { store: { ...OLD, blink: '5s' } })
  report(fs, 'alpha-sample')
  let t = 0
  const first = async () => {
    for (; t < 5000; t += 50) {
      if ((await reversedNames($)).length) return
      await clock.advance(50)
    }
    throw new Error('no arrival')
  }
  await first() // the first arrival: T1
  await clock.advance(1000) // some time into the blink, the second report goes in
  fs.set(statusOf('alpha-sample'), fs.get(statusOf('alpha-sample')) + `working [at=${NOW / 1000 + 1}]: again\n`)
  await clock.advance(4250) // T1 + 5250: the first blink has ended, the second arrival is at most 3000 after T1
  const seen = await sample($, clock, 500) // T1 + 5250 to T1 + 5750: a restarted blink (it ends at T2 + 5000, T2 > T1 + 1000) shows reverse here
  expect(seen['alpha-mate']?.length).toBeGreaterThan(0)
})

test('closing the pane stops the blink timers', async ($, on) => {
  const { clock, fs, journal } = await started($, on)
  report(fs, 'alpha-sample')
  await clock.advance(2000 + ARRIVE)
  await $.command.run(COMMAND) // close
  const n = journal.invalidations
  await clock.advance(5000)
  expect(journal.invalidations).toBe(n)
  expect(PRESET_NAMES.length).toBe(4)
})
