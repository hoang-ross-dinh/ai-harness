// The order of host calls, as a journal. Every host hook the fake host answers is logged, entry and exit, in order, and a
// count and a hash of the whole trace are compared with the literals below. A change in the order of awaits, a lost
// reset in stopPolling, an extra host round trip in the poll or in a blink timer changes the trace. The expected values are
// literals because the test sandbox cannot read files: update them only with a change that is meant to alter the order.
import { expect, test } from 'claude-code/testing'
import { FRAME_MS } from '../hooks/view/anim.js'
import { LEGEND_PANE, SETTINGS_PANE } from '../hooks/view/settings-pane.js'
import { COMMAND, iso, MSG, NOW, RENDER, ROOT, START, statusOf, world } from './helpers/host.ts'

const SETTINGS = { ...COMMAND, command: 'quarterdeck-settings' }
const DEMO = { ...COMMAND, command: 'quarterdeck-demo' }
const pane = (requestId: string) => ({ ...RENDER, requestId, props: { ...RENDER.props, bodyColumns: 50 }, surface: 'terminal' as const })

// `on` for world(): the same hooks, each wrapped to log `> name event` and `< name result`.
function traced(on: any) {
  const log: string[] = []
  const show = (v: unknown) => {
    try {
      return JSON.stringify(v ?? null)
    } catch {
      return String(v)
    }
  }
  const wrapped = (name: string, ...rest: any[]) => {
    const hook = rest.pop()
    on(name, ...rest, async (...a: any[]) => {
      log.push(`> ${name} ${show(a[1])}`)
      const result = await hook(...a)
      log.push(`< ${name} ${show(result)}`)
      return result
    })
  }
  return { on: wrapped as never, log }
}

// FNV-1a over lines.
function fnv(lines: string[]) {
  let h = 2166136261
  for (const c of lines.join('\n')) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  return { count: lines.length, hash: h }
}

// The trace is checked twice. `order` hashes only `> name` and `< name` of each line, so a change of the order or of the
// number of host calls changes it. `full` hashes the whole trace with the arguments, so a text edit (a title, a command
// description, a fixture) changes only that one. On a mismatch the first 40 lines of the trace are printed.
function check(log: string[], expected: { order: { count: number; hash: number }; full: { count: number; hash: number } }) {
  const got = { order: fnv(log.map((l) => l.split(' ', 2).join(' '))), full: fnv(log) }
  if (got.order.hash !== expected.order.hash || got.full.hash !== expected.full.hash) console.log(log.slice(0, 40).join('\n'))
  expect(got.order).toEqual(expected.order)
  expect(got.full).toEqual(expected.full)
}

test('journal: the live pane, two polls with a new message, frames, Escape and the reopen', async ($, on) => {
  const t = traced(on)
  const w = world(t.on, { now: NOW })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await w.clock.advance(0)
  await w.clock.advance(2000)
  w.fs.set(`${ROOT}/state/alpha-mate.inbox/003.msg`, MSG(iso(NOW), 'journal steer'))
  w.fs.set(statusOf('alpha-sample'), `working [at=${NOW / 1000}]: journal step\n`)
  await w.clock.advance(2000)
  await w.clock.advance(FRAME_MS * 4)
  const ui = await $.ui.mount({ ...RENDER, surface: 'terminal' })
  await ui.unmount()
  await w.clock.advance(2000)
  w.escape()
  await w.clock.advance(2100)
  await $.command.run(COMMAND)
  await w.clock.advance(2000)
  await $.command.run(COMMAND)
  await w.clock.advance(10_000)
  check(t.log, { order: { count: 458, hash: 617092868 }, full: { count: 458, hash: 1345179661 } })
})

