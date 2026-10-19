// The permission marker: ◆ with reason `permission`, unless the marker is older than the last activity of the agent.
// Synthetic records only. busy-state ts 1767344400 is 2026-01-02T09:00:00Z.
import { expect, test } from 'claude-code/testing'
import { buildCrew } from '../hooks/model/crew.js'
import { parseAttention, parseBusyRecord } from '../hooks/model/parse.js'
import { createCache, readFiles } from '../hooks/data/reader.js'
import { fake, MATE_HOME, NOW, ROOT, tree } from './helpers/host.ts'

const epoch = (iso: string) => Math.floor(Date.parse(iso) / 1000)
const busy = (state = 'busy', event = 'user-prompt-submit') => `v1 gen=g1 seq=3 state=${state} source=claude-hook event=${event} ts=1767344400\n`
const marker = (iso: string, message = 'Claude needs your permission to use Bash') => `at=${epoch(iso)}\nsession=s1\nmessage=${message}\n`

// One deck, one worker: `worker` holds its status, busy, attention records.
function crewOf(worker: { status?: string; busy?: string; attention?: string; meta?: string; mate?: { status?: string; busy?: string; attention?: string } }, windows: string[] | null = ['sess:fm-alpha-mate', 'sess:fm-alpha-sample']) {
  const c = buildCrew(
    {
      secondmates: '- alpha-mate - Owns alpha. (home: /homes/alpha; scope: alpha; projects: none; added 2026-01-01)\n',
      windows,
      homes: {
        firstmate: { meta: { 'alpha-mate': 'window=sess:fm-alpha-mate\nkind=secondmate\n' }, status: { 'alpha-mate': worker.mate?.status ?? '' }, busy: { 'alpha-mate': worker.mate?.busy ?? '' }, attention: { 'alpha-mate': worker.mate?.attention ?? '' }, inbox: {} },
        'alpha-mate': {
          meta: { 'alpha-sample': worker.meta ?? 'window=sess:fm-alpha-sample\nkind=ship\n' },
          status: { 'alpha-sample': worker.status ?? '' },
          busy: { 'alpha-sample': worker.busy ?? '' },
          attention: { 'alpha-sample': worker.attention ?? '' },
          inbox: {},
        },
      },
    },
    NOW,
  )
  return { ...c.decks[0]!.workers[0], mate: c.decks[0]!.mate } as { state: string; reason: string | null; age: string; last: string; mate: { state: string; reason: string | null; last: string } }
}

test('parseAttention reads the time and the message, and answers null without a numeric time', () => {
  expect(parseAttention('at=1767344400\nsession=s1\nmessage=Allow it?\n')).toEqual({ at: 1767344400000, message: 'Allow it?' })
  expect(parseAttention('at=1767344400\nmessage=Claude needs your permission to use Bash\n')?.message).toBe('Bash')
  expect(parseAttention('at=1767344400\nmessage=' + 'x'.repeat(5000) + '\n')?.message).toHaveLength(200)
  expect(parseAttention('at=1767344400\n')).toEqual({ at: 1767344400000, message: '' })
  expect(parseAttention('at=1767344400\nmessage=Claude needs your permission\n')?.message).toBe('')
  expect(parseAttention('at=1767344400\nmessage=permission needed\n')?.message).toBe('')
  for (const bad of ['', undefined, 'at=\nmessage=x\n', 'at=12ab\n', 'message=x\n']) expect(parseAttention(bad as never)).toBeNull()
})

test('parseBusyRecord gives the time of a valid record, and null for an invalid one', () => {
  expect(parseBusyRecord(busy('idle', 'stop'))).toEqual({ state: 'idle', event: 'stop', ts: 1767344400000 })
  expect(parseBusyRecord(busy('unknown'))?.ts).toBe(1767344400000)
  expect(parseBusyRecord('garbage')).toBeNull()
})

test('a message with no tool name gives the row `permission`', () => {
  expect(crewOf({ busy: busy(), attention: marker('2026-01-02T09:50:00Z', 'Claude needs your permission') }).last).toBe('permission')
})

