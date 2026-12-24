// The beads read path on synthetic issues: the .tasks.toml reader, the issue mapper, the child environment and the home reader.
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Fs } from '../server/crew/reader.js'
import { childEnv } from '../server/proc.js'
import { DESCRIPTION_MAX, mapIssues, parseIssues, readBeads, runBd, type BdCall, type RunBd } from '../server/tasks/beads.js'
import { offText } from '../server/tasks/capability.js'
import { createTaskReader } from '../server/tasks/reader.js'
import { parseTasksToml } from '../server/tasks/toml.js'

const issue = (id: string, extra: Record<string, unknown> = {}, tasksAxi: Record<string, unknown> | null = {}) => ({
  id,
  title: `Title of ${id}`,
  status: 'open',
  priority: 2,
  created_at: '2026-12-01T08:00:00Z',
  ...(tasksAxi ? { metadata: { tasks_axi: { created: '2026-12-01', ...tasksAxi } } } : {}),
  ...extra,
})

function memFs(files: Record<string, string>): Fs {
  const err = (code: string) => Object.assign(new Error(code), { code })
  return {
    read: async (p) => (p in files ? files[p]! : Promise.reject(err('ENOENT'))),
    list: async (d) => {
      const names = Object.keys(files).filter((p) => p.startsWith(d + '/') && !p.slice(d.length + 1).includes('/'))
      if (!names.length) throw err('ENOENT')
      return names.map((p) => p.slice(d.length + 1))
    },
  }
}

describe('parseTasksToml', () => {
  it('reads the root backend and the beads keys, and strips comments', () => {
    const t = parseTasksToml('backend = "beads"  # the store\n[beads]\nprefix = "demo"\npath = ".beads"\nbinary = \'/opt/bd\'\n')
    expect(t).toEqual({ backend: 'beads', beads: { path: '.beads', binary: '/opt/bd' } })
  })

  it('ignores a backend key inside a section and an unquoted backend value', () => {
    expect(parseTasksToml('[other]\nbackend = "beads"\n').backend).toBeUndefined()
    expect(parseTasksToml('backend = beads\n').backend).toBeUndefined()
    expect(parseTasksToml('').beads).toEqual({})
  })
})

describe('parseIssues', () => {
  it('starts at the first bracket, because bd prints warnings before the JSON', () => {
    expect(parseIssues('warning: something\n[{"id":"a"}]')).toEqual([{ id: 'a' }])
    expect(parseIssues('no list here')).toEqual([])
  })
  it('throws on text after the bracket that is not JSON', () => {
    expect(() => parseIssues('[not json')).toThrow()
  })
})

describe('mapIssues', () => {
  it('maps the status to the section and the fields of tasks-axi to the row', () => {
    const rows = mapIssues([
      issue('t-one', { status: 'in_progress', priority: 1 }, { kind: 'ship', repo: 'demo-parser', priority_set: true, links: [{ url: 'https://forge.example.test/o/r/pulls/9', kind: 'pr' }] }),
      issue('t-two', { status: 'closed', closed_at: '2026-12-05T01:00:00Z' }, { closed: '2026-12-05' }),
      issue('t-three'),
    ])
    expect(rows.map((r) => [r.id, r.section])).toEqual([['t-one', 'in_flight'], ['t-three', 'queued'], ['t-two', 'done']])
    expect(rows[0]).toMatchObject({ kind: 'ship', repo: 'demo-parser', priority: 1, title: 'Title of t-one https://forge.example.test/o/r/pulls/9' })
    expect(rows[2]).toMatchObject({ closed: '2026-12-05' })
  })

  it('keeps a priority only when it was set by a person or the issue has no tasks-axi metadata', () => {
    const [a, b, c] = mapIssues([issue('t-a', {}, {}), issue('t-b', {}, { priority_set: true }), issue('t-c', { priority: 1 }, null)])
    expect([a!.priority, b!.priority, c!.priority]).toEqual([undefined, 2, 1])
  })

  it('maps a hold with its kind and date', () => {
    const [row] = mapIssues([issue('t-h', {}, { hold: { kind: 'captain', until: '2027-01-12', reason: 'Waits for a choice' } })])
    expect(row!.hold).toEqual({ kind: 'captain', until: '2027-01-12', reason: 'Waits for a choice' })
  })

  it('maps the three edge types and drops an unknown one', () => {
    const deps = [
      { depends_on_id: 't-x', type: 'blocks' },
      { depends_on_id: 't-y', type: 'parent-child' },
      { depends_on_id: 't-z', type: 'discovered-from' },
      { depends_on_id: 't-w', type: 'related' },
    ]
    expect(mapIssues([issue('t-d', { dependencies: deps })])[0]!.deps).toEqual([
      { type: 'blocked-by', id: 't-x' },
      { type: 'parent', id: 't-y' },
      { type: 'discovered-from', id: 't-z' },
    ])
  })

  it('drops an archived issue and an issue whose id is unsafe', () => {
    expect(mapIssues([issue('t-old', {}, { archived: true }), issue('../x'), issue('t-ok')]).map((r) => r.id)).toEqual(['t-ok'])
  })

  it('orders Queued oldest first and In flight and Done newest first', () => {
    const rows = mapIssues([
      issue('q-new', {}, { created: '2026-12-03' }),
      issue('q-old', {}, { created: '2026-12-01' }),
      issue('f-old', { status: 'in_progress' }, { created: '2026-12-01' }),
      issue('f-new', { status: 'in_progress' }, { created: '2026-12-04' }),
    ])
    expect(rows.map((r) => r.id)).toEqual(['f-new', 'f-old', 'q-old', 'q-new'])
  })

  it('never copies the comment store of an issue', () => {
    const marked = issue('t-c', { metadata: { tasks_axi: {}, bridge_comments: { secret: 'comment text' } } })
    expect(JSON.stringify(mapIssues([marked]))).not.toContain('comment text')
  })

  it('keeps the description as stored and leaves out notes and design', () => {
    const [row] = mapIssues([issue('t-d', { description: '# Heading\n\nSome **bold** <b>text</b>', notes: 'private note', design: 'private design' })])
    expect(row!.description).toBe('# Heading\n\nSome **bold** <b>text</b>')
    expect(JSON.stringify(row)).not.toMatch(/private/)
    expect('description' in mapIssues([issue('t-e')])[0]!).toBe(false)
  })

  it('cuts a very long description at the fixed size', () => {
    const [row] = mapIssues([issue('t-l', { description: 'x'.repeat(DESCRIPTION_MAX + 50) })])
    expect(row!.description).toHaveLength(DESCRIPTION_MAX)
  })
})

