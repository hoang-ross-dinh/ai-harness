// The live data layer: one load of the crew, then the stream writes every event into the TanStack Query cache.
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { CrewPayload } from '../../server/feed'

export const crewKey = ['crew'] as const
export const statusKey = ['crew', 'status'] as const
export type StreamStatus = 'connecting' | 'live' | 'reconnecting'

export const RETRY_MS = 3000

// The part of EventSource that the layer uses, so a test can pass a fake.
export interface Source {
  readyState: number
  addEventListener(type: string, fn: (e: { data?: string }) => void): void
  close(): void
}
export type OpenSource = (url: string) => Source
const CLOSED = 2

export async function fetchCrew(fetchFn: typeof fetch = fetch): Promise<CrewPayload> {
  const res = await fetchFn('/api/crew')
  if (!res.ok) throw new Error(`crew request failed: ${res.status}`)
  return (await res.json()) as CrewPayload
}

// Every event carries the whole crew, and the server sends the current state as the first event of each connection.
// So `setQueryData` replaces the cache with no merge, and a reconnect needs no replay.
// The browser retries a dropped connection by itself. It gives up (CLOSED) on a refused answer, so then the layer opens a new source after RETRY_MS.
// Returns the function that stops the stream.
export function startCrewStream(qc: QueryClient, open: OpenSource = (u) => new EventSource(u)): () => void {
  let source: Source | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  const status = (s: StreamStatus) => qc.setQueryData(statusKey, s)

  const connect = () => {
    status(qc.getQueryData(statusKey) === undefined ? 'connecting' : 'reconnecting')
    const s = open('/api/crew/stream')
    source = s
    s.addEventListener('crew', (e) => {
      try {
        qc.setQueryData(crewKey, JSON.parse(e.data ?? '') as CrewPayload)
        status('live')
      } catch {
        // A garbled event is dropped. The next event carries the whole state again.
      }
    })
    s.addEventListener('error', () => {
      if (stopped) return
      status('reconnecting')
      if (s.readyState === CLOSED) {
        s.close()
        timer = setTimeout(connect, RETRY_MS)
      }
    })
  }
  connect()
  return () => {
    stopped = true
    clearTimeout(timer)
    source?.close()
  }
}

// `staleTime: Infinity` loads the crew once. After that only the stream changes the cache.
export function useCrew() {
  const crew = useQuery({ queryKey: crewKey, queryFn: () => fetchCrew(), staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false })
  const status = useQuery<StreamStatus>({ queryKey: statusKey, queryFn: () => 'connecting', staleTime: Infinity, enabled: false, initialData: 'connecting' })
  return { payload: crew.data, error: crew.error, status: status.data }
}

// The stream runs only while the live crew page is open, so the demo page makes no stream request for crew data.
export function useCrewStream() {
  const qc = useQueryClient()
  useEffect(() => startCrewStream(qc), [qc])
}

// The label of this environment for the header badge. `/api/env` also lists the homes, and the page reads only the label.
export const envKey = ['env'] as const
export function useHostLabel(): string {
  const q = useQuery({ queryKey: envKey, queryFn: async () => ((await (await fetch('/api/env')).json()) as { hostLabel: string }).hostLabel, staleTime: Infinity, refetchOnWindowFocus: false })
  return q.data ?? 'bridge'
}
