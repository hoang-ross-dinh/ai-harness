import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { crewKey, fetchCrew, RETRY_MS, startCrewStream, statusKey, type Source } from '../web/src/live'
import type { CrewPayload } from '../server/feed'
import { fixtureCrew } from './helpers'

class FakeSource implements Source {
  readyState = 1
  closed = false
  handlers: Record<string, (e: { data?: string }) => void> = {}
  addEventListener(t: string, fn: (e: { data?: string }) => void) {
    this.handlers[t] = fn
  }
  close() {
    this.closed = true
    this.readyState = 2
  }
  emit(payload: CrewPayload) {
    this.handlers.crew!({ data: JSON.stringify(payload) })
  }
}

const payloadOf = async (): Promise<CrewPayload> => ({ envId: 'env-1', crew: await fixtureCrew(), errors: [] })

describe('live data layer', () => {
  let qc: QueryClient
  let sources: FakeSource[]
  const open = () => {
    const s = new FakeSource()
    sources.push(s)
    return s
  }
  beforeEach(() => {
    vi.useFakeTimers()
    qc = new QueryClient()
    sources = []
  })
  afterEach(() => vi.useRealTimers())

  it('loads the crew with one request', async () => {
    const p = await payloadOf()
    const fetchFn = vi.fn(async () => new Response(JSON.stringify(p)))
    expect(await fetchCrew(fetchFn as unknown as typeof fetch)).toEqual(p)
    expect(fetchFn).toHaveBeenCalledWith('/api/crew')
  })

  it('rejects a failed request', async () => {
    const fetchFn = async () => new Response('no', { status: 403 })
    await expect(fetchCrew(fetchFn as unknown as typeof fetch)).rejects.toThrow('403')
  })

  it('writes each stream event into the cache', async () => {
    const p = await payloadOf()
    startCrewStream(qc, open)
    expect(qc.getQueryData(statusKey)).toBe('connecting')
    sources[0]!.emit(p)
    expect(qc.getQueryData(crewKey)).toEqual(p)
    expect(qc.getQueryData(statusKey)).toBe('live')
    const changed = { ...p, errors: ['x.status'] }
    sources[0]!.emit(changed)
    expect(qc.getQueryData(crewKey)).toEqual(changed)
  })

  it('ignores a garbled event and keeps the cache', async () => {
    const p = await payloadOf()
    startCrewStream(qc, open)
    sources[0]!.emit(p)
    sources[0]!.handlers.crew!({ data: '{nope' })
    expect(qc.getQueryData(crewKey)).toEqual(p)
  })

  it('keeps the browser reconnect while the source retries, and replaces the state with the next first event', async () => {
    const p = await payloadOf()
    startCrewStream(qc, open)
    sources[0]!.emit(p)
    sources[0]!.readyState = 0 // the browser is retrying by itself
    sources[0]!.handlers.error!({})
    expect(qc.getQueryData(statusKey)).toBe('reconnecting')
    expect(sources).toHaveLength(1)
    const fresh: CrewPayload = { ...p, crew: { ...p.crew!, decks: p.crew!.decks.slice(0, 1) } }
    sources[0]!.emit(fresh) // the first event of the new connection
    expect(qc.getQueryData<CrewPayload>(crewKey)!.crew!.decks).toHaveLength(1)
    expect(qc.getQueryData(statusKey)).toBe('live')
  })

  it('opens a new source after the browser gave up', async () => {
    const p = await payloadOf()
    startCrewStream(qc, open)
    sources[0]!.emit(p)
    sources[0]!.readyState = 2
    sources[0]!.handlers.error!({})
    expect(sources).toHaveLength(1)
    vi.advanceTimersByTime(RETRY_MS)
    expect(sources).toHaveLength(2)
    expect(qc.getQueryData(statusKey)).toBe('reconnecting')
    sources[1]!.emit({ ...p, errors: ['b.meta'] })
    expect(qc.getQueryData<CrewPayload>(crewKey)!.errors).toEqual(['b.meta'])
  })

  it('stops for good', async () => {
    const stop = startCrewStream(qc, open)
    sources[0]!.readyState = 2
    sources[0]!.handlers.error!({})
    stop()
    vi.advanceTimersByTime(RETRY_MS * 2)
    expect(sources).toHaveLength(1)
    expect(sources[0]!.closed).toBe(true)
  })
})
