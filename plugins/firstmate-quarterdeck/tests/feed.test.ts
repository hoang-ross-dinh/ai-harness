// Feed parsers and crew builder, on synthetic records in the real record formats.
import { expect, test } from 'claude-code/testing'
import { ageText, buildCrew, diffMessages, shortName } from '../hooks/model/crew.js'
import { emptyHome } from '../hooks/model/records.js'
import { parseInboxMessage, parseMeta, parseSecondmates, parseStatusLine } from '../hooks/model/parse.js'
import { NOW } from './helpers/host.ts'

const epoch = (iso: string) => Math.floor(Date.parse(iso) / 1000)

const SECONDMATES = `# Secondmates
- alpha-mate - Owns the alpha domain. (home: /homes/alpha; scope: alpha work; projects: proj-a; added 2026-01-01)
- beta-mate - Owns the beta domain. (home: /homes/beta; scope: beta work; projects: proj-b, proj-c; added 2026-01-01)
- remote-mate - Runs elsewhere. (host: box; root: /srv/fm; home: /srv/home; scope: remote work; projects: none; added 2026-01-01)
`

const META = (kind: string, id: string) => `window=sess:fm-${id}
kind=${kind}
branch=fm/${id}
`

const MSG = (at: string, body: string) => `schema=fm-task-inbox.v1\nat=${at}\n--\n${body}\n`

function files(over: Record<string, unknown> = {}): { secondmates: string; windows: string[] | null; homes: Record<string, any> } {
  return {
    secondmates: SECONDMATES,
    windows: ['sess:fm-alpha-mate', 'sess:fm-beta-mate', 'sess:fm-alpha-sample', 'sess:fm-beta-worker'],
    homes: {
      firstmate: {
        meta: { 'alpha-mate': META('secondmate', 'alpha-mate'), 'beta-mate': META('secondmate', 'beta-mate') },
        status: {
          'alpha-mate': `working [at=${epoch('2026-01-02T09:59:00Z')}]: draft is up\n`,
          'beta-mate': `needs-decision [key=pick-a] [at=${epoch('2026-01-02T09:00:00Z')}]: pick option A or B\n`,
        },
        inbox: { 'alpha-mate': { '001.msg': MSG('2026-01-02T09:58:00Z', 'backoff option A\nmore text') } },
      },
      'alpha-mate': {
        meta: { 'alpha-sample': META('ship', 'alpha-sample') },
        status: { 'alpha-sample': `working [at=${epoch('2026-01-02T09:57:00Z')}]: writing tests\n` },
        inbox: {},
      },
      'beta-mate': {
        meta: { 'beta-worker': META('scout', 'beta-worker') },
        status: { 'beta-worker': `done [at=${epoch('2026-01-02T05:00:00Z')}]: report ready\n` },
        inbox: {},
      },
    },
    ...over,
  }
}

test('parseSecondmates reads local and remote routes', () => {
  const r = parseSecondmates(SECONDMATES)
  expect(r.map((x: { id: string }) => x.id)).toEqual(['alpha-mate', 'beta-mate', 'remote-mate'])
  expect(r[0]).toMatchObject({ home: '/homes/alpha', remote: false })
  expect(r[2]).toMatchObject({ home: '/srv/home', remote: true })
  expect(parseSecondmates('garbage\n- bad line')).toEqual([])
})

test('parseMeta reads key=value lines', () => {
  expect(parseMeta('window=sess:fm-x\nkind=ship\n')).toEqual({ window: 'sess:fm-x', kind: 'ship' })
})

test('parseStatusLine reads state, key, time and text', () => {
  expect(parseStatusLine('needs-decision [key=pick-a] [at=1767344400]: pick A or B')).toEqual({
    state: 'needs-decision', key: 'pick-a', at: 1767344400000, text: 'pick A or B',
  })
  expect(parseStatusLine('done: finished')).toEqual({ state: 'done', key: null, at: null, text: 'finished' })
  expect(parseStatusLine('not a status')).toBeNull()
})

test('parseInboxMessage reads the header and the body', () => {
  const m = parseInboxMessage(MSG('2026-01-02T09:58:00Z', 'first line\nsecond line'))
  expect(m).toMatchObject({ schema: 'fm-task-inbox.v1', at: Date.parse('2026-01-02T09:58:00Z'), firstLine: 'first line' })
  expect(m?.body).toBe('first line\nsecond line')
  expect(parseInboxMessage('no separator')).toBeNull()
})

