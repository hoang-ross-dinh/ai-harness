// The task reader and the tasks routes, on the synthetic fixtures and on small in-memory homes.
import { describe, expect, it } from 'vitest'
import { createApp } from '../server/app.js'
import { parseConfig } from '../server/config.js'
import type { Fs } from '../server/crew/reader.js'
import { createTaskReader } from '../server/tasks/reader.js'
import { fixtureFs, MAIN } from './helpers.js'

const login = { Host: 'localhost:4000', 'Tailscale-User-Login': 'captain-login' }
const config = parseConfig({ hostLabel: 'box', port: 0, allowlist: ['captain-login'], homes: [MAIN], jiraBase: 'https://jira.example.test/browse/' })
const readFixtureTasks = () => createTaskReader(fixtureFs(), config.jiraBase)(MAIN)

// A file system over a map of paths. A path in `fail` rejects with a code other than ENOENT, as an unreadable file does.
function memFs(files: Record<string, string>, fail: string[] = []): Fs & { reads: string[] } {
  const reads: string[] = []
  const err = (code: string) => Object.assign(new Error(code), { code })
  return {
    reads,
    read: async (p) => {
      reads.push(p)
      if (fail.includes(p)) throw err('EACCES')
      if (!(p in files)) throw err('ENOENT')
      return files[p]!
    },
    list: async (d) => {
      const names = Object.keys(files).filter((p) => p.startsWith(d + '/') && !p.slice(d.length + 1).includes('/'))
      if (!names.length) throw err('ENOENT')
      return names.map((p) => p.slice(d.length + 1))
    },
  }
}

describe('task reader on the fixtures', () => {
  it('lists the main backlog with bare keys and each local deck backlog with `<mate>:<id>` keys, and skips the remote deck', async () => {
    const { tasks, errors } = await readFixtureTasks()
    expect(errors).toEqual([])
    expect(tasks.map((t) => t.key)).toEqual(['t-dune-04', 't-amber-01', 't-gale-07', 't-hazel-08', 't-cedar-03', 'alpha-mate:alpha-worker-1', 'alpha-mate:alpha-worker-2'])
    expect(tasks.some((t) => t.mate === 'delta-mate')).toBe(false)
  })

  it('joins the board item, the worker record and its status lines', async () => {
    const byKey = Object.fromEntries((await readFixtureTasks()).tasks.map((t) => [t.key, t]))
    expect(byKey['t-dune-04']).toMatchObject({ state: 'held', priority: 1, holdReason: "Waits on the captain's choice", holdUntil: '2026-10-12' })
    expect(byKey['t-dune-04']!.options.map((o) => o.term)).toEqual(['keep-90', 'keep-all'])
    const w = byKey['alpha-mate:alpha-worker-1']!
    expect(w).toMatchObject({ mate: 'alpha-mate', worker: 'alpha-worker-1', problem: 'The sample uploader retries without a budget.', updated: '2026-09-21' })
    expect(w.history[0]!.state).toBe('working')
    expect(w.refs.mrs).toEqual([{ text: '#12', url: 'https://forge.example.test/example-org/sample/pulls/12' }])
    // The worker is told by its meta record, not by its window, so a Done row whose meta record stays still names it.
    expect(byKey['alpha-mate:alpha-worker-2']!.worker).toBe('alpha-worker-2')
  })

  it('sends no backlog body', async () => {
    expect(JSON.stringify((await readFixtureTasks()).tasks)).not.toContain('indented body line')
  })
})

