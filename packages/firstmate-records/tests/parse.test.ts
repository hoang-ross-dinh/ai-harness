// The parsers on synthetic record texts.
import { describe, expect, it } from 'vitest'
import {
  checkRoutes,
  emptyHome,
  LINK_STALE_MS,
  parseAttention,
  parseBusyRecord,
  parseBusyState,
  parseInboxMessage,
  parseLink,
  parseMeta,
  parseSecondmates,
  parseStatusLine,
} from '../src/record-parse.js'

const local = (id: string) => `- ${id} - Owns ${id}. (home: /homes/${id}; scope: s; projects: p; added 2026-01-01)\n`
const remote = (id: string) => `- ${id} - Owns ${id}. (host: box-1; root: /r; home: /remote/${id}; scope: s; projects: p; added 2026-01-01)\n`

describe('parsers', () => {
  it('take any value and read a value that is no text as its string', () => {
    for (const bad of [undefined, null, 42, {}]) {
      expect(parseSecondmates(bad)).toEqual([])
      expect(parseMeta(bad)).toEqual({})
      expect(parseStatusLine(bad)).toBeNull()
      expect(parseInboxMessage(bad)).toBeNull()
      expect(parseBusyRecord(bad)).toBeNull()
      expect(parseAttention(bad)).toBeNull()
    }
    expect(parseLink(undefined, 0)).toEqual({ state: 'lost', at: null, reason: 'no link record' })
  })

  it('give a remote route its host, and a local route none', () => {
    const [a, b] = parseSecondmates(local('alpha-mate') + remote('delta-mate') + 'not a route\n')
    expect(a).toMatchObject({ id: 'alpha-mate', home: '/homes/alpha-mate', remote: false })
    expect(a!.host).toBeUndefined()
    expect(b).toMatchObject({ id: 'delta-mate', home: '/remote/delta-mate', remote: true, host: 'box-1' })
  })

  it('refuse an unsafe or repeated route id, and keep the first route of an id', () => {
    const { routes, errors } = checkRoutes(parseSecondmates(local('.hidden') + local('alpha-mate') + local('alpha-mate') + local('__proto__')))
    expect(routes.map((r) => r.id)).toEqual(['alpha-mate'])
    expect(errors).toEqual(['.hidden.route', 'alpha-mate.duplicate', '__proto__.route'])
  })

  it('read the schema, the time, the body and the first line of an inbox message', () => {
    const m = parseInboxMessage('schema=fm-task-inbox.v1\nat=2026-01-02T09:58:00Z\n--\nfirst line\nsecond line\n')
    expect(m).toEqual({ schema: 'fm-task-inbox.v1', at: Date.parse('2026-01-02T09:58:00Z'), body: 'first line\nsecond line', firstLine: 'first line' })
    expect(parseInboxMessage('at=not-a-time\n--\nbody')?.at).toBeNull()
  })

  it('read a status line with its key before or after the colon', () => {
    expect(parseStatusLine('needs-decision [key=pick] [at=100]: which one')).toEqual({ state: 'needs-decision', key: 'pick', at: 100_000, text: 'which one' })
    expect(parseStatusLine('needs-decision: [key=pick] which one')).toEqual({ state: 'needs-decision', key: 'pick', at: null, text: 'which one' })
  })

  it('believe a busy-state record only when it is one valid line of the armed generation', () => {
    const rec = 'v1 gen=g1 seq=3 state=busy source=hook event=prompt ts=100\n'
    expect(parseBusyRecord(rec, 'g1')).toEqual({ state: 'busy', event: 'prompt', ts: 100_000 })
    expect(parseBusyRecord(rec, 'g2')).toBeNull()
    expect(parseBusyRecord(rec + rec)).toBeNull()
    expect(parseBusyState(rec.replace('event=prompt', 'event=session-end'))).toBe('ended')
    expect(parseBusyState(rec.replace('state=busy', 'state=unknown'))).toBeNull()
  })

  it('drop the usual lead of a permission message', () => {
    expect(parseAttention('at=5\nmessage=Claude needs your permission to use Bash\n')).toEqual({ at: 5000, message: 'Bash' })
    expect(parseAttention('at=5\nmessage=permission needed\n')).toEqual({ at: 5000, message: '' })
  })

  it('call a live link lost when it is older than LINK_STALE_MS', () => {
    const now = 1_000_000_000
    expect(parseLink(`live ${now / 1000}`, now)).toEqual({ state: 'live' })
    expect(parseLink(`live ${(now - LINK_STALE_MS - 1000) / 1000}`, now)).toMatchObject({ state: 'lost', reason: 'no update' })
    expect(parseLink(`lost ${now / 1000} cable cut`, now)).toEqual({ state: 'lost', at: now, reason: 'cable cut' })
  })

  it('give an empty home whose maps take `__proto__` as a plain key', () => {
    const h = emptyHome()
    h.meta['__proto__'] = 'kind=ship'
    expect(Object.keys(h.meta)).toEqual(['__proto__'])
  })
})
