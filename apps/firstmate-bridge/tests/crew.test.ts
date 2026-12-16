import { describe, expect, it } from 'vitest'
import { buildCrew } from '../server/crew/model.js'
import { expected, fixtureCrew, oneDeck, stations, worker1 } from './helpers.js'

const NOW = expected.now
const busy = (state: string, ts: number, event = 'tool') => `v1 gen=g1 seq=1 state=${state} source=hook event=${event} ts=${ts}\n`

describe('crew model on the fixtures', () => {
  it.each(Object.entries(expected.marks))('%s shows its expected mark', async (id, want) => {
    const s = stations(await fixtureCrew())[id]!
    expect(s.state === 'finished' ? 'done' : s.state).toBe(want.mark)
  })

  it('shows the firstmate, each second mate as a deck, and each worker under its deck', async () => {
    const c = await fixtureCrew()
    expect(c.firstmate.id).toBe('firstmate')
    expect(c.decks.map((d) => d.mate.id)).toEqual(['alpha-mate', 'beta-mate', 'gamma-mate', 'delta-mate'])
    expect(c.decks.map((d) => d.workers.map((w) => w.id))).toEqual([
      ['alpha-worker-1', 'alpha-worker-2', 'alpha-worker-3', 'alpha-worker-4'],
      ['beta-worker-1', 'beta-worker-2'],
      ['gamma-worker-1', 'gamma-worker-2'],
      ['delta-worker-1', 'delta-worker-2'],
    ])
  })

  it('marks an agent gone after an unexpected stop as stopped', async () => {
    expect(stations(await fixtureCrew())['alpha-worker-4']!.state).toBe('stopped')
  })

  it('marks an agent gone after a last line of done as finished', async () => {
    expect(stations(await fixtureCrew())['alpha-worker-2']!.state).toBe('finished')
  })

  it('marks an agent gone after a last line of ready as finished', () => {
    const c = buildCrew(oneDeck({ status: 'ready [at=1000]: waiting for work' }, ['w:m']), NOW)
    expect(worker1(c).state).toBe('finished')
  })

  it('marks an agent with an open decision as waiting, with the reason decision', async () => {
    const s = stations(await fixtureCrew())['alpha-worker-3']!
    expect([s.state, s.reason]).toEqual(['waiting', 'decision'])
  })

  it('marks an agent with a current permission marker as waiting, with the reason permission', async () => {
    const s = stations(await fixtureCrew())['beta-worker-1']!
    expect([s.state, s.reason]).toEqual(['waiting', 'permission'])
    expect(s.last.startsWith('permission')).toBe(true)
  })

  it('ignores a permission marker older than the last activity', async () => {
    const s = stations(await fixtureCrew())['beta-worker-2']!
    expect([s.state, s.reason]).toEqual(['working', null])
  })

  it('ignores a permission marker after a final status line', () => {
    const c = buildCrew(oneDeck({ status: 'done [at=100]: all set', attention: 'at=200\nmessage=Claude needs your permission to use Bash' }, ['w:m', 'w:w1']), NOW)
    expect(worker1(c).state).toBe('idle')
  })

  it('shortens the permission text to the tool name', () => {
    const c = buildCrew(oneDeck({ attention: 'at=200\nmessage=Claude needs your permission to use Bash' }, ['w:m', 'w:w1']), NOW)
    expect(worker1(c).last).toBe('permission: Bash')
  })

  it('keeps the whole last report, so the page can cut it and show it in full on hover', async () => {
    const s = stations(await fixtureCrew())['alpha-worker-1']!
    expect(s.last.length).toBeGreaterThan(100)
    expect(s.last.endsWith('stored baseline run')).toBe(true)
  })

  it('keeps only the first line of a message, so the page can cut it and show it on hover', async () => {
    const c = await fixtureCrew()
    const m = c.messages.find((m) => m.to === 'alpha-worker-1')!
    expect(m.text).toBe('try option A')
  })

  it('lists messages newest first, each with time, sender, receiver and text', async () => {
    const c = await fixtureCrew()
    expect(c.messages.length).toBeGreaterThan(5)
    expect(c.messages.map((m) => m.at)).toEqual([...c.messages.map((m) => m.at)].sort((a, b) => b - a))
    for (const m of c.messages) expect([typeof m.at, typeof m.from, typeof m.to, typeof m.text]).toEqual(['number', 'string', 'string', 'string'])
  })

  it('points a report up to the agent that owns the log and a steer down to the receiver', async () => {
    const c = await fixtureCrew()
    const up = c.messages.find((m) => m.from === 'alpha-worker-3')!
    expect([up.dir, up.to, up.fromRole, up.toRole]).toEqual(['up', 'alpha-mate', 'w', 'sm'])
    const down = c.messages.find((m) => m.to === 'alpha-worker-3')!
    expect([down.dir, down.from, down.fromRole, down.toRole]).toEqual(['down', 'alpha-mate', 'sm', 'w'])
  })

  it('counts a handled message once, under the id it had in the inbox', async () => {
    const c = await fixtureCrew()
    const ids = c.messages.map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.some((id) => id.startsWith('firstmate/alpha-mate/inbox/'))).toBe(true)
  })

  it('gives each deck the time of its newest message, so the page can tell a quiet deck from a live one', async () => {
    const [alpha, , gamma] = (await fixtureCrew()).decks
    const QUIET_MS = 10 * 60 * 1000
    expect(NOW - alpha!.lastAt!).toBeLessThan(QUIET_MS)
    expect(NOW - gamma!.lastAt!).toBeGreaterThan(QUIET_MS)
  })

  it('takes the firstmate state from its busy-state record', async () => {
    expect((await fixtureCrew()).firstmate.state).toBe('working')
  })
})