describe('childEnv', () => {
  it('sets the graph and drops the ambient BEADS_DIR', () => {
    const before = process.env.BEADS_DIR
    process.env.BEADS_DIR = '/decoy/graph'
    try {
      expect(childEnv({ BEADS_DIR: '/own/graph' }).BEADS_DIR).toBe('/own/graph')
      expect(childEnv().BEADS_DIR).toBeUndefined()
    } finally {
      if (before === undefined) delete process.env.BEADS_DIR
      else process.env.BEADS_DIR = before
    }
  })
})

describe('runBd with a fake binary', () => {
  // The fake prints the graph it was given and its arguments, so the test sees what the Bridge really passed.
  const dir = mkdtempSync(join(tmpdir(), 'bridge-fake-bd-'))
  const fake = join(dir, 'bd')
  writeFileSync(fake, '#!/bin/sh\necho "warning: a line before the JSON"\nprintf \'[{"id":"t-fake","title":"%s","status":"open"}]\' "$BEADS_DIR $*"\n')
  chmodSync(fake, 0o755)

  it('passes the read-only arguments and the configured graph, not the ambient one', async () => {
    const before = process.env.BEADS_DIR
    process.env.BEADS_DIR = '/decoy/graph'
    try {
      const rows = await readBeads({ binary: fake, graph: '/own/graph', home: dir })
      expect(rows[0]!.title).toBe('/own/graph --readonly list --all --json -n 0')
    } finally {
      if (before === undefined) delete process.env.BEADS_DIR
      else process.env.BEADS_DIR = before
    }
  })

  it('rejects when the binary is missing', async () => {
    await expect(runBd({ binary: join(dir, 'absent'), graph: '/g', home: dir })).rejects.toThrow()
  })
})

