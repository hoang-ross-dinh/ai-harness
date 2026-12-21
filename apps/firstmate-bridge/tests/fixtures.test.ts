import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkAttention, checkBacklog, checkBusy, checkFor, checkLink, checkMessage, checkMeta, checkOmitted, checkRecap, checkSecondmates, checkSource, checkStatus, checkWindows } from './fixture-check.js'

const DIR = 'fixtures'
const files = readdirSync(DIR, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name))
const rel = (f: string) => relative(DIR, f)
const expected = JSON.parse(readFileSync(join(DIR, 'expected.json'), 'utf8')) as {
  marks: Record<string, { home: string; role: string; mark: string }>
  ignoredPermissionMarker: string[]
  cutReport: string
  cutMessage: string
  quietDeck: string
}
const stateOf = (home: string, id: string, suffix: string) => join(DIR, 'homes', home, 'state', id + suffix)

describe('record formats', () => {
  it('has records to check', () => {
    expect(files.length).toBeGreaterThan(20)
  })
  // The suite must fail when a record does not parse, so each fixture is checked on its own.
  for (const f of files) {
    const check = checkFor(f)
    if (check) it(`parses ${rel(f)}`, () => expect(check(readFileSync(f, 'utf8'))).toBeNull())
  }
  it('every record file is of a known kind', () => {
    const unknown = files.filter((f) => !checkFor(f) && !['expected.json', 'windows.txt', 'README.md'].includes(basename(f)))
    expect(unknown).toEqual([])
  })

  it.each([
    ['meta', checkMeta, 'window=x\nkind=worker\n'],
    ['status', checkStatus, 'working no colon here'],
    ['busy-state', checkBusy, 'v2 gen=g1'],
    ['attention', checkAttention, 'at=soon\nmessage=x'],
    ['message', checkMessage, 'schema=fm-task-inbox.v1\nat=2026-01-01T00:00:00Z\nbody only'],
    ['secondmates', checkSecondmates, '- a - b (home: /x)'],
    ['source', checkSource, 'delta-mate example-box'],
    ['link', checkLink, 'live soon'],
    ['windows', checkWindows, 'two words'],
    ['omitted', checkOmitted, '../state/x.status'],
    ['backlog', checkBacklog, '## Queued\nnot a bullet'],
    ['recap', checkRecap, '{"schema":"fm-recap.v0","tasks":{}}'],
  ])('rejects a broken %s record', (_n, check, bad) => {
    expect(check(bad)).not.toBeNull()
  })
})

describe('fixture coverage', () => {
  const entries = Object.entries(expected.marks)
  it('every listed agent has meta, status and a home of its own', () => {
    for (const [id, { home }] of entries) {
      expect(existsSync(stateOf(home, id, '.meta')), id).toBe(true)
      expect(existsSync(stateOf(home, id, '.status')), id).toBe(true)
    }
  })
  it('shows every state mark', () => {
    const marks = new Set(entries.map(([, v]) => v.mark))
    for (const m of ['working', 'idle', 'done', 'stopped', 'waiting']) expect(marks.has(m), m).toBe(true)
  })
  it('has a gone agent for ✓ (done or ready) and one for ✖ (stopped)', () => {
    const windows = readFileSync(join(DIR, 'windows.txt'), 'utf8')
    const gone = (id: string) => !windows.includes(`fixt:fm-${id}\n`)
    for (const [id, v] of entries) if (v.mark === 'done' || v.mark === 'stopped') expect(gone(id), id).toBe(true)
    const last = (id: string) => readFileSync(stateOf(expected.marks[id]!.home, id, '.status'), 'utf8').trim().split('\n').at(-1)!
    for (const [id, v] of entries) {
      if (v.mark === 'done') expect(last(id)).toMatch(/^(done|ready)\b/)
      if (v.mark === 'stopped') expect(last(id)).not.toMatch(/^(done|ready)\b/)
    }
  })
  it('has a current and a stale permission marker', () => {
    const at = (id: string, suffix: string, re: RegExp) => Number(re.exec(readFileSync(stateOf(expected.marks[id]!.home, id, suffix), 'utf8'))![1])
    const stale = expected.ignoredPermissionMarker[0]!
    const activity = (id: string) => at(id, '.busy-state', /ts=(\d+)/)
    const waiting = Object.entries(expected.marks).find(([id, v]) => v.mark === 'waiting' && existsSync(stateOf(v.home, id, '.inbox.attention')))![0]
    expect(at(waiting, '.inbox.attention', /at=(\d+)/)).toBeGreaterThan(activity(waiting))
    expect(at(stale, '.inbox.attention', /at=(\d+)/)).toBeLessThan(activity(stale))
  })
  it('has a needs-decision status for the captain-wait mark', () => {
    const hit = Object.entries(expected.marks).some(([id, v]) => v.mark === 'waiting' && /^needs-decision\b/.test(readFileSync(stateOf(v.home, id, '.status'), 'utf8')))
    expect(hit).toBe(true)
  })
  it('has a cut report and a cut message, a quiet deck, and a handled message', () => {
    const report = readFileSync(stateOf('alpha', expected.cutReport, '.status'), 'utf8')
    expect(report.length).toBeGreaterThan(100)
    expect(readFileSync(join(DIR, 'homes/alpha/state', expected.cutMessage + '.inbox/001.msg'), 'utf8').length).toBeGreaterThan(100)
    expect(existsSync(stateOf('main', expected.quietDeck, '.status'))).toBe(true)
    expect(files.some((f) => /\/handled\/[^/]+\.msg$/.test(f))).toBe(true)
  })
})

describe('synthetic only', () => {
  // Generic shapes, not a list of real names: a path outside the fixture root, an email, or a dotted host name.
  const bad: [string, RegExp][] = [
    ['absolute path outside the fixture root', /(^|[\s=(])\/(?!fixture-root\b|srv\/fm\b)[a-z]/m],
    ['email address', /\S+@\S+/],
    ['host name', /\b[a-z0-9-]+\.(com|net|org|io|ai|dev|local|internal)\b/i],
    ['ticket key', /\b[A-Z]{2,}-\d+\b/],
  ]
  for (const f of files) {
    if (f.endsWith('windows.txt') || f.endsWith('README.md')) continue
    it(`${rel(f)} holds no real-looking value`, () => {
      const text = readFileSync(f, 'utf8')
      for (const [name, re] of bad) expect(re.test(text), `${name} in ${rel(f)}`).toBe(false)
    })
  }
})
