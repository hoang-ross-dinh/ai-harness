// The crew model and its screen choices, on synthetic records.
import { describe, expect, it } from 'vitest'
import { buildCrew, MESSAGE_CAP } from '../src/record-crew.js'
import { emptyHome } from '../src/record-parse.js'
import type { CrewInput, HomeRecords } from '../src/record-types.js'

const NOW = 2_000_000_000_000
const sec = (ago: number) => Math.floor((NOW - ago * 1000) / 1000)
const LIST =
  '- alpha-mate - Owns alpha. (home: /homes/alpha; scope: s; projects: p; added 2026-01-01)\n' +
  '- delta-mate - Owns delta. (host: box-1; root: /r; home: /remote/delta; scope: s; projects: p; added 2026-01-01)\n'

function home(records: Record<string, { meta: string; status?: string }>): HomeRecords {
  const h = emptyHome()
  for (const [id, r] of Object.entries(records)) {
    h.meta[id] = r.meta
    h.status[id] = r.status ?? ''
  }
  return h
}

function input(): CrewInput {
  return {
    secondmates: LIST,
    windows: null,
    homes: {
      firstmate: home({
        'alpha-mate': { meta: 'kind=secondmate\n', status: `working [at=${sec(60)}]: alpha report\n` },
        'delta-mate': { meta: 'kind=secondmate\n', status: `working [at=${sec(30)}]: delta report\n` },
      }),
      'alpha-mate': home({
        'a-ship': { meta: 'kind=ship\nspawn_gen=s100.1.1\n', status: `working [at=${sec(90)}]: ship step\n` },
        'a-scout': { meta: 'kind=scout\nspawn_gen=s200.1.1\n' },
        'a-worker': { meta: 'kind=worker\nspawn_gen=s300.1.1\n' },
      }),
      'delta-mate': home({ 'd-ship': { meta: 'kind=ship\n', status: `working [at=${sec(10)}]: remote step\n` } }),
    },
    remote: { 'delta-mate': { windows: null, link: `live ${sec(5)}` } },
  }
}

describe('buildCrew, the Bridge defaults', () => {
  it('builds a remote deck from its mirror, with the route host and the link', () => {
    const delta = buildCrew(input(), NOW).decks[1]!
    expect(delta).toMatchObject({ remote: true, link: { state: 'live' } })
    expect(delta.mate).toMatchObject({ id: 'delta-mate', host: 'box-1', state: 'working', last: 'delta report' })
    expect(delta.workers.map((w) => w.id)).toEqual(['d-ship'])
  })

  it('takes a ship, a scout and a worker as workers, oldest dispatch first, each of kind worker', () => {
    const alpha = buildCrew(input(), NOW).decks[0]!
    expect(alpha.workers.map((w) => [w.id, w.kind])).toEqual([
      ['a-ship', 'worker'],
      ['a-scout', 'worker'],
      ['a-worker', 'worker'],
    ])
  })

  it('carries at most MESSAGE_CAP messages, newest first', () => {
    const files = input()
    files.homes!['alpha-mate']!.status!['a-ship'] = Array.from({ length: 30 }, (_, i) => `working [at=${sec(1000 - i)}]: step ${i}\n`).join('')
    const { messages } = buildCrew(files, NOW)
    expect(messages).toHaveLength(MESSAGE_CAP)
    expect(messages[0]!.at).toBeGreaterThanOrEqual(messages[1]!.at)
  })
})

describe('buildCrew, the screen choices', () => {
  it('remoteDecks false: a remote deck is an idle mate with no workers, no host, no link and no messages', () => {
    const crew = buildCrew(input(), NOW, { remoteDecks: false })
    expect(crew.decks[1]).toEqual({
      mate: { id: 'delta-mate', kind: 'secondmate', name: 'delta-mate', state: 'idle', reason: null, lastAt: null, last: '' },
      workers: [],
      lastAt: null,
      remote: true,
    })
    expect(crew.messages.some((m) => m.from === 'delta-mate' || m.from === 'd-ship')).toBe(false)
  })

  it('workerKinds: a kind outside the list makes no worker', () => {
    const alpha = buildCrew(input(), NOW, { workerKinds: ['ship', 'scout'] }).decks[0]!
    expect(alpha.workers.map((w) => w.id)).toEqual(['a-ship', 'a-scout'])
  })

  it('checkIds false: a route id that checkRoutes refuses is still a deck', () => {
    const files = { ...input(), secondmates: '- __proto__ - P. (home: /homes/p; scope: s; projects: p; added 2026-01-01)\n' }
    expect(buildCrew(files, NOW).decks).toEqual([])
    expect(buildCrew(files, NOW, { checkIds: false }).decks.map((d) => d.mate.id)).toEqual(['__proto__'])
  })

  it('messageCap: a larger cap keeps every message', () => {
    const files = input()
    files.homes!['alpha-mate']!.status!['a-ship'] = Array.from({ length: 30 }, (_, i) => `working [at=${sec(1000 - i)}]: step ${i}\n`).join('')
    expect(buildCrew(files, NOW, { messageCap: Infinity }).messages.length).toBeGreaterThan(30)
  })
})
