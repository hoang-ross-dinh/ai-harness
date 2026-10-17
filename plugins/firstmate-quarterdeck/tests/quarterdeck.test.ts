import { expect, mock, test } from 'claude-code/testing'
import { RENDER, ROOT, world as realWorld } from './support.ts'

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
    return { value: undefined }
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

test('with FM_QUARTERDECK_HOME unset the pane shows one line and nothing is read, even with FM_HOME set', async ($, on) => {
  const { clock, calls, journal } = realWorld(on, { env: { FM_QUARTERDECK_HOME: '', FM_HOME: ROOT } })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(10_000)
  const ui = await $.ui.mount({ ...RENDER, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'set FM_QUARTERDECK_HOME to the firstmate home' })).toBeDefined()
  await ui.unmount()
  expect(journal.opened).toBe(1)
  expect(calls.reads).toEqual([])
  expect(calls.lists).toEqual([])
  expect(calls.runs).toEqual([])
})

test('the old name /quarterdeck-configure is inert: no pane, no store write', async ($, on) => {
  const { journal, stored } = realWorld(on)
  await $.session.start(START)
  expect(journal.registered.map((c) => c.name)).not.toContain('quarterdeck-configure')
  await $.command.run({ ...COMMAND, command: 'quarterdeck-configure', args: 'monochrome' })
  expect(journal.opens).toEqual([])
  expect(stored.colours).toBeUndefined()
})