test('journal: the settings pane, a choice, the legend, Back, Escape and the toggle', async ($, on) => {
  const t = traced(on)
  const w = world(t.on, { now: NOW })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  for (const key of ['preset:high-contrast', 'blink:5s', 'speed:250', 'style:bold', 'refresh:10s', 'legend']) {
    await $.ui.focus({ requestId: SETTINGS_PANE, key } as never)
    await w.clock.advance(300)
  }
  let ui = await $.ui.mount(pane(SETTINGS_PANE))
  await ui.press({ key: 'legend' })
  await ui.unmount()
  await w.clock.advance(300)
  ui = await $.ui.mount(pane(LEGEND_PANE))
  await ui.press({ key: 'back' })
  await ui.unmount()
  await w.clock.advance(300)
  ui = await $.ui.mount(pane(SETTINGS_PANE))
  await ui.press({ key: 'blink:5s' })
  await ui.unmount()
  await w.clock.advance(300)
  await $.command.run(SETTINGS)
  w.escape(SETTINGS_PANE)
  await w.clock.advance(300)
  await $.command.run(SETTINGS)
  await $.command.run(SETTINGS)
  await $.command.run({ ...SETTINGS, args: 'monochrome' })
  await w.clock.advance(1000)
  check(t.log, { order: { count: 154, hash: 2001377659 }, full: { count: 154, hash: 3711169571 } })
})

test('journal: the demo, the mode refused during it, the toggle, Escape and the live pane replacing it', async ($, on) => {
  const t = traced(on)
  const w = world(t.on, { now: NOW, cwd: '/work' })
  await $.session.start(START)
  await $.command.run(DEMO)
  await w.clock.advance(0)
  for (let i = 0; i < 12; i++) await w.clock.advance(500)
  await $.command.run({ ...COMMAND, args: 'cap' })
  await $.command.run(DEMO)
  await w.clock.advance(1000)
  await $.command.run(DEMO)
  await w.clock.advance(2000)
  w.escape()
  await $.command.run(COMMAND)
  await w.clock.advance(2000)
  await $.command.run({ ...COMMAND, args: 'cap' }) // refused while a demo runs: the live pane must have cleared the demo flag
  await w.clock.advance(1000)
  check(t.log, { order: { count: 1277, hash: 1916636715 }, full: { count: 1277, hash: 2291298667 } })
})

test('a hung read, Escape and a reopen: the second pane polls once the busy time has passed', async ($, on) => {
  const w = world(on, { now: NOW, hangRead: new Set([statusOf('alpha-mate')]) })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await w.clock.advance(0)
  await w.clock.advance(4000)
  w.escape()
  await w.clock.advance(2000) // the poll that sees the pane gone stops the first timer
  const reads = w.calls.reads.length
  w.fs.set(statusOf('alpha-mate'), 'working [at=1767344400]: back\n') // the next reads of the second pane are not hung
  await $.command.run(COMMAND) // reopens: a new timer and a new poll
  await w.clock.advance(10_000) // longer than the busy time of a hung poll
  expect(w.calls.reads.length).toBeGreaterThan(reads)
})

// A poll that was hung and ends late must not clear the busy flag of the newer poll (the `seq === mine` guard): the tick after
// it must not start a third poll while the second still runs.
test('a late end of a hung poll does not clear the busy flag of the poll that replaced it', async ($, on) => {
  const releases: (() => void)[] = []
  let runs = 0
  const tmux = () => {
    runs += 1
    if (runs > 2) return Promise.resolve({ exitCode: 0, stdout: 'sess:fm-alpha-mate\n' })
    return new Promise<{ exitCode: number; stdout: string }>((resolve) => releases.push(() => resolve({ exitCode: 0, stdout: 'sess:fm-alpha-mate\n' })))
  }
  const w = world(on, { now: NOW, tmux })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await w.clock.advance(0) // poll 1 starts and hangs in the window list
  await w.clock.advance(10_000) // past the busy time: poll 2 starts and hangs too
  expect(runs).toBe(2)
  releases[0]!() // poll 1 ends late
  await w.clock.advance(2000) // the tick: poll 2 is still inside its busy time
  expect(runs).toBe(2)
})