describe('crew model on edge cases', () => {
  it('uses the busy-state record over the status log for activity', () => {
    const c = buildCrew(oneDeck({ status: 'working [at=100]: x', busy: busy('idle', 100) }), NOW)
    expect(worker1(c).state).toBe('idle')
  })

  it('falls back to the status log when no busy-state record applies', () => {
    expect(worker1(buildCrew(oneDeck({ status: 'working [at=100]: x' }), NOW)).state).toBe('working')
    expect(worker1(buildCrew(oneDeck({ status: 'ready [at=100]: x' }), NOW)).state).toBe('idle')
  })

  it('ignores a busy-state record of another incarnation', () => {
    const c = buildCrew(oneDeck({ status: 'working [at=100]: x', busy: busy('idle', 100).replace('gen=g1', 'gen=other') }), NOW)
    expect(worker1(c).state).toBe('working')
  })

  it('counts a session-end busy-state record as gone', () => {
    const c = buildCrew(oneDeck({ busy: busy('idle', 100, 'session-end'), status: 'working [at=100]: x' }), NOW)
    expect(worker1(c).state).toBe('stopped')
  })

  it('counts nobody as gone when the window list is unknown', () => {
    expect(worker1(buildCrew(oneDeck({ status: 'working [at=100]: x' }, null), NOW)).state).toBe('working')
  })

  it('closes a decision with a resolved line of the same key, and not with another key', () => {
    const open = 'needs-decision [key=a] [at=1]: q\nresolved [key=b] [at=2]: no'
    const shut = 'needs-decision [key=a] [at=1]: q\nresolved [key=a] [at=2]: yes'
    expect(worker1(buildCrew(oneDeck({ status: open }), NOW)).state).toBe('waiting')
    expect(worker1(buildCrew(oneDeck({ status: shut }), NOW)).state).toBe('working')
  })

  it('does not open a decision for a blocked line', () => {
    expect(worker1(buildCrew(oneDeck({ status: 'blocked [at=1]: stuck' }), NOW)).state).toBe('idle')
  })

  it('drops a line written by the main firstmate from the last text and the messages', () => {
    const c = buildCrew(oneDeck({ status: 'working [at=10]: mine\ncaptain-held [at=20]: hold' }), NOW)
    expect(worker1(c).last).toBe('mine')
    expect(c.messages.map((m) => m.text)).not.toContain('hold')
  })

  it('orders workers by dispatch time, then by id', () => {
    const base = oneDeck({})
    const home = base.homes!['d-mate']!
    home.meta = {
      b: 'window=w:b\nkind=worker\nspawn_gen=s5.1.1',
      a: 'window=w:a\nkind=worker\nspawn_gen=s5.1.2',
      c: 'window=w:c\nkind=worker\nspawn_gen=s1.1.3',
      z: 'window=w:z\nkind=worker',
    }
    expect(buildCrew(base, NOW).decks[0]!.workers.map((w) => w.id)).toEqual(['c', 'a', 'b', 'z'])
  })

  it('shows a remote deck with no mirror as its mate and no workers, with a lost link', () => {
    const c = buildCrew({ secondmates: '- far - remote (host: h; root: /r; home: /r/h; scope: s; projects: p; added 2026-01-01)' }, NOW)
    expect(c.decks[0]).toMatchObject({ remote: true, workers: [], link: { state: 'lost', at: null, reason: 'no link record' } })
    expect(c.decks[0]!.mate.id).toBe('far')
  })

  it('carries no text that changes with the clock', async () => {
    const { files } = await (await import('./helpers.js')).readFixtures()
    const a = buildCrew(files!, NOW)
    const b = buildCrew(files!, NOW + 1000)
    expect(b).toEqual(a)
  })

  it('caps the messages at the size of the largest box', () => {
    const status = Array.from({ length: 40 }, (_, i) => `working [at=${1000 + i}]: m${i}`).join('\n')
    expect(buildCrew(oneDeck({ status }), NOW).messages).toHaveLength(15)
  })
})