test('shortName cuts a long name at 16 characters with an ellipsis, leaves a short one and strips no prefix', () => {
  expect(shortName('sample-endpoint-deadline-check')).toBe('sample-endpoint…')
  expect(shortName('pre-alpha-sample')).toBe('pre-alpha-sample') // no prefix is stripped
  expect(shortName('alpha-sample')).toBe('alpha-sample')
  expect(shortName('alpha-mate')).toBe('alpha-mate')
  expect(shortName('seventeen-chars!!')).toBe('seventeen-chars…')
  expect(shortName('sixteen-chars-ok')).toBe('sixteen-chars-ok')
})

test('ageText gives now, minutes, hours and days', () => {
  expect(ageText(10_000)).toBe('now')
  expect(ageText(60_000)).toBe('1m')
  expect(ageText(59 * 60_000)).toBe('59m')
  expect(ageText(3 * 3600_000)).toBe('3h')
  expect(ageText(50 * 3600_000)).toBe('2d')
})

test('buildCrew builds decks, workers, states, ages and last reports', () => {
  const crew = buildCrew(files(), NOW)
  expect(crew.decks.map((d: { mate: { id: string } }) => d.mate.id)).toEqual(['alpha-mate', 'beta-mate', 'remote-mate'])
  const [alpha, beta, remote] = crew.decks
  expect(alpha!.mate).toMatchObject({ state: 'working', age: '1m', last: 'draft is up' })
  expect(alpha!.workers).toHaveLength(1)
  expect(alpha!.workers[0]).toMatchObject({ name: 'alpha-sample', state: 'working', age: '3m', last: 'writing tests' })
  expect(beta!.mate.state).toBe('waiting')
  expect(beta!.workers[0]).toMatchObject({ state: 'idle', age: '5h' })
  expect(remote).toMatchObject({ remote: true, workers: [] })
  expect(crew.firstmate.state).toBe('working')
})

test('buildCrew marks an agent stopped when its tmux window is missing', () => {
  const crew = buildCrew(files({ windows: ['sess:fm-alpha-mate'] }), NOW)
  expect(crew.decks[0]!.workers[0]!.state).toBe('stopped')
  expect(crew.decks[1]!.mate.state).toBe('stopped')
})

test('buildCrew skips a missing window list check and a missing home', () => {
  const f = files({ windows: null })
  delete (f.homes as Record<string, unknown>)['beta-mate']
  const crew = buildCrew(f, NOW)
  expect(crew.decks[0]!.workers[0]!.state).toBe('working')
  expect(crew.decks[1]!.workers).toEqual([])
})

test('a resolved decision closes the waiting state', () => {
  const f = files()
  f.homes.firstmate.status['beta-mate'] += `resolved [key=pick-a] [at=${epoch('2026-01-02T09:30:00Z')}]: picked A\n`
  expect(buildCrew(f, NOW).decks[1]!.mate.state).toBe('working')
})

test('a second mate keeps its own state when one of its workers has an open decision', () => {
  const f = files()
  f.homes['alpha-mate'].status['alpha-sample'] += `needs-decision [key=need-x] [at=${epoch('2026-01-02T09:58:30Z')}]: need X\n`
  const crew = buildCrew(f, NOW)
  expect(crew.decks[0]!.workers[0]!.state).toBe('waiting')
  expect(crew.decks[0]!.mate.state).toBe('working') // the question is the worker's: the mate line stays its own
})

test('buildCrew lists every message once, newest first, one hop each', () => {
  const m = buildCrew(files(), NOW).messages
  expect(m.map((x: { at: number }) => x.at)).toEqual([...m.map((x: { at: number }) => x.at)].sort((a, b) => b - a))
  expect(m.find((x: { text: string }) => x.text === 'backoff option A')).toMatchObject({ from: 'firstmate', to: 'alpha-mate', dir: 'down' })
  expect(m.find((x: { text: string }) => x.text === 'writing tests')).toMatchObject({ from: 'alpha-sample', to: 'alpha-mate', dir: 'up' })
  expect(m.find((x: { text: string }) => x.text === 'draft is up')).toMatchObject({ from: 'alpha-mate', to: 'firstmate', dir: 'up' })
})

