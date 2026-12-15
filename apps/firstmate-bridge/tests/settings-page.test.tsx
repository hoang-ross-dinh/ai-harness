import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHOICES, DEFAULTS, KEYS } from '../server/settings/choices'
import type { Source } from '../web/src/live'
import { fetchSettings, saveSettings, settingsKey, startSettingsStream } from '../web/src/settings'

class FakeSource implements Source {
  readyState = 1
  handlers: Record<string, (e: { data?: string }) => void> = {}
  addEventListener(t: string, fn: (e: { data?: string }) => void) {
    this.handlers[t] = fn
  }
  close() {
    this.readyState = 2
  }
}

const open = (sources: FakeSource[]) => () => {
  const s = new FakeSource()
  sources.push(s)
  return s
}

describe('settings data layer', () => {
  let qc: QueryClient
  beforeEach(() => {
    vi.useFakeTimers()
    qc = new QueryClient()
  })
  afterEach(() => vi.useRealTimers())
  const answer = (settings: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify({ envId: 'e', settings }), { status })) as unknown as typeof fetch

  it('loads the settings with one request', async () => {
    const f = answer(DEFAULTS)
    expect(await fetchSettings(f)).toEqual(DEFAULTS)
    expect(f).toHaveBeenCalledWith('/api/settings')
  })

  it('shows a change at once in every tab: the stream event replaces the cache', () => {
    const sources: FakeSource[] = []
    startSettingsStream(qc, open(sources))
    const changed = { ...DEFAULTS, mode: 'cap' }
    sources[0]!.handlers.settings!({ data: JSON.stringify({ envId: 'e', settings: changed }) })
    expect(qc.getQueryData(settingsKey)).toEqual(changed)
    sources[0]!.handlers.settings!({ data: 'garbled' }) // dropped, the cache keeps its value
    expect(qc.getQueryData(settingsKey)).toEqual(changed)
  })

  it('opens a new source after a refused connection', () => {
    const sources: FakeSource[] = []
    startSettingsStream(qc, open(sources))
    sources[0]!.readyState = 2
    sources[0]!.handlers.error!({})
    vi.advanceTimersByTime(3000)
    expect(sources).toHaveLength(2)
  })

  it('saves a change with a PUT and puts the answer in the cache', async () => {
    const f = answer({ ...DEFAULTS, refresh: '5s' })
    await saveSettings(qc, { refresh: '5s' }, f)
    expect(f).toHaveBeenCalledWith('/api/settings', expect.objectContaining({ method: 'PUT', body: '{"refresh":"5s"}' }))
    expect(qc.getQueryData(settingsKey)).toEqual({ ...DEFAULTS, refresh: '5s' })
  })

  it('rejects a refused save and leaves the cache alone', async () => {
    await expect(saveSettings(qc, { refresh: '3s' as never }, answer({}, 400))).rejects.toThrow('400')
    expect(qc.getQueryData(settingsKey)).toBeUndefined()
  })
})
