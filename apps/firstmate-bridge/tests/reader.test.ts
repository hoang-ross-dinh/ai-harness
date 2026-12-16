import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildCrew } from '../server/crew/model.js'
import { parseAttention, parseBusyRecord, parseInboxMessage, parseMeta, parseSecondmates, parseStatusLine } from '../server/crew/parse.js'
import { createReader, nodeFs, type Fs } from '../server/crew/reader.js'
import { FIXTURES, MAIN, expected, fixtureFs, readFixtures, stations, windowList } from './helpers.js'

const allFiles = readdirSync(FIXTURES, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name))
const ext = (f: string) => allFiles.filter((p) => p.endsWith(f))
const text = (f: string) => readFileSync(f, 'utf8')

describe('the reader parses every fixture record', () => {
  // The suite must fail when the reader cannot parse a fixture, so each record is parsed with the reader's own parser.
  it.each([
    ['meta', '.meta', (t: string) => parseMeta(t).window && parseMeta(t).kind],
    ['status line', '.status', (t: string) => t.split('\n').filter(Boolean).every((l) => parseStatusLine(l) !== null)],
    ['busy-state', '.busy-state', (t: string) => parseBusyRecord(t) !== null],
    ['permission marker', '.inbox.attention', (t: string) => parseAttention(t) !== null],
    ['inbox message', '.msg', (t: string) => parseInboxMessage(t)?.at != null],
    ['second-mate list', 'secondmates.md', (t: string) => parseSecondmates(t).length === 4],
  ])('%s', (_name, suffix, ok) => {
    const files = ext(suffix)
    expect(files.length).toBeGreaterThan(0)
    for (const f of files) expect(ok(text(f)), f).toBeTruthy()
  })

  it('reads the whole fixture fleet with no read error', async () => {
    const r = await readFixtures()
    expect(r.errors).toEqual([])
    expect(Object.keys(r.files!.homes!).sort()).toEqual(['alpha-mate', 'beta-mate', 'delta-mate', 'firstmate', 'gamma-mate'])
  })
})

describe('read-only boundary', () => {
  const recorder = () => {
    const reads: string[] = []
    const fs: Fs = {
      read: (p) => (reads.push(p), fixtureFs().read(p)),
      list: (d) => (reads.push(d + '/'), nodeFs.list(d)),
    }
    return { fs, reads }
  }

  it('reads only the declared record paths', async () => {
    const { fs, reads } = recorder()
    await readFixtures(fs)
    const rel = reads.map((p) => p.replace(FIXTURES + '/homes/', ''))
    // The same records sit under the mirror of a remote deck, plus the four records that only a mirror has.
    const home = '(?:[a-z]+|main\\/state\\/remote-crew\\/[\\w-]+)'
    const declared = new RegExp(
      `^(main/data/secondmates\\.md|${home}/state/(|[\\w-]+\\.(meta|status|busy-state|inbox\\.attention)|[\\w-]+\\.inbox/(handled/)?(\\d+\\.msg)?)|main/state/remote-crew/[\\w-]+/(\\.source|\\.link|windows|\\.omitted))$`,
    )
    expect(rel.filter((p) => !declared.test(p))).toEqual([])
    expect(rel.length).toBeGreaterThan(30)
  })

  it('writes nothing under a home: the fs it takes has no write method, and the module imports none', () => {
    expect(Object.keys(nodeFs).sort()).toEqual(['list', 'read'])
    const src = text('server/crew/reader.ts') + text('server/crew/model.ts') + text('server/crew/parse.ts')
    expect(src).not.toMatch(/writeFile|appendFile|createWriteStream|rename|unlink|\brm\b|rmdir|mkdir|copyFile|truncate|symlink|chmod/)
  })

  it('leaves the fixture tree unchanged after several reads', async () => {
    const digest = () => createHash('sha256').update(allFiles.map((f) => f + text(f)).join('\n')).digest('hex')
    const before = digest()
    const read = createReader(fixtureFs(), async () => windowList())
    await read(MAIN)
    await read(MAIN)
    expect(digest()).toBe(before)
  })

  it('refuses a home that is not an absolute path without `..`', async () => {
    const read = createReader(fixtureFs(), async () => null)
    for (const bad of ['relative/home', '/a/../b', '']) expect(await read(bad)).toEqual({ files: null, errors: ['home'] })
  })

  it('reports a home with no second-mate list', async () => {
    const read = createReader(fixtureFs(), async () => null)
    expect(await read(FIXTURES + '/homes/alpha')).toEqual({ files: null, errors: ['secondmates.md'] })
  })
})

describe('an unreadable record', () => {
  // A fs that fails with a given error for the paths a test names, and reads the fixtures for the rest.
  const failing = (broken: () => string[], code = 'EIO'): Fs => ({
    list: (d) => nodeFs.list(d),
    read: async (p) => {
      if (broken().some((b) => p.endsWith(b))) throw Object.assign(new Error('boom'), { code })
      return fixtureFs().read(p)
    },
  })

  it('keeps the last known state of the agent and reports the error', async () => {
    let broken: string[] = []
    const read = createReader(failing(() => broken), async () => windowList())
    const good = buildCrew((await read(MAIN)).files!, expected.now)
    broken = ['alpha-worker-3.status']
    const r = await read(MAIN)
    expect(r.errors).toEqual(['alpha-worker-3.status'])
    expect(buildCrew(r.files!, expected.now)).toEqual(good)
    expect(stations(buildCrew(r.files!, expected.now))['alpha-worker-3']!.state).toBe('waiting')
  })

  it('stops reporting once the record reads again', async () => {
    let broken = ['alpha-worker-3.status']
    const read = createReader(failing(() => broken), async () => windowList())
    expect((await read(MAIN)).errors).toEqual(['alpha-worker-3.status'])
    broken = []
    expect((await read(MAIN)).errors).toEqual([])
  })

  it('reports an unreadable record that was never read, and shows the agent without it', async () => {
    const r = await createReader(failing(() => ['alpha-worker-3.status']), async () => windowList())(MAIN)
    expect(r.errors).toEqual(['alpha-worker-3.status'])
    expect(stations(buildCrew(r.files!, expected.now))['alpha-worker-3']!.state).not.toBe('waiting')
  })

  it('drops a permission marker that fails to read, because a stale marker misleads', async () => {
    let broken: string[] = []
    const read = createReader(failing(() => broken), async () => windowList())
    expect(stations(buildCrew((await read(MAIN)).files!, expected.now))['beta-worker-1']!.reason).toBe('permission')
    broken = ['beta-worker-1.inbox.attention']
    const r = await read(MAIN)
    expect(r.errors).toEqual(['beta-worker-1.inbox.attention'])
    expect(stations(buildCrew(r.files!, expected.now))['beta-worker-1']!.reason).toBeNull()
  })

  it('does not count a missing optional record as an error', async () => {
    const r = await createReader(failing(() => ['alpha-worker-4.busy-state'], 'ENOENT'), async () => windowList())(MAIN)
    expect(r.errors).toEqual([])
  })

  it('keeps the last second-mate list when it can no longer be read', async () => {
    let broken: string[] = []
    const read = createReader(failing(() => broken), async () => windowList())
    await read(MAIN)
    broken = ['data/secondmates.md']
    const r = await read(MAIN)
    expect(r.errors).toEqual(['secondmates.md'])
    expect(buildCrew(r.files!, expected.now).decks).toHaveLength(4)
  })
})
