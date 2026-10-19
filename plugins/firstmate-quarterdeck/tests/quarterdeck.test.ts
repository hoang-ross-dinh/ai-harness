import { expect, mock, test } from 'claude-code/testing'
import { MATE_HOME, RENDER, ROOT, tree, world as realWorld } from './helpers/host.ts'

const PANE = {
  plugin: 'firstmate-quarterdeck',
  component: 'Pane',
  requestId: 'quarterdeck',
  viewport: { columns: 200, rows: 50 },
  props: {
    title: 'Quarterdeck',
    isFocused: false,
    bodyColumns: 96,
    placement: 'inline',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const START = { cwd: '/work', surface: 'terminal' as const, isInteractive: true }

const COMMAND = { command: 'quarterdeck', args: '', origin: { kind: 'composer' as const }, presentation: { layout: 'main' as const, isFullscreen: false, columns: 80 } }
const STOCK = 'STOCK-DRAWING'

function world(on: Parameters<typeof mock.env>[0], env: Record<string, string>) {
  mock.env(on, env)
  mock.clock(on)
  mock.store(on)
  const journal = { commands: [] as string[], opened: [] as string[] }
  on('command.register', async (_$, e) => {
    journal.commands.push(e.name)
    return { value: { command: e.name } }
  })
  on('ui.open', async (_$, e) => {
    journal.opened.push(e.id)
    return { value: undefined } as never
  })
  on('session.start', async (_$, e) => ({ cwd: e.cwd }))
  on('command.run', async () => ({}))
  on('ui.render', async () => ({ type: 'Text', props: {}, children: [STOCK] }))
  return journal
}

test('with FM_QUARTERDECK=1 the mod registers /quarterdeck, /quarterdeck-demo and /quarterdeck-settings', async ($, on) => {
  const { commands } = world(on, { FM_QUARTERDECK: '1' })
  await $.session.start(START)
  expect(commands).toEqual(['quarterdeck', 'quarterdeck-demo', 'quarterdeck-settings'])
})

for (const [label, env] of [['unset', {}], ['0', { FM_QUARTERDECK: '0' }], ['true', { FM_QUARTERDECK: 'true' }]] as const) {
  test(`with FM_QUARTERDECK ${label} the mod registers, opens and draws nothing`, async ($, on) => {
    const { commands, opened } = world(on, env)
    await $.session.start(START)
    expect(commands).toEqual([])
    await $.command.run(COMMAND)
    await $.command.run({ ...COMMAND, command: 'quarterdeck-demo' })
    await $.command.run({ ...COMMAND, command: 'quarterdeck-settings' })
    await $.command.run({ ...COMMAND, command: 'quarterdeck-settings', args: 'monochrome' })
    expect(opened).toEqual([])
    expect(JSON.stringify(await $.ui.render({ ...PANE, surface: 'terminal' }))).toContain(STOCK)
  })
}

// --- the directory: a firstmate home, a second mate home and a plain directory ---

const PLAIN = '/work' // a plain directory: neither marker file
const WARNING = `quarterdeck is off: ${PLAIN} is not a firstmate home`

test('in a plain directory the live pane stays off with one line, nothing is read, and the toast shows once per session', async ($, on) => {
  const { clock, calls, journal } = realWorld(on, { cwd: PLAIN, env: { FM_HOME: ROOT } })
  await $.session.start(START)
  expect(journal.toasts).toEqual([WARNING]) // once, at the start of the session
  await $.command.run(COMMAND)
  await clock.advance(10_000)
  const ui = await $.ui.mount({ ...RENDER, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: WARNING })).toBeDefined() // the same text is the pane's one line
  await ui.unmount()
  await $.command.run(COMMAND) // close
  await $.command.run(COMMAND) // open again
  expect(journal.opened).toBe(2)
  expect(calls.reads).toEqual([])
  expect(calls.lists).toEqual([])
  expect(calls.runs).toEqual([])
  expect(new Set(calls.exists)).toEqual(new Set([PLAIN + '/bin/fm-session-start.sh'])) // only the look at the directory
  expect(journal.toasts).toEqual([WARNING]) // not again at the second open
  expect(journal.writes).toBe(0)
})

test('the warning is cut to the pane width', async ($, on) => {
  const long = '/very/long/directory/name/' + 'x'.repeat(60)
  const { clock, journal } = realWorld(on, { cwd: long })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  expect(journal.toasts).toEqual([`quarterdeck is off: ${long} is not a firstmate home`])
  const text = (n: any): string => (typeof n === 'string' ? n : (n.children ?? []).map(text).join(''))
  const line = text(await $.ui.render({ ...RENDER } as never))
  expect([...line].length).toBeLessThanOrEqual(50)
  expect(line).toMatch(/^quarterdeck is off: .*…$/)
})

test('in a firstmate home the live pane works and there is no warning', async ($, on) => {
  const { clock, calls, journal } = realWorld(on, { cwd: ROOT })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(2000)
  expect(journal.toasts).toEqual([])
  expect(calls.reads.length).toBeGreaterThan(0)
  const tree = JSON.stringify(await $.ui.render({ ...RENDER } as never))
  expect(tree).toContain('alpha-mate')
  expect(tree).not.toContain('quarterdeck is off')
})

test('in a second mate home the live pane works and shows its own records', async ($, on) => {
  const { clock, calls, journal } = realWorld(on, { cwd: MATE_HOME })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(2000)
  expect(journal.toasts).toEqual([])
  expect(calls.reads.some((p: string) => p.startsWith(MATE_HOME + '/state/'))).toBe(true) // its own state
  expect(calls.reads.some((p: string) => p.startsWith(ROOT))).toBe(false) // not the main home
  const tree = JSON.stringify(await $.ui.render({ ...RENDER } as never))
  expect(tree).toContain('alpha-sample') // its own worker, from its own state
  expect(tree).not.toContain('quarterdeck is off')
  expect(journal.writes).toBe(0)
})

for (const [drop, label] of [['/bin/fm-session-start.sh', 'the session start script'], ['/AGENTS.md', 'AGENTS.md']] as const) {
  test(`a directory without ${label} is not a firstmate home`, async ($, on) => {
    const fs = tree()
    fs.delete(ROOT + drop)
    const { calls, journal } = realWorld(on, { fs })
    await $.session.start(START)
    await $.command.run(COMMAND)
    expect(journal.toasts).toEqual([`quarterdeck is off: ${ROOT} is not a firstmate home`])
    expect(calls.reads).toEqual([])
  })
}

test('a missing session working directory gives a readable warning and reads nothing', async ($, on) => {
  const { calls, journal } = realWorld(on, { noCwd: true })
  await $.session.start(START)
  await $.command.run(COMMAND)
  expect(journal.toasts).toEqual(['quarterdeck is off: the working directory is not a firstmate home'])
  const line = JSON.stringify(await $.ui.render({ ...RENDER } as never))
  expect(line).toContain('quarterdeck is off: the working directory is not …') // cut to the 50 columns of the pane
  expect(calls.reads).toEqual([])
  expect(calls.lists).toEqual([])
})

test('an empty session working directory reads the same way', async ($, on) => {
  const { journal } = realWorld(on, { cwd: '' })
  await $.session.start(START)
  expect(journal.toasts).toEqual(['quarterdeck is off: the working directory is not a firstmate home'])
})

test('a home that follows another home does not read the first home\'s second mates', async ($, on) => {
  const fs = tree()
  fs.set('/h2/bin/fm-session-start.sh', '')
  fs.set('/h2/AGENTS.md', '')
  fs.set('/h2/data/secondmates.md', '- garbled line without fields\n') // lines that parse to nothing: the old list must not stand in
  fs.set('/h2/state/x.meta', 'kind=secondmate\n')
  let cwd = ROOT
  const { clock, calls } = realWorld(on, { fs, cwdOf: () => cwd })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(2000)
  expect(calls.reads.some((p: string) => p.startsWith(MATE_HOME))).toBe(true) // the first home reads its second mate
  await $.command.run(COMMAND) // close
  calls.reads.length = 0
  cwd = '/h2' // the session moved to another home
  await $.command.run(COMMAND)
  await clock.advance(2000)
  expect(calls.reads.length).toBeGreaterThan(0)
  expect(calls.reads.some((p: string) => p.startsWith(MATE_HOME))).toBe(false)
})

test('/quarterdeck-demo and /quarterdeck-settings work in a plain directory: no record is read', async ($, on) => {
  const { clock, calls, journal } = realWorld(on, { cwd: PLAIN })
  await $.session.start(START)
  await $.command.run({ ...COMMAND, command: 'quarterdeck-demo' })
  await clock.advance(5000)
  const demo = JSON.stringify(await $.ui.render({ ...RENDER } as never))
  expect(demo).not.toContain('quarterdeck is off')
  expect(demo).toContain('alpha-mate') // the invented crew
  await $.command.run({ ...COMMAND, command: 'quarterdeck-demo' }) // close
  await $.command.run({ ...COMMAND, command: 'quarterdeck-settings' })
  expect(journal.opens.map((o) => o.id)).toEqual(['quarterdeck', 'quarterdeck-settings'])
  expect(calls.reads).toEqual([])
  expect(calls.lists).toEqual([])
})

test('the old name /quarterdeck-configure is inert: no pane, no store write', async ($, on) => {
  const { journal, stored } = realWorld(on)
  await $.session.start(START)
  expect(journal.registered.map((c) => c.name)).not.toContain('quarterdeck-configure')
  await $.command.run({ ...COMMAND, command: 'quarterdeck-configure', args: 'monochrome' })
  expect(journal.opens).toEqual([])
  expect(stored.colours).toBeUndefined()
})