test('a busy worker with a fresh marker shows ◆ with the reason permission, the marker age and its message', () => {
  const w = crewOf({ busy: busy(), attention: marker('2026-01-02T09:50:00Z') })
  expect(w).toMatchObject({ state: 'waiting', reason: 'permission', age: '10m', last: 'permission: Bash' })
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
  expect(files!.homes['alpha-mate']!.attention['alpha-sample']).toBe('at=1767344400\nmessage=ask\n')
  expect(files!.homes.firstmate!.attention['alpha-mate']).toBe('at=1767344401\nmessage=mate ask\n')
  fs.delete(`${MATE_HOME}/state/alpha-sample.inbox.attention`)
  files = await readFiles(fake(fs).$ as never, cache, ROOT)
  expect(files!.homes['alpha-mate']!.attention['alpha-sample']).toBe('')
})

test('the reader makes no write call, and runs only the tmux window list', async () => {
  const f = fake(tree())
  const writes: string[] = []
  for (const name of ['write', 'writeFile', 'append', 'remove', 'rm', 'rename', 'mkdir', 'unlink']) (f.$.fs as any)[name] = async () => void writes.push(name)
  await readFiles(f.$ as never, createCache(), ROOT)
  expect(writes).toEqual([])
  expect(f.calls.runs).toEqual([['tmux', 'list-windows', '-a', '-F', '#{session_name}:#{window_name}']])
})

test('a last status line with no time does not hide the older ones, and a finished agent shows no marker', () => {
  const dated = `working [at=${epoch('2026-01-02T09:30:00Z')}]: going\nworking: no time\n`
  expect(crewOf({ status: dated, attention: marker('2026-01-02T09:20:00Z') }).state).toBe('working')
  expect(crewOf({ status: 'done: finished\n', attention: marker('2026-01-01T09:20:00Z') }).state).toBe('idle')
  for (const end of ['done', 'failed', 'cancelled']) expect(crewOf({ status: `${end} [at=${epoch('2026-01-02T08:00:00Z')}]: x\n`, attention: marker('2026-01-02T09:50:00Z') }).state).toBe('idle')
})

test('a time that is no safe integer is no time', () => {
  expect(parseAttention('at=' + '9'.repeat(400) + '\n')).toBeNull()
  expect(parseAttention('at=9999999999999999\n')).toBeNull()
  expect(parseBusyRecord(`v1 gen=g1 seq=3 state=busy source=x event=y ts=${'9'.repeat(400)}\n`)).toBeNull()
  expect(crewOf({ busy: busy(), attention: 'at=' + '9'.repeat(400) + '\n' }).state).toBe('working')
})

test('the busy-state of another incarnation does not count as activity', () => {
  const meta = 'window=sess:fm-alpha-sample\nkind=ship\nbusy_gen=g2\n'
  expect(crewOf({ meta, busy: busy(), attention: marker('2026-01-02T08:00:00Z') }).state).toBe('waiting') // gen g1 is not armed, so its ts is ignored
})

test('a second mate with a fresh marker shows ◆ with the reason permission, and does not copy its worker', () => {
  const w = crewOf({ busy: busy('idle', 'stop'), mate: { busy: busy(), attention: marker('2026-01-02T09:50:00Z') } })
  expect(w.mate).toMatchObject({ state: 'waiting', reason: 'permission', last: 'permission: Bash' })
  expect(w.state).toBe('idle')
  const v = crewOf({ busy: busy(), attention: marker('2026-01-02T09:50:00Z'), mate: { busy: busy() } })
  expect(v.state).toBe('waiting')
  expect(v.mate.state).toBe('working')
})

test('a failing read of a deleted marker drops the last text, while another record keeps it', async () => {
  const fs = tree()
  const path = `${MATE_HOME}/state/alpha-sample.inbox.attention`
  fs.set(path, 'at=1767344400\nmessage=ask\n')
  const cache = createCache()
  await readFiles(fake(fs).$ as never, cache, ROOT)
  const files = await readFiles(fake(fs, { failRead: new Set([path, `${MATE_HOME}/state/alpha-sample.status`]) }).$ as never, cache, ROOT)
  expect(files!.homes['alpha-mate']!.attention['alpha-sample']).toBe('') // a marker is deleted on purpose: no stale text
  expect(files!.homes['alpha-mate']!.status['alpha-sample']).toBe('working [at=1767344460]: tests\n') // other records keep the last text
})