describe('task reader edge cases', () => {
  const backlog = '## Queued\n- [ ] t-one - One task (kind: ship)\n'

  it('reads a home with no second-mate list as one second-mate home named after its folder', async () => {
    const { tasks, errors } = await createTaskReader(memFs({ '/homes/deck-x/data/backlog.md': backlog, '/homes/deck-x/state/t-one.meta': 'kind=ship' }))('/homes/deck-x')
    expect(errors).toEqual([])
    expect(tasks.map((t) => [t.key, t.mate, t.worker])).toEqual([['deck-x:t-one', 'deck-x', 't-one']])
  })

  it('reports an unreadable backlog and still lists the other homes', async () => {
    const fs = memFs(
      {
        '/m/data/secondmates.md': '- a-mate - deck (home: /a; scope: s; projects: p; added 2026-01-01)\n',
        '/m/data/backlog.md': backlog,
        '/a/data/backlog.md': backlog,
      },
      ['/a/data/backlog.md'],
    )
    const { tasks, errors } = await createTaskReader(fs)('/m')
    expect(errors).toEqual(['a-mate.backlog.md'])
    expect(tasks.map((t) => t.key)).toEqual(['t-one'])
  })

  it('reads the main home alone when its second-mate list exists but cannot be read', async () => {
    const fs = memFs({ '/m/data/secondmates.md': 'x', '/m/data/backlog.md': backlog }, ['/m/data/secondmates.md'])
    const { tasks, errors } = await createTaskReader(fs)('/m')
    expect(errors).toEqual(['secondmates.md'])
    expect(tasks.map((t) => [t.key, t.mate])).toEqual([['t-one', undefined]])
  })

  it('reads nothing for a home path that is not absolute or holds `..`', async () => {
    const fs = memFs({})
    expect(await createTaskReader(fs)('relative/home')).toEqual({ tasks: [], homes: [], errors: ['home'] })
    expect(await createTaskReader(fs)('/a/../b')).toEqual({ tasks: [], homes: [], errors: ['home'] })
    expect(fs.reads).toEqual([])
  })

  it('builds the Jira url from the configured base', async () => {
    // The fixture guard refuses ticket-like keys in fixtures, so this home is in memory.
    const recap = JSON.stringify({ schema: 'fm-recap.v1', tasks: { 't-one': { links: [{ kind: 'ticket', code: 'DEMO-30', url: 'https://tickets.example.test/x' }] } } })
    const fs = memFs({ '/m/data/secondmates.md': '', '/m/data/backlog.md': backlog, '/m/data/recap.json': recap })
    expect((await createTaskReader(fs, 'https://jira.example.test/browse/')('/m')).tasks[0]!.jira).toEqual({ key: 'DEMO-30', url: 'https://jira.example.test/browse/DEMO-30' })
    expect((await createTaskReader(fs)('/m')).tasks[0]!.jira).toEqual({ key: 'DEMO-30' })
  })

  it('reads only the declared paths', async () => {
    const fs = memFs({ '/m/data/secondmates.md': '', '/m/data/backlog.md': backlog })
    await createTaskReader(fs)('/m')
    expect(fs.reads.sort()).toEqual(['/m/.tasks.toml', '/m/data/backlog.md', '/m/data/recap.json', '/m/data/secondmates.md', '/m/state/t-one.status'])
  })
})

describe('tasks routes', () => {
  const app = (read = readFixtureTasks) => createApp(config, undefined, undefined, read)

  it('answers the list with the envelope of the other routes', async () => {
    const res = await app().request('/api/tasks', { headers: login })
    expect(res.status).toBe(200)
    const body = (await res.json()) as { envId: string; tasks: unknown[]; errors: string[] }
    expect(body.envId).toMatch(/^[0-9a-f]{12}$/)
    expect(body.tasks).toHaveLength(7)
    expect(body.errors).toEqual([])
  })

  it('answers one task by its key, with the colon of a deck key encoded', async () => {
    const res = await app().request('/api/tasks/alpha-mate%3Aalpha-worker-1', { headers: login })
    expect(res.status).toBe(200)
    expect(((await res.json()) as { task: { id: string } }).task.id).toBe('alpha-worker-1')
  })

  it('answers 404 for an unknown key and reads no path made from it', async () => {
    const fs = memFs({ [MAIN + '/data/backlog.md']: '## Queued\n- [ ] t-one - One\n' })
    const res = await app(() => createTaskReader(fs)(MAIN)).request('/api/tasks/..%2F..%2Fsecret', { headers: login })
    expect(res.status).toBe(404)
    expect(fs.reads.some((p) => p.includes('secret'))).toBe(false)
  })

  it('answers a read that throws as a read of nothing with `read` in errors', async () => {
    const res = await app(async () => Promise.reject(new Error('boom'))).request('/api/tasks', { headers: login })
    expect(await res.json()).toMatchObject({ tasks: [], errors: ['read'] })
  })

  it('sits behind the login gate', async () => {
    expect((await app().request('/api/tasks')).status).toBe(403)
    expect((await app().request('/api/tasks/t-dune-04')).status).toBe(403)
  })
})

describe('jiraBase config', () => {
  const base = { hostLabel: 'box', port: 0, allowlist: ['l'], homes: ['/h'] }
  it('takes an https prefix and is optional', () => {
    expect(parseConfig({ ...base, jiraBase: 'https://jira.example.test/browse/' }).jiraBase).toBe('https://jira.example.test/browse/')
    expect(parseConfig(base).jiraBase).toBeUndefined()
  })
  it('refuses another scheme, a placeholder or an empty value, and names the key', () => {
    for (const bad of ['http://jira.example.test/browse/', 'javascript:alert(1)', '<jira-base>', '', 42]) expect(() => parseConfig({ ...base, jiraBase: bad })).toThrow(/jiraBase/)
  })
})
