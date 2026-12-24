import type { Server } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../server/app.js'
import { buildCrew } from '../server/crew/model.js'
import { createReader, nodeFs, type Fs } from '../server/crew/reader.js'
import { createFeed, type CrewPayload } from '../server/feed.js'
import { startServer } from '../server/server.js'
import { MAIN, expected, fixtureFs, windowList } from './helpers.js'

const ENV = 'env-test'
// A feed on the fixtures with a fixed clock. `broken` names the record files that fail to read.
function fixtureFeed(broken: () => string[] = () => []) {
  const fs: Fs = {
    list: (d) => nodeFs.list(d),
    read: async (p) => {
      if (broken().some((b) => p.endsWith(b))) throw Object.assign(new Error('x'), { code: 'EIO' })
      return fixtureFs().read(p)
    },
  }
  const reader = createReader(fs, async () => windowList())
  return createFeed({ envId: ENV, read: () => reader(MAIN), now: () => expected.now, intervalMs: () => 2000 })
}
const collect = async (feed: ReturnType<typeof createFeed>) => {
  const got: CrewPayload[] = []
  const stop = await feed.subscribe((p) => got.push(p))
  return { got, stop }
}

afterEach(() => vi.useRealTimers())

describe('feed', () => {
  it('sends the current crew first, with the environment id', async () => {
    const feed = fixtureFeed()
    const { got, stop } = await collect(feed)
    expect(got).toHaveLength(1)
    expect(got[0]!.envId).toBe(ENV)
    expect(got[0]!.crew!.decks).toHaveLength(4)
    expect(got[0]!.errors).toEqual([])
    stop()
  })

  it('sends nothing for an idle fleet, however many polls pass', async () => {
    const feed = fixtureFeed()
    const { got, stop } = await collect(feed)
    for (let i = 0; i < 5; i++) await feed.poll()
    expect(got).toHaveLength(1)
    stop()
  })

  it('sends one event to every client when a record changes', async () => {
    let changed = false
    let reads = 0
    const reader = createReader(fixtureFs(), async () => windowList())
    // The change is made in the model input, not in the fixture files: the tests write nothing under the fixtures.
    const feed = createFeed({
      envId: ENV,
      read: async () => {
        const r = await reader(MAIN)
        reads++
        if (changed) r.files!.homes!['alpha-mate']!.status!['alpha-worker-1'] += '\nworking [at=1789999990]: next step\n'
        return r
      },
      now: () => expected.now,
    })
    const a = await collect(feed)
    const b = await collect(feed)
    changed = true
    await feed.poll()
    await feed.poll()
    expect(reads).toBeGreaterThan(2)
    for (const c of [a, b]) {
      expect(c.got.map((p) => p.crew!.decks[0]!.workers[0]!.last)).toEqual([expect.stringContaining('checking the retry'), 'next step'])
    }
    a.stop()
    b.stop()
  })

  it('keeps the last known state of an unreadable record and reports it', async () => {
    let broken: string[] = []
    const feed = fixtureFeed(() => broken)
    const { got, stop } = await collect(feed)
    broken = ['alpha-worker-3.status']
    await feed.poll()
    expect(got).toHaveLength(2)
    expect(got[1]!.errors).toEqual(['alpha-worker-3.status'])
    expect(got[1]!.crew).toEqual(got[0]!.crew)
    broken = []
    await feed.poll()
    expect(got).toHaveLength(3)
    expect(got[2]!.errors).toEqual([])
    stop()
  })

  it('keeps the last crew when the home becomes unreadable, and reports it', async () => {
    let up = true
    const reader = createReader(fixtureFs(), async () => windowList())
    const feed = createFeed({ envId: ENV, read: async () => (up ? reader(MAIN) : { files: null, errors: ['secondmates.md'] }), now: () => expected.now })
    const { got, stop } = await collect(feed)
    up = false
    await feed.poll()
    expect(got[1]!.crew).toEqual(got[0]!.crew)
    expect(got[1]!.errors).toEqual(['secondmates.md'])
    stop()
  })

  it('reports a failed read instead of throwing', async () => {
    const feed = createFeed({ envId: ENV, read: async () => Promise.reject(new Error('x')) })
    const { got, stop } = await collect(feed)
    expect(got[0]).toEqual({ envId: ENV, crew: null, errors: ['read'] })
    stop()
  })

  it('reads at the interval while a client listens, and stops when the last one leaves', async () => {
    vi.useFakeTimers()
    let reads = 0
    let interval = 2000
    const feed = createFeed({ envId: ENV, read: async () => (reads++, { files: null, errors: [] }), intervalMs: () => interval })
    const a = await feed.subscribe(() => undefined)
    expect(reads).toBe(1)
    await vi.advanceTimersByTimeAsync(2000)
    expect(reads).toBe(2)
    interval = 5000 // a changed setting applies from the next poll
    await vi.advanceTimersByTimeAsync(2000)
    expect(reads).toBe(3)
    await vi.advanceTimersByTimeAsync(4900)
    expect(reads).toBe(3)
    await vi.advanceTimersByTimeAsync(100)
    expect(reads).toBe(4)
    a()
    await vi.advanceTimersByTimeAsync(60000)
    expect(reads).toBe(4)
  })

  it('reads again for a client that arrives after an idle period', async () => {
    let n = 0
    const reader = createReader(fixtureFs(), async () => windowList())
    const feed = createFeed({ envId: ENV, read: async () => (n++, reader(MAIN)), now: () => expected.now })
    ;(await feed.subscribe(() => undefined))()
    await feed.subscribe(() => undefined)
    expect(n).toBe(2)
  })

  it('shares one read between polls that overlap', async () => {
    let reads = 0
    const feed = createFeed({ envId: ENV, read: async () => (reads++, { files: null, errors: [] }) })
    await Promise.all([feed.poll(), feed.poll(), feed.poll()])
    expect(reads).toBe(1)
  })
})

