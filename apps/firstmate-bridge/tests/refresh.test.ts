import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../server/app.js'
import { createFeed } from '../server/feed.js'
import { DEFAULTS, REFRESH_MS, CHOICES } from '../server/settings/choices.js'
import { memoryHub } from '../server/settings/hub.js'
import { MAIN } from './helpers.js'

const login = { Host: 'localhost:4000', 'Tailscale-User-Login': 'captain-login', 'content-type': 'application/json' }
const config = { hostLabel: 'box', port: 0, allowlist: ['captain-login'], homes: [MAIN] }

describe('refresh drives the poll', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('maps each refresh choice to its interval, with 2 s as the default', () => {
    expect(REFRESH_MS).toEqual({ '1s': 1000, '2s': 2000, '5s': 5000, '10s': 10000 })
    expect(Object.keys(REFRESH_MS)).toEqual([...CHOICES.refresh])
    expect(memoryHub().refreshMs()).toBe(2000)
    expect(DEFAULTS.refresh).toBe('2s')
  })

  it('uses a changed interval from the next poll', async () => {
    const hub = memoryHub()
    let reads = 0
    const feed = createFeed({ envId: 'e', read: async () => ({ files: null, errors: [`r${reads++}`] }), intervalMs: hub.refreshMs })
    const stop = await feed.subscribe(() => undefined) // the first read happens here
    expect(reads).toBe(1)
    await vi.advanceTimersByTimeAsync(2000) // default: the next poll comes after 2 s
    expect(reads).toBe(2)
    await hub.update({ refresh: '10s' })
    await vi.advanceTimersByTimeAsync(2000) // this poll was already due at the old interval
    expect(reads).toBe(3)
    await vi.advanceTimersByTimeAsync(9999) // after it, the interval is 10 s
    expect(reads).toBe(3)
    await vi.advanceTimersByTimeAsync(1)
    expect(reads).toBe(4)
    stop()
  })

  it('wires the hub into the server feed', async () => {
    const delays: number[] = []
    const real = globalThis.setTimeout
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number, ...a: unknown[]) => {
      if (typeof ms === 'number' && ms >= 1000) delays.push(ms) // the poll timer, not the stream's own short ones
      return real(fn, ms, ...a)
    }) as typeof setTimeout)
    const hub = memoryHub()
    await hub.update({ refresh: '5s' })
    const res = await createApp(config, undefined, hub).request('/api/crew/stream', { headers: login })
    const reader = res.body!.getReader()
    await reader.read() // the first event: the feed is subscribed and its poll timer is set
    expect(delays).toContain(5000)
    await reader.cancel()
  })
})