test('every message carries the role of its sender and its receiver: fm, sm or w', () => {
  const m = buildCrew(files(), NOW).messages
  const roles = (text: string) => { const x = m.find((y: { text: string }) => y.text === text); return [x!.fromRole, x!.toRole] }
  expect(roles('backoff option A')).toEqual(['fm', 'sm']) // instruction down to a second mate
  expect(roles('draft is up')).toEqual(['sm', 'fm']) // report up from a second mate
  expect(roles('writing tests')).toEqual(['w', 'sm']) // report up from a worker
})

test('diffMessages returns no flights on the first poll, then only new messages', () => {
  const first = buildCrew(files(), NOW)
  expect(diffMessages(null, first).flights).toEqual([])
  expect(diffMessages(null, first).log.length).toBe(5)
  const f = files()
  f.homes['alpha-mate'].status['alpha-sample'] += `working [at=${epoch('2026-01-02T09:59:45Z')}]: more tests\n`
  const next = buildCrew(f, NOW)
  const d = diffMessages(first, next, NOW)
  expect(d.flights.map((x: { text: string }) => x.text)).toEqual(['more tests'])
  expect(d.log[0]!.text).toBe('more tests')
  expect(diffMessages(next, next, NOW).flights).toEqual([])
})

test('the log of diffMessages holds at most BOX_MAX (15) messages, the newest first, whatever the crew has', () => {
  const f = files()
  f.homes['alpha-mate'].status['alpha-sample'] = Array.from({ length: 20 }, (_, i) => `working [at=${epoch('2026-01-02T09:00:00Z') + i * 10}]: step ${i}\n`).join('')
  const crew = buildCrew(f, NOW)
  expect(crew.messages.length).toBeGreaterThan(20)
  const { log } = diffMessages(null, crew)
  expect(log).toHaveLength(15)
  expect(log.map((m) => m.text)).toEqual(crew.messages.slice(0, 15).map((m) => m.text)) // the newest 15, in order
})

test('parseStatusLine accepts a corr token and a key at the head of the text', () => {
  expect(parseStatusLine('needs-decision corr=0123456789abcdef [key=k] [at=1767344400]: summary')).toMatchObject({ state: 'needs-decision', key: 'k', text: 'summary' })
  expect(parseStatusLine('needs-decision: [key=k] pick one')).toMatchObject({ key: 'k', text: 'pick one' })
  expect(parseStatusLine('needs-decision [key=a]: [key=b] x')).toMatchObject({ key: 'a' })
  expect(parseStatusLine('needs-decision other=1: x')).toBeNull()
  expect(parseStatusLine('working [at=abc]: x')).toMatchObject({ at: null })
})

const waitingAfter = (...lines: string[]) => {
  const f = files()
  f.homes.firstmate.status['beta-mate'] = lines.join('\n') + '\n'
  return buildCrew(f, NOW).decks[1]!.mate.state
}
const T = `[at=${epoch('2026-01-02T09:00:00Z')}]`

test('decisions follow the real key rules', () => {
  expect(waitingAfter(`needs-decision corr=0123456789abcdef ${T}: pick`)).toBe('waiting')
  expect(waitingAfter(`needs-decision ${T}: [key=k] pick`, `resolved [key=k] ${T}: ok`)).toBe('working')
  expect(waitingAfter(`needs-decision [key=a] ${T}: pick`, `resolved ${T}: ok`)).toBe('waiting')
  expect(waitingAfter(`needs-decision ${T}: pick`, `resolved [key=a] ${T}: ok`)).toBe('waiting')
  expect(waitingAfter(`needs-decision ${T}: pick`, `resolved ${T}: ok`)).toBe('working')
})

test('status mapping: paused and resolved work, failed and done are idle', () => {
  expect(waitingAfter(`paused ${T}: waiting for a job`)).toBe('working')
  expect(waitingAfter(`failed ${T}: broke`)).toBe('idle')
  expect(waitingAfter(`done ${T}: finished`)).toBe('idle')
})