describe('GET /api/crew/stream over HTTP', () => {
  const login = { Host: 'localhost:4000', 'Tailscale-User-Login': 'captain-login' }
  const config = { hostLabel: 'box', port: 0, allowlist: ['captain-login'], homes: [MAIN] }
  let server: Server | undefined
  // Idle keep-alive sockets would hold close() open for seconds.
  afterEach(() => new Promise<void>((r) => (server ? (server.closeAllConnections(), server.close(() => r())) : r())))

  it('streams the crew as the first event, carries the environment id, and releases the feed when the client leaves', async () => {
    const feed = fixtureFeed()
    server = await startServer(config, feed)
    const port = (server.address() as { port: number }).port
    expect((await fetch(`http://127.0.0.1:${port}/api/crew/stream`)).status).toBe(403)
    const ctl = new AbortController()
    const res = await fetch(`http://127.0.0.1:${port}/api/crew/stream`, { headers: login, signal: ctl.signal })
    expect(res.headers.get('content-type')).toMatch(/text\/event-stream/)
    const reader = res.body!.getReader()
    const chunk = new TextDecoder().decode((await reader.read()).value)
    expect(chunk.startsWith('event: crew\ndata: ')).toBe(true)
    const first = JSON.parse(chunk.split('data: ')[1]!) as CrewPayload
    expect(first.envId).toBe(ENV)
    expect(first.crew).toEqual(buildCrew((await createReader(fixtureFs(), async () => windowList())(MAIN)).files!, expected.now))
    expect(feed.listeners).toBe(1)
    ctl.abort()
    await vi.waitFor(() => expect(feed.listeners).toBe(0))
  })

  it('serves the same payload as one snapshot on GET /api/crew', async () => {
    const app = createApp(config, fixtureFeed())
    const body = (await (await app.request('/api/crew', { headers: login })).json()) as CrewPayload
    expect(body.envId).toBe(ENV)
    expect(body.crew!.firstmate.id).toBe('firstmate')
  })
})
