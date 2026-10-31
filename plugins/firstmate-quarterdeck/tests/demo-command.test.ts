// /quarterdeck-demo through the mod with mock.clock: nothing read or written, the phases reach the pane, the toggle rules.
import { expect, test } from 'claude-code/testing'
import { FRAME_MS } from '../hooks/view/anim.js'
import { COMMAND, NOW, RENDER, ROOT, START, world } from './helpers/host.ts'
import { cell } from './helpers/cells.ts'

const DEMO = { ...COMMAND, command: 'quarterdeck-demo' }
const BLUE = 0x87afff
const GREEN = 0x00d75f
const SEC = 1000

// The demo in a directory that is no firstmate home, as the captain can run it.
async function started($: any, on: any, over: Record<string, unknown> = {}) {
  const w = world(on, { now: NOW, cwd: '/work', ...over })
  await $.session.start(START)
  await $.command.run(DEMO)
  await w.clock.advance(0)
  return w
}

const find = async ($: any, text: string | RegExp) => {
  const ui = await $.ui.mount({ ...RENDER, surface: 'terminal' })
  const found = await ui.find({ type: 'Text', text })
  await ui.unmount()
  return found
}

test('a full pass reads nothing, runs nothing, writes nothing and draws the demo without a firstmate home', async ($, on) => {
  const { clock, calls, journal } = await started($, on)
  expect(journal.opened).toBe(1)
  await clock.advance(61 * SEC)
  expect(calls.reads).toEqual([])
  expect(calls.lists).toEqual([])
  expect(calls.exists).toEqual(['/work/bin/fm-session-start.sh']) // only the one look at the working directory, at the session start
  expect(calls.runs).toEqual([])
  expect(journal.writes).toBe(0)
  expect(await find($, /quarterdeck is off/)).toBeUndefined()
  expect(await find($, /all hands check/)).toBeDefined() // the log holds the newest demo message
})

test('the instruction flies down a lane in blue, and the reports fly up from a worker line in green, and no path is left bold', async ($, on) => {
  const { clock, journal } = await started($, on)
  await clock.advance(1 * SEC) // the first instruction is sent at 0.5 s
  await clock.advance(FRAME_MS * 3)
  const lanes = journal.blits.filter((b) => b.key === 'lanes')
  expect(lanes.length).toBeGreaterThan(0)
  const fgs = (b: any) => Array.from({ length: b.rows! * b.columns! }, (_, i) => cell(b, Math.floor(i / b.columns!), i % b.columns!).fg)
  const chs = (b: any) => Array.from({ length: b.rows! * b.columns! }, (_, i) => cell(b, Math.floor(i / b.columns!), i % b.columns!).ch).join('')
  expect(lanes.some((b) => fgs(b).includes(BLUE))).toBe(true)
  await clock.advance(8 * SEC) // reports from 8 s
  expect(journal.blits.filter((b) => b.key === 'lanes').some((b) => fgs(b).includes(GREEN))).toBe(true)
  expect(journal.blits.some((b) => chs(b).match(/[━┃┏┓┗┛┣┫┳┻╋]/))).toBe(false) // no heavy glyph at any time
})

test('the phases reach the pane: quiet collapse, cap mode with +2 more, collapse mode again', async ($, on) => {
  const { clock } = await started($, on)
  await clock.advance(35 * SEC)
  expect(await find($, 'gamma-mate ▸ 2 workers · quiet 12m')).toBeDefined()
  expect(await find($, /alpha-mate ▸/)).toBeUndefined() // the other decks stay open
  await clock.advance(7 * SEC) // 42 s: cap mode
  expect(await find($, '+2 more')).toBeDefined()
  expect(await find($, /gamma-mate ▸/)).toBeUndefined() // cap mode never collapses
  await clock.advance(7 * SEC) // 49 s
  expect(await find($, '+2 more')).toBeDefined()
  await clock.advance(5 * SEC) // 54 s: collapse mode again
  expect(await find($, '+2 more')).toBeUndefined()
  expect(await find($, /gamma-mate ▸ 2 workers · quiet/)).toBeDefined()
})

