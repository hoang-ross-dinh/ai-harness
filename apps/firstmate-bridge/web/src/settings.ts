// The settings data layer: one load, then the stream writes every event into the TanStack Query cache.
// A saved change also lands in the cache from the PUT answer, so the tab that saved it does not wait for the stream.
import { useQuery, type QueryClient } from '@tanstack/react-query'
import { DEFAULTS, type Settings } from '../../server/settings/choices'
import { RETRY_MS, type OpenSource } from './live'

export const settingsKey = ['settings'] as const
interface SettingsPayload {
  envId: string
  settings: Settings
}
const CLOSED = 2

export async function fetchSettings(fetchFn: typeof fetch = fetch): Promise<Settings> {
  const res = await fetchFn('/api/settings')
  if (!res.ok) throw new Error(`settings request failed: ${res.status}`)
  return ((await res.json()) as SettingsPayload).settings
}

// Saves a partial change. The server answers 400 for a value outside its choices, and then nothing is stored.
export async function saveSettings(qc: QueryClient, patch: Partial<Settings>, fetchFn: typeof fetch = fetch): Promise<Settings> {
  const res = await fetchFn('/api/settings', { method: 'PUT', headers: { 'content-type': 'application/json', 'X-Bridge-Write': '1' }, body: JSON.stringify(patch) })
  if (!res.ok) throw new Error(`settings were not saved: ${res.status}`)
  const settings = ((await res.json()) as SettingsPayload).settings
  qc.setQueryData(settingsKey, settings)
  return settings
}

// Every event carries all settings, so the cache is replaced with no merge. Same retry rule as the crew stream.
export function startSettingsStream(qc: QueryClient, open: OpenSource = (u) => new EventSource(u)): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let source: ReturnType<OpenSource> | undefined
  let stopped = false
  const connect = () => {
    const s = open('/api/settings/stream')
    source = s
    s.addEventListener('settings', (e) => {
      try {
        qc.setQueryData(settingsKey, (JSON.parse(e.data ?? '') as SettingsPayload).settings)
      } catch {
        // A garbled event is dropped. The next event carries every setting again.
      }
    })
    s.addEventListener('error', () => {
      if (stopped || s.readyState !== CLOSED) return
      s.close()
      timer = setTimeout(connect, RETRY_MS)
    })
  }
  connect()
  return () => {
    stopped = true
    clearTimeout(timer)
    source?.close()
  }
}

// The defaults show until the first load answers, so the page never waits on the settings to draw.
export function useSettings(): Settings {
  const q = useQuery({ queryKey: settingsKey, queryFn: () => fetchSettings(), staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false })
  return q.data ?? DEFAULTS
}