test('parseSecondmates keeps a route whose text has parentheses', () => {
  const r = parseSecondmates('- gamma-mate - Owns gamma (big). (home: /h/g; scope: handles (big) jobs; projects: p; added 2026-01-01)')
  expect(r).toEqual([{ id: 'gamma-mate', summary: 'Owns gamma (big).', home: '/h/g', remote: false }])
})

test('parsers answer empty and missing input without throwing', () => {
  for (const bad of ['', undefined, null]) {
    expect(parseSecondmates(bad as never)).toEqual([])
    expect(parseMeta(bad as never)).toEqual({})
    expect(parseStatusLine(bad as never)).toBeNull()
    expect(parseInboxMessage(bad as never)).toBeNull()
  }
  const crew = buildCrew({} as never, NOW)
  expect(crew.decks).toEqual([])
  expect(crew.firstmate).toMatchObject({ state: 'idle', age: '' })
  expect(buildCrew(undefined, NOW).decks).toEqual([])
})

test('a line or an inbox file with a bad time makes no message and no age', () => {
  const f = files()
  f.homes['alpha-mate'].status['alpha-sample'] = 'working: no time\n'
  f.homes.firstmate.inbox['alpha-mate']['002.msg'] = 'schema=fm-task-inbox.v1\nat=not-a-time\n--\nbody\n'
  const crew = buildCrew(f, NOW)
  expect(crew.decks[0]!.workers[0]).toMatchObject({ age: '', last: 'no time' })
  expect(crew.messages.some((m: { text: string }) => m.text === 'body' || m.text === 'no time')).toBe(false)
})

test('ageText edges: negative, NaN, 60 minutes and 24 hours', () => {
  expect(ageText(-5000)).toBe('now')
  expect(ageText(NaN)).toBe('')
  expect(ageText(60 * 60_000)).toBe('1h')
  expect(ageText(24 * 3600_000)).toBe('1d')
})

test('deck lastAt is the newest message touching the deck', () => {
  const crew = buildCrew(files(), NOW)
  expect(crew.decks[0]!.lastAt).toBe(Date.parse('2026-01-02T09:59:00Z'))
  expect(crew.decks[1]!.lastAt).toBe(Date.parse('2026-01-02T09:00:00Z'))
  expect(crew.decks[2]!.lastAt).toBeNull()
})

test('a handled inbox file keeps one message id', () => {
  const f = files()
  const before = buildCrew(f, NOW)
  f.homes.firstmate.inbox['alpha-mate'] = { 'handled/001.msg': f.homes.firstmate.inbox['alpha-mate']['001.msg'] }
  expect(diffMessages(before, buildCrew(f, NOW), NOW).flights).toEqual([])
})

test('two status lines in the same second both count as new', () => {
  const f = files()
  const first = buildCrew(f, NOW)
  const line = `working [at=${epoch('2026-01-02T09:59:50Z')}]: step`
  f.homes['alpha-mate'].status['alpha-sample'] += line + '\n'
  const second = buildCrew(f, NOW)
  f.homes['alpha-mate'].status['alpha-sample'] += line + '\n'
  const third = buildCrew(f, NOW)
  expect(diffMessages(first, second, NOW).flights).toHaveLength(1)
  expect(diffMessages(second, third, NOW).flights).toHaveLength(1)
})

test('an old line that appears for the first time does not fly but shows in the log', () => {
  const first = buildCrew(files(), NOW)
  const f = files()
  f.homes['alpha-mate'].status['alpha-sample'] += `working [at=${epoch('2026-01-02T09:30:00Z')}]: old news\n`
  const d = diffMessages(first, buildCrew(f, NOW), NOW)
  expect(d.flights).toEqual([])
  expect(d.log.some((m: { text: string }) => m.text === 'old news')).toBe(true)
})

test('a steer present in both the inbox and handled/ counts once', () => {
  const f = files()
  const msg = f.homes.firstmate.inbox['alpha-mate']['001.msg']
  f.homes.firstmate.inbox['alpha-mate'] = { '001.msg': msg, 'handled/001.msg': msg }
  expect(buildCrew(f, NOW).messages.filter((m: { dir: string }) => m.dir === 'down')).toHaveLength(1)
})

test('an empty home has a null-prototype map for every record kind, so an id like __proto__ is a plain key', () => {
  for (const m of Object.values(emptyHome())) expect(Object.getPrototypeOf(m)).toBeNull()
})
