import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { CHOICES, DEFAULTS, KEYS, parseUpdate } from '../server/settings/choices.js'
import { openStore } from '../server/settings/store.js'
import { tempData } from './db.js'

let data: ReturnType<typeof tempData>
beforeAll(() => {
  data = tempData()
})
afterAll(() => data.cleanup())

test('the defaults are the Quarterdeck defaults and are listed choices', () => {
  expect(DEFAULTS).toEqual({ preset: 'default', time: 'dynamic', box: '5', blink: '2s', speed: '500', style: 'pulse', refresh: '2s', mode: 'collapse' })
  for (const k of KEYS) expect(CHOICES[k]).toContain(DEFAULTS[k])
  expect(CHOICES.box).toEqual(['3', '4', '5', '6', '8', '10', '12', '15'])
  expect(CHOICES.refresh).toEqual(['1s', '2s', '5s', '10s'])
})

test('with nothing stored the store answers the defaults', async () => {
  const s = openStore(data.dir)
  expect(await s.get()).toEqual(DEFAULTS)
  await s.close()
})

test('stored settings survive a restart and the file sits in the data folder', async () => {
  const a = openStore(data.dir)
  expect(await a.set({ refresh: '5s', box: '12' })).toEqual({ ...DEFAULTS, refresh: '5s', box: '12' })
  await a.close()
  const b = openStore(data.dir) // a new client on the same file stands for a restart
  expect(await b.get()).toEqual({ ...DEFAULTS, refresh: '5s', box: '12' })
  await b.set({ refresh: '1s' })
  expect((await b.get()).box).toBe('12') // a partial update keeps the other keys
  await b.close()
  expect(existsSync(join(data.dir, 'bridge.db'))).toBe(true)
})

test('the store refuses a data folder inside a firstmate home', () => {
  expect(() => openStore(join(data.dir, 'sub'), [data.dir])).toThrow(/outside every firstmate home/)
})

test('parseUpdate accepts listed choices only', () => {
  expect(parseUpdate({ refresh: '10s' })).toEqual({ ok: true, values: { refresh: '10s' } })
  for (const bad of [{ refresh: '3s' }, { box: 5 }, { box: '7' }, { nope: 'x' }, [], null, 'x']) expect(parseUpdate(bad).ok).toBe(false)
})