describe('task reader on a beads home', () => {
  const toml = 'backend = "beads"\n[beads]\nprefix = "demo"\npath = ".beads"\n'
  const calls: BdCall[] = []
  const bd: RunBd = async (call) => {
    calls.push(call)
    return `warning\n${JSON.stringify([issue('t-bead', { status: 'in_progress' }, { kind: 'ship' }), issue('t-gone', {}, { archived: true })])}`
  }
  const canRun = async (p: string) => p === '/h/bin/fm-bridge-comments.sh'

  it('reads the tasks from bd, resolves a relative graph against the home and turns comments on for a home with the script', async () => {
    const fs = memFs({ '/h/.tasks.toml': toml, '/h/data/backlog.md': '## Queued\n- [ ] t-md - Not read\n', '/h/state/t-bead.meta': 'kind=ship' })
    const { tasks, homes, errors } = await createTaskReader(fs, undefined, { bd, canRun })('/h')
    expect(errors).toEqual([])
    // A home with no second-mate list is one second-mate home named after its folder.
    expect(tasks.map((t) => [t.key, t.state, t.worker, t.home])).toEqual([['h:t-bead', 'in_flight', 't-bead', 'h']])
    expect(calls.at(-1)).toEqual({ binary: 'bd', graph: '/h/.beads', home: '/h' })
    expect(homes).toEqual([{ id: 'h', label: 'h', dir: '/h', comments: 'on' }])
  })

  it('turns comments off with no-script when the home has no executable comment command', async () => {
    const fs = memFs({ '/g/.tasks.toml': toml })
    const { homes } = await createTaskReader(fs, undefined, { bd, canRun })('/g')
    expect(homes[0]).toMatchObject({ comments: 'off', reason: 'no-script' })
    expect(homes[0]!.note).toBe('Comments are off for g. Its copy of firstmate is too old: bin/fm-bridge-comments.sh is missing or not executable. Update that home, then reload this page.')
  })

  it('reads a markdown home from its backlog, with comments off and the reason not-beads', async () => {
    const fs = memFs({ '/m/data/backlog.md': '## Queued\n- [ ] t-md - A markdown task\n' })
    const { tasks, homes } = await createTaskReader(fs, undefined, { bd: async () => Promise.reject(new Error('must not run')), canRun })('/m')
    expect(tasks.map((t) => t.id)).toEqual(['t-md'])
    expect(homes[0]).toMatchObject({ comments: 'off', reason: 'not-beads' })
    expect(homes[0]!.note).toBe('Comments are off for m. It keeps its tasks in a markdown backlog, and comments need beads. Set backend = "beads" in its .tasks.toml, then reload this page.')
  })

  it('names the main home by its role in a comments-off note', () => {
    expect(offText('no-script', '_main')).toMatch(/^Comments are off for the first mate\. /)
    expect(offText('not-beads', 'reef-mate')).toMatch(/^Comments are off for reef-mate\. /)
  })

  it('reports a failed bd read, lists no task for that home and does not fall back to the backlog', async () => {
    const fs = memFs({ '/h/.tasks.toml': toml, '/h/data/backlog.md': '## Queued\n- [ ] t-md - Stale mirror\n' })
    const { tasks, errors } = await createTaskReader(fs, undefined, { bd: async () => Promise.reject(new Error('boom /private/path')), canRun })('/h')
    expect(tasks).toEqual([])
    expect(errors.length).toBe(1)
    expect(errors[0]).toMatch(/beads$/)
    expect(JSON.stringify(errors)).not.toContain('/private/path')
  })

  it('reports a beads home with no graph path', async () => {
    const fs = memFs({ '/h/.tasks.toml': 'backend = "beads"\n' })
    expect((await createTaskReader(fs, undefined, { bd, canRun })('/h')).errors.length).toBe(1)
  })

  it('names a second-mate home by its id and the main home _main', async () => {
    const fs = memFs({
      '/m/data/secondmates.md': '- reef-mate - deck (home: /r; scope: s; projects: p; added 2026-01-01)\n',
      '/m/.tasks.toml': toml,
      '/r/.tasks.toml': toml,
    })
    const { tasks, homes } = await createTaskReader(fs, undefined, { bd, canRun })('/m')
    expect(homes.map((h) => [h.id, h.label])).toEqual([['_main', 'first mate'], ['reef-mate', 'reef']])
    expect(tasks.map((t) => [t.key, t.home])).toEqual([['t-bead', '_main'], ['reef-mate:t-bead', 'reef-mate']])
  })
})

// A real bd in a throwaway graph. Skipped where bd is not installed.
const hasBd = (() => {
  try {
    execFileSync('bd', ['--version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})()
describe.skipIf(!hasBd)('readBeads with a real bd', () => {
  it('reads a throwaway graph', async () => {
    const home = mkdtempSync(join(tmpdir(), 'bridge-real-bd-'))
    const graph = join(home, '.beads')
    mkdirSync(home, { recursive: true })
    const env = childEnv({ BEADS_DIR: graph })
    execFileSync('bd', ['init', '--prefix', 'demo', '--non-interactive'], { cwd: home, env, stdio: 'ignore' })
    execFileSync('bd', ['create', 'A throwaway task', '--priority', '1'], { cwd: home, env, stdio: 'ignore' })
    const rows = await readBeads({ binary: 'bd', graph, home })
    expect(rows.map((r) => r.title)).toEqual(['A throwaway task'])
    expect(rows[0]!.priority).toBe(1)
  }, 60_000)
})
