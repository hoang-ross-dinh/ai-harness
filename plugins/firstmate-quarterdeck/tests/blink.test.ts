// The receiver blink: the pure Blinks state, the name drawing, and the timers through the mod.
import { expect, test } from 'claude-code/testing'
import { FRAME_MS } from '../hooks/anim.js'
import { BLINK_CHOICES, BLINK_NAMES, BLINK_STEP_MS, Blinks, DEFAULT_BLINK, blinkMs, blinkName } from '../hooks/blink.js'
import { Station } from '../hooks/draw.js'
import { PRESET_NAMES } from '../hooks/theme.js'
import { COMMAND, MATE_HOME, ROOT, MSG, RENDER, START, world } from './support.ts'

const NOW = Date.UTC(2026, 0, 2, 10, 0, 0)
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

test('a blink switches reverse and normal every 250 ms and ends on normal, for every blink time', () => {
  expect(BLINK_STEP_MS).toBe(250)
  for (const ms of Object.values(BLINK_CHOICES).filter(Boolean)) {
    const b = new Blinks(ms)
    b.start('x')
    const seen = [b.reversed('x')]
    while (b.step('x')) seen.push(b.reversed('x'))
    expect(seen.length).toBe(ms / BLINK_STEP_MS) // one state per 250 ms
    seen.forEach((on, i) => expect(on).toBe(i % 2 === 0)) // on first, then off, on, off
    expect(b.reversed('x')).toBe(false) // stays normal after the blink time
    expect(b.step('x')).toBe(false)
    expect(seen.at(-1)).toBe(false) // the last state before the end is normal
  }
})

test('blink off never reverses, and a new arrival at the same receiver starts the blink again', () => {
  const off = new Blinks(0)
  off.start('x')
  expect(off.reversed('x')).toBe(false)
  const b = new Blinks(2000)
  b.start('x')
  b.start('y')
  b.step('x')
  b.step('x')
  b.step('x') // x is on tick 3: normal
  expect(b.reversed('x')).toBe(false)
  b.start('x')
  expect(b.reversed('x')).toBe(true) // restarted
  expect(b.reversed('y')).toBe(true) // another receiver is not touched
  expect(b.step('nobody')).toBe(false)
  expect(b.reversed('nobody')).toBe(false)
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

const statusOf = (id: string) => `${id === 'cod-alpha-sample' ? MATE_HOME : ROOT}/state/${id}.status`
const reversedNames = async ($: any) => walk(await $.ui.render({ ...RENDER } as never)).filter((n) => n.props?.inverse).map(textOf)

async function started($: any, on: any, over: Record<string, unknown> = {}) {
  const w = world(on, { now: NOW, ...over })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await w.clock.advance(0)
  return w
}
// A report written in the file reaches the mate's name `ARRIVE` ms after the poll sees it: 2 frames.
const ARRIVE = FRAME_MS * 2
const report = (fs: Map<string, string>, id: string) => fs.set(statusOf(id), fs.get(statusOf(id)) + `working [at=${NOW / 1000}]: step\n`)

for (const [ms, blinkOver] of [[2000, {}], [1000, { blink: '1s' }], [5000, { blink: '5s' }]] as const) {
  test(`the receiver name blinks every 250 ms for ${ms} ms after the flight arrives, then stays normal`, async ($, on) => {
    const { clock, fs } = await started($, on, { store: blinkOver })
    report(fs, 'cod-alpha-sample') // a worker report: the receiver is the second mate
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
  const { clock, fs } = await started($, on, { store: { blink: 'off' } })
  report(fs, 'alpha-mate')
  await clock.advance(2000 + 10 * FRAME_MS)
  expect(await reversedNames($)).toEqual([])
  await clock.advance(2000)
  expect(await reversedNames($)).toEqual([])
})

test('the firstmate and a worker blink as receivers too', async ($, on) => {
  const { clock, fs } = await started($, on)
  report(fs, 'alpha-mate') // a mate report: the receiver is the firstmate
  await clock.advance(2000 + 10 * FRAME_MS)
  expect(await reversedNames($)).toContain('firstmate')
  await clock.advance(2500)
  expect(await reversedNames($)).toEqual([])
  fs.set(`${MATE_HOME}/state/cod-alpha-sample.inbox/001.msg`, MSG('2026-01-02T10:00:01Z', 'go on')) // an instruction: the receiver is the worker
  const seen = new Set<string>() // the poll has no fixed offset: sample for as long as one poll and one blink take
  for (let t = 0; t < 4500; t += 50) {
    await clock.advance(50)
    for (const n of await reversedNames($)) seen.add(n)
  }
  expect([...seen]).toEqual(['alpha-sample']) // shortName drops the cod- prefix
})

test('a new arrival at the same receiver restarts the blink', async ($, on) => {
  const { clock, fs } = await started($, on, { store: { blink: '5s' } })
  report(fs, 'cod-alpha-sample')
  await clock.advance(2000 + ARRIVE) // arrival 1 at 2166
  fs.set(statusOf('cod-alpha-sample'), fs.get(statusOf('cod-alpha-sample')) + `working [at=${NOW / 1000 + 1}]: again\n`)
  await clock.advance(2000) // arrival 2 at 4166
  await clock.advance(3500) // 7666: the first blink ended at 7166, the second runs to 9166 and is on at its tick 14
  expect(await reversedNames($)).toEqual(['alpha-mate'])
})

test('closing the pane stops the blink timers', async ($, on) => {
  const { clock, fs, journal } = await started($, on)
  report(fs, 'cod-alpha-sample')
  await clock.advance(2000 + ARRIVE)
  await $.command.run(COMMAND) // close
  const n = journal.invalidations
  await clock.advance(5000)
  expect(journal.invalidations).toBe(n)
  expect(PRESET_NAMES.length).toBe(4)
})
