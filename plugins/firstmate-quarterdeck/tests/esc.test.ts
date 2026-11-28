// Which panes Esc closes: not the live pane and not the demo (they take no focus, so the Esc that stops Claude Code must not close them),
// and the slash command stays the way to close the live pane. The settings pane keeps Esc. The legend asserts live in legend.test.ts.
// The host closes a pane on Esc only WHEN the open sets closeOnEscape to true, and it refuses `false`, so "off" is the key left out.
import { expect, test } from 'claude-code/testing'
import { COMMAND, NOW, START, world } from './helpers/host.ts'

const DEMO = { ...COMMAND, command: 'quarterdeck-demo' }
const SETTINGS = { ...COMMAND, command: 'quarterdeck-settings' }

test('the live pane opens with no closeOnEscape key, so Esc leaves it open', async ($, on) => {
  const { journal } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(COMMAND)
  expect(journal.opens).toHaveLength(1)
  expect(journal.opens[0]).toMatchObject({ id: 'quarterdeck' })
  expect(journal.opens[0]).not.toHaveProperty('closeOnEscape')
})

test('the demo pane opens with no closeOnEscape key, so Esc leaves it open', async ($, on) => {
  const { journal } = world(on, { now: NOW, cwd: '/work' })
  await $.session.start(START)
  await $.command.run(DEMO)
  expect(journal.opens).toHaveLength(1)
  expect(journal.opens[0]).toMatchObject({ id: 'quarterdeck' })
  expect(journal.opens[0]).not.toHaveProperty('closeOnEscape')
})

test('the live pane reopened after /quarterdeck-demo also has no closeOnEscape key', async ($, on) => {
  const { journal } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(DEMO)
  await $.command.run(COMMAND) // closes the demo, then opens the live pane
  expect(journal.opens.map((o) => o.closeOnEscape)).toEqual([undefined, undefined])
})

test('the settings pane keeps focus and closeOnEscape on', async ($, on) => {
  const { journal } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(SETTINGS)
  expect(journal.opens[0]).toMatchObject({ id: 'quarterdeck-settings', focus: true, closeOnEscape: true })
})

test('/quarterdeck closes the live pane while it is open', async ($, on) => {
  const { journal, pane } = world(on, { now: NOW })
  await $.session.start(START)
  await $.command.run(COMMAND)
  expect(pane.ups.has('quarterdeck')).toBe(true)
  await $.command.run(COMMAND)
  expect(journal.closed).toBe(1)
  expect(pane.ups.has('quarterdeck')).toBe(false)
})
