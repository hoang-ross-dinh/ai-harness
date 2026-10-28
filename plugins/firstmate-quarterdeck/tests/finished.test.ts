// The finished mark: an agent that is gone after a last status line of done (or ready) shows a dim ✓, any other gone agent keeps ✖.
// Synthetic names and records only.
import { expect, test } from 'claude-code/testing'
import { buildCrew } from '../hooks/model/crew.js'
import { isQuiet, plan } from '../hooks/view/plan.js'
import { STATE, stateColour, stationParts } from '../hooks/view/text.js'
import { PRESETS } from '../hooks/view/theme.js'
import { width } from '../hooks/view/width.js'
import { NOW } from './helpers/host.ts'

const at = (iso: string) => `[at=${Math.floor(Date.parse(iso) / 1000)}]`
const T1 = at('2026-01-02T06:00:00Z')
const T2 = at('2026-01-02T08:00:00Z')
const busyLine = (state: string, event = 'stop') => `v1 gen=g1 seq=3 state=${state} source=claude-hook event=${event} ts=1767344400\n`
const UP = ['sess:fm-alpha-mate', 'sess:fm-alpha-sample']
const GONE = ['sess:fm-alpha-mate'] // the worker window is not listed

function crewOf(worker: { status?: string; busy?: string; mate?: string }, windows: string[] = GONE) {
  return buildCrew(
    {
      secondmates: '- alpha-mate - Owns alpha. (home: /homes/alpha; scope: alpha; projects: none; added 2026-01-01)\n',
      windows,
      homes: {
        firstmate: { meta: { 'alpha-mate': 'window=sess:fm-alpha-mate\nkind=secondmate\n' }, status: { 'alpha-mate': worker.mate ?? '' }, busy: {}, inbox: {} },
        'alpha-mate': { meta: { 'alpha-sample': 'window=sess:fm-alpha-sample\nkind=ship\n' }, status: { 'alpha-sample': worker.status ?? '' }, busy: { 'alpha-sample': worker.busy ?? '' }, inbox: {} },
      },
    },
    NOW,
  )
}
const worker = (c: ReturnType<typeof crewOf>) => c.decks[0]!.workers[0]!.state
const lastIs = (state: string) => `working ${T1}: on it\n${state} ${T2}: ready in branch x\n`

test('done and window gone is finished, and so is ready', () => {
  expect(worker(crewOf({ status: lastIs('done') }))).toBe('finished')
  expect(worker(crewOf({ status: lastIs('ready') }))).toBe('finished')
})

test('done and session-end is finished, whether or not the window is listed', () => {
  expect(worker(crewOf({ status: lastIs('done'), busy: busyLine('idle', 'session-end') }, UP))).toBe('finished')
})

test('gone with no done line keeps stopped: working, no log, failed, cancelled', () => {
  expect(worker(crewOf({ status: `working ${T2}: on it\n` }))).toBe('stopped')
  expect(worker(crewOf({}))).toBe('stopped')
  expect(worker(crewOf({ status: lastIs('failed') }))).toBe('stopped')
  expect(worker(crewOf({ status: lastIs('cancelled') }))).toBe('stopped')
})

test('only the last line counts: done, then working again, is stopped when gone', () => {
  expect(worker(crewOf({ status: `done ${T1}: first\nworking ${T2}: again\n` }))).toBe('stopped')
})

test('done with the window listed is not finished', () => {
  expect(worker(crewOf({ status: lastIs('done') }, UP))).toBe('idle')
  expect(worker(crewOf({ status: lastIs('done'), busy: busyLine('busy') }, UP))).toBe('working')
})

test('a second mate that is done and gone is finished too', () => {
  const c = buildCrew(
    {
      secondmates: '- alpha-mate - Owns alpha. (home: /homes/alpha; scope: alpha; projects: none; added 2026-01-01)\n',
      windows: [],
      homes: { firstmate: { meta: { 'alpha-mate': 'window=sess:fm-alpha-mate\nkind=secondmate\n' }, status: { 'alpha-mate': lastIs('done') }, busy: {}, inbox: {} }, 'alpha-mate': { meta: {}, status: {}, busy: {}, inbox: {} } },
    },
    NOW,
  )
  expect(c.decks[0]!.mate.state).toBe('finished')
})

test('the finished mark is one column wide, is ✓ and takes the idle colour of every preset', () => {
  expect(STATE.finished.mark).toBe('✓')
  expect(width(STATE.finished.mark)).toBe(1)
  for (const t of Object.values(PRESETS)) {
    expect(stateColour(t, 'finished')).toBe(t.idle.text)
    expect(stateColour(t, 'stopped')).toBe(t.stopped.text)
    const p = stationParts({ name: 'alpha-sample', state: 'finished', age: '1m', last: '' }, false, 50, t)
    expect(p.mark).toBe('✓ ')
    expect(p.color).toBe(t.idle.text)
  }
})

test('a finished worker does not expand a quiet deck, and the cap mode ranks it after idle', () => {
  const c = crewOf({ status: lastIs('done') })
  c.decks[0]!.lastAt = NOW - 3600_000
  expect(isQuiet(c.decks[0]!, NOW)).toBe(true)
  const stopped = crewOf({ status: `working ${T2}: x\n` })
  stopped.decks[0]!.lastAt = NOW - 3600_000
  expect(isQuiet(stopped.decks[0]!, NOW)).toBe(false)
  const w = (id: string, state: 'finished' | 'idle' | 'working') => ({ id, kind: 'ship' as const, name: id, state, age: '', last: '' })
  const crew = { firstmate: w('firstmate', 'working'), messages: [], decks: [{ lastAt: NOW, mate: { ...w('m', 'working'), kind: 'secondmate' as const }, workers: [w('a', 'finished'), w('b', 'finished'), w('c', 'idle'), w('d', 'working')] }] }
  const kept = plan(crew, { now: NOW, cols: 50, mode: 'cap' }).decks[0]!.lines.flatMap((l) => (l.kind === 'worker' ? [l.a.id] : []))
  expect(kept).toEqual(['c', 'd'])
})
