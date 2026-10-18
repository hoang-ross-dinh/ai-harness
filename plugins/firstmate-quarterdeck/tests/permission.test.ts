// The permission marker: ◆ with reason `permission`, unless the marker is older than the last activity of the agent.
// Synthetic records only. busy-state ts 1767344400 is 2026-01-02T09:00:00Z.
import { expect, test } from 'claude-code/testing'
import { buildCrew, parseAttention, parseBusyRecord } from '../hooks/feed.js'
import { createCache, readFiles } from '../hooks/reader.js'
import { MATE_HOME, ROOT, fake, tree } from './support.ts'

const NOW = Date.parse('2026-01-02T10:00:00Z')
const epoch = (iso: string) => Math.floor(Date.parse(iso) / 1000)
const busy = (state = 'busy', event = 'user-prompt-submit') => `v1 gen=g1 seq=3 state=${state} source=claude-hook event=${event} ts=1767344400\n`
const marker = (iso: string, message = 'Claude needs your permission to use Bash') => `at=${epoch(iso)}\nsession=s1\nmessage=${message}\n`

// One deck, one worker: `worker` holds its status, busy, attention records.
function crewOf(worker: { status?: string; busy?: string; attention?: string }, windows: string[] | null = ['sess:fm-alpha-mate', 'sess:fm-alpha-sample']) {
  const c = buildCrew(
    {
      secondmates: '- alpha-mate - Owns alpha. (home: /homes/alpha; scope: alpha; projects: none; added 2026-01-01)\n',
      windows,
      homes: {
        firstmate: { meta: { 'alpha-mate': 'window=sess:fm-alpha-mate\nkind=secondmate\n' }, status: {}, busy: {}, attention: {}, inbox: {} },
        'alpha-mate': {
          meta: { 'alpha-sample': 'window=sess:fm-alpha-sample\nkind=ship\n' },
          status: { 'alpha-sample': worker.status ?? '' },
          busy: { 'alpha-sample': worker.busy ?? '' },
          attention: { 'alpha-sample': worker.attention ?? '' },
          inbox: {},
        },
      },
    },
    NOW,
  )
  return c.decks[0].workers[0] as { state: string; reason: string | null; age: string; last: string }
}

test('parseAttention reads the time and the message, and answers null without a numeric time', () => {
  expect(parseAttention('at=1767344400\nsession=s1\nmessage=Allow it?\n')).toEqual({ at: 1767344400000, message: 'Allow it?' })
  expect(parseAttention('at=1767344400\n')).toEqual({ at: 1767344400000, message: 'permission needed' })
  for (const bad of ['', undefined, 'at=\nmessage=x\n', 'at=12ab\n', 'message=x\n']) expect(parseAttention(bad as never)).toBeNull()
})

test('parseBusyRecord gives the time of a valid record, and null for an invalid one', () => {
  expect(parseBusyRecord(busy('idle', 'stop'))).toEqual({ state: 'idle', event: 'stop', ts: 1767344400000 })
  expect(parseBusyRecord(busy('unknown'))?.ts).toBe(1767344400000)
  expect(parseBusyRecord('garbage')).toBeNull()
})

test('a busy worker with a fresh marker shows ◆ with the reason permission, the marker age and its message', () => {
  const w = crewOf({ busy: busy(), attention: marker('2026-01-02T09:50:00Z') })
  expect(w).toMatchObject({ state: 'waiting', reason: 'permission', age: '10m', last: 'permission: Claude needs your permission to use Bash' })
})

test('without a marker the mark follows the busy-state, and the reason is null', () => {
  expect(crewOf({ busy: busy() })).toMatchObject({ state: 'working', reason: null })
  expect(crewOf({ busy: busy('idle', 'stop') })).toMatchObject({ state: 'idle', reason: null })
})

test('a marker older than the busy-state record is ignored', () => {
  expect(crewOf({ busy: busy(), attention: marker('2026-01-02T08:59:59Z') }).state).toBe('working')
  expect(crewOf({ busy: busy(), attention: marker('2026-01-02T09:00:00Z') }).state).toBe('waiting') // same second: not older
})

test('a marker older than the last status line is ignored', () => {
  const status = `working [at=${epoch('2026-01-02T09:30:00Z')}]: going\n`
  expect(crewOf({ status, attention: marker('2026-01-02T09:20:00Z') }).state).toBe('working')
  expect(crewOf({ status, attention: marker('2026-01-02T09:40:00Z') })).toMatchObject({ state: 'waiting', reason: 'permission' })
})

test('an agent with no busy-state and no status line shows a fresh marker', () => {
  expect(crewOf({ attention: marker('2026-01-02T09:59:00Z') })).toMatchObject({ state: 'waiting', reason: 'permission' })
})

test('a broken marker is ignored', () => {
  for (const attention of ['at=\nmessage=x\n', 'garbage', 'message=x\n']) expect(crewOf({ busy: busy(), attention }).state).toBe('working')
})

test('a stopped agent shows ✖ also with a fresh marker', () => {
  expect(crewOf({ busy: busy('busy', 'session-end'), attention: marker('2026-01-02T09:50:00Z') }).state).toBe('stopped')
  expect(crewOf({ busy: busy(), attention: marker('2026-01-02T09:50:00Z') }, ['sess:fm-alpha-mate']).state).toBe('stopped')
})

test('an open needs-decision keeps the reason decision and its own text, with or without a marker', () => {
  const status = `needs-decision [key=pick] [at=${epoch('2026-01-02T08:00:00Z')}]: pick one\n`
  expect(crewOf({ status, busy: busy(), attention: marker('2026-01-02T09:50:00Z') })).toMatchObject({ state: 'waiting', reason: 'decision', last: 'pick one' })
  expect(crewOf({ status })).toMatchObject({ state: 'waiting', reason: 'decision' })
})

test('the reader reads state/<id>.inbox.attention of every home, and forgets a deleted marker', async () => {
  const fs = tree()
  fs.set(`${MATE_HOME}/state/alpha-sample.inbox.attention`, 'at=1767344400\nmessage=ask\n')
  fs.set(`${ROOT}/state/alpha-mate.inbox.attention`, 'at=1767344401\nmessage=mate ask\n')
  const cache = createCache()
  let files = await readFiles(fake(fs).$ as never, cache, ROOT)
  expect(files!.homes['alpha-mate'].attention['alpha-sample']).toBe('at=1767344400\nmessage=ask\n')
  expect(files!.homes.firstmate.attention['alpha-mate']).toBe('at=1767344401\nmessage=mate ask\n')
  fs.delete(`${MATE_HOME}/state/alpha-sample.inbox.attention`)
  files = await readFiles(fake(fs).$ as never, cache, ROOT)
  expect(files!.homes['alpha-mate'].attention['alpha-sample']).toBe('')
})

test('the reader opens no marker for a write: it is read only', async () => {
  const fs = tree()
  const f = fake(fs)
  await readFiles(f.$ as never, createCache(), ROOT)
  expect(Object.keys(f.$.fs)).not.toContain('write')
})