test('the demo log carries the role tags of the sender and the receiver: fm, sm and w', async ($, on) => {
  const { clock } = await started($, on)
  const wanted = [/\[fm\] firstmate ▼ \[sm\] \S+-mate/, /\[sm\] \S+-mate ▼ \[w\] /, /\[w\] \S+ ▲ \[sm\] /] // an instruction, a hop to a worker, a report
  const seen = new Set<number>()
  for (let t = 0; t < 40; t++) { // the log keeps the newest lines only: look at each second of the script
    await clock.advance(SEC)
    for (const [i, re] of wanted.entries()) if (await find($, re)) seen.add(i)
  }
  expect([...seen].sort()).toEqual([0, 1, 2])
})

test('a repeat /quarterdeck-demo closes the pane and no timer remains', async ($, on) => {
  const { clock, journal } = await started($, on)
  await clock.advance(10 * SEC)
  await $.command.run(DEMO)
  expect(journal.closed).toBe(1)
  expect(journal.opened).toBe(1)
  const blits = journal.blits.length
  const panes = journal.panesCalls
  await clock.advance(30 * SEC)
  expect(journal.blits.length).toBe(blits)
  expect(journal.panesCalls).toBe(panes) // no refresh or frame timer asks any more
})

test('an Escape close mid-flight clears the flights and the demo state within one tick', async ($, on) => {
  const { clock, journal, escape } = await started($, on)
  await clock.advance(10 * SEC + 200) // a flight is alive: the report at 10 s
  escape()
  await clock.advance(500) // the next demo refresh finds the pane gone
  const blits = journal.blits.length
  const panes = journal.panesCalls
  await clock.advance(30 * SEC)
  expect(journal.blits.length).toBe(blits)
  expect(journal.panesCalls).toBe(panes)
  expect(await find($, /alpha-mate/)).toBeUndefined() // the demo state is gone: the pane has nothing to draw
})

test('/quarterdeck after an Escape-closed demo opens the live pane with no demo text', async ($, on) => {
  const { clock, calls, journal, escape } = await started($, on, { cwd: ROOT })
  await clock.advance(10 * SEC)
  escape()
  await $.command.run(COMMAND)
  expect(journal.opened).toBe(2)
  await clock.advance(2 * SEC)
  expect(calls.reads.length).toBeGreaterThan(0)
  expect(await find($, /new steer/)).toBeDefined()
  expect(await find($, /option A/)).toBeUndefined()
})

test('/quarterdeck-demo after an Escape-closed demo starts a fresh pass', async ($, on) => {
  const { clock, journal, escape } = await started($, on)
  await clock.advance(61 * SEC) // the log holds the end of the pass
  expect(await find($, /all hands check/)).toBeDefined()
  escape()
  await $.command.run(DEMO)
  expect(journal.opened).toBe(2)
  expect(journal.closed).toBe(0)
  await clock.advance(1 * SEC)
  expect(await find($, /all hands check/)).toBeUndefined() // no row of the old pass
  expect(await find($, /backoff option A/)).toBeDefined() // the new pass sent its first instruction
})

test('/quarterdeck while the demo runs closes the demo first and opens the live pane', async ($, on) => {
  const { clock, calls, journal } = await started($, on, { cwd: ROOT })
  await clock.advance(10 * SEC)
  expect(calls.reads).toEqual([])
  await $.command.run(COMMAND)
  expect(journal.closed).toBe(1)
  expect(journal.opened).toBe(2)
  await clock.advance(2 * SEC)
  expect(calls.reads.length).toBeGreaterThan(0) // the live feed reads
  expect(await find($, /new steer/)).toBeDefined()
  expect(await find($, /option A/)).toBeUndefined() // no demo text is left
})

test('/quarterdeck-demo while the live pane is open closes it and runs the demo', async ($, on) => {
  const { clock, calls, journal } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(2 * SEC)
  expect(await find($, /new steer/)).toBeDefined()
  const reads = calls.reads.length
  await $.command.run(DEMO)
  expect(journal.closed).toBe(1)
  expect(journal.opened).toBe(2)
  await clock.advance(10 * SEC)
  expect(calls.reads.length).toBe(reads) // the live reads stopped
  expect(await find($, /new steer/)).toBeUndefined()
  expect(await find($, /option A/)).toBeDefined()
})

test('the demo leaves the stored mode and the live pane after it draws the stored mode', async ($, on) => {
  const { clock, journal } = await started($, on, { now: NOW + 60 * 60 * SEC, cwd: ROOT })
  await clock.advance(45 * SEC) // cap phase of the script
  const cap = await $.command.run({ ...COMMAND, args: 'cap' })
  expect(cap.text).toMatch(/demo is running/)
  expect((await $.command.run({ ...COMMAND, args: 'collapse' })).text).toMatch(/demo is running/)
  await $.command.run(COMMAND) // back to the live pane
  await clock.advance(2 * SEC)
  expect(journal.opened).toBe(2)
  expect(await find($, /alpha-mate ▸ 1 worker · quiet/)).toBeDefined() // the module mode is collapse, not the demo's cap
  await $.command.run(COMMAND) // close it, then a new session reads the store again
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(2 * SEC)
  expect(await find($, /alpha-mate ▸ 1 worker · quiet/)).toBeDefined() // the store still holds collapse
})

test('the demo blinks the receiver name as each demo message arrives: reverse, normal after 250 ms, normal after 2 s', async ($, on) => {
  const { clock } = await started($, on, { store: { blinkSpeed: '250', blinkStyle: 'reverse' } })
  const names = async () => {
    const out: string[] = []
    const walk = (n: any) => {
      if (typeof n === 'string') return
      if (n.props?.inverse) out.push((n.children ?? []).join(''))
      ;(n.children ?? []).forEach(walk)
    }
    walk(await $.ui.render({ ...RENDER, props: { ...RENDER.props, scroll: { offset: 0, bodyRows: 60 } } })) // a pane that holds the whole map: the collapse rule hides idle workers in a short one
    return out
  }
  // sample every 50 ms over the first 10 s of the script: every receiver blinks in 250 ms steps and ends normal
  const seen: Record<string, number[]> = {}
  for (let t = 0; t < 10 * SEC; t += 50) {
    for (const n of await names()) (seen[n] ??= []).push(t)
    await clock.advance(50)
  }
  expect(Object.keys(seen).sort()).toEqual(expect.arrayContaining(['alpha-mate', 'beta-mate', 'gamma-mate', 'alpha-worker-1']))
  for (const [name, times] of Object.entries(seen)) {
    const runs = times.reduce<number[][]>((r, t) => (r.length && t - r.at(-1)!.at(-1)! <= 50 ? (r.at(-1)!.push(t), r) : [...r, [t]]), [])
    // a reverse period is 250 ms (5 samples). The firstmate gets the reports of two mates in one poll, and the mate report rows put their
    // arrivals 250 ms apart, so its runs join: the bound is two periods. Every other receiver gets one flight in the window.
    const limit = name === 'firstmate' ? 2 * 5 + 1 : 5 + 1
    for (const run of runs) expect(run.length).toBeLessThanOrEqual(limit)
  }
  await clock.advance(60 * SEC)
  // after the last message of the script (58 s) and its blink nothing stays reversed
  expect((await names()).length).toBe(0)
})

test('the demo refreshes every 100 ms whatever the Refresh setting says', async ($, on) => {
  const { clock, journal } = await started($, on, { store: { refresh: '10s' } })
  const before = journal.invalidations
  await clock.advance(1000)
  expect(journal.invalidations - before).toBeGreaterThanOrEqual(10) // one drawing per 100 ms
  await $.command.run(DEMO) // close
})

test('a pane that closes during the paint of a frame starts no blink for an arrival of that frame', async ($, on) => {
  let close = () => {}
  let seen = -1 // the drawings asked for at the moment of the close
  let w: any
  // the first instruction flies from 1 s: the pane closes while its third frame is being painted
  w = world(on, {
    now: NOW,
    cwd: '/work',
    store: { blink: '5s' },
    onBlit: async (_h, n) => {
      if (seen < 0 && n === 3) {
        seen = w.journal.invalidations
        close()
      }
    },
  })
  close = () => w.escape()
  await $.session.start(START)
  await $.command.run(DEMO)
  await w.clock.advance(1000 + FRAME_MS * 10)
  expect(seen).toBeGreaterThan(-1)
  await w.clock.advance(6000)
  expect(w.journal.invalidations).toBe(seen) // an arrival after the close asks for no drawing and starts no timer
})
