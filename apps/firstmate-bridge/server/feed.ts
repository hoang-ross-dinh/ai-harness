// The live feed: polls the records while a client listens, and pushes a payload only when it changed.
import type { BridgeConfig } from './config.js'
import { buildCrew } from './crew/model.js'
import { createReader, nodeFs, tmuxWindows, type ReadResult } from './crew/reader.js'
import type { Crew } from './crew/types.js'
import { envInfo } from './env.js'

// Every payload carries the environment id. `errors` lists the records that could not be read: their agents keep the last known state.
export interface CrewPayload {
  envId: string
  crew: Crew | null // null until a first read has shown something
  errors: string[]
}
export type Listener = (payload: CrewPayload) => void

export const DEFAULT_INTERVAL_MS = 2000

export interface FeedOptions {
  envId: string
  read: () => Promise<ReadResult>
  now?: () => number
  intervalMs?: () => number // asked before each poll, so a changed setting applies from the next one
}

export function createFeed(o: FeedOptions) {
  const now = o.now ?? Date.now
  const listeners = new Set<Listener>()
  let payload: CrewPayload | null = null
  let sent = ''
  let crew: Crew | null = null
  let inflight: Promise<void> | null = null
  let timer: NodeJS.Timeout | undefined

  // One read at a time: a slow read is joined, not doubled.
  function poll(): Promise<void> {
    inflight ??= (async () => {
      let errors: string[]
      try {
        const r = await o.read()
        errors = r.errors
        // An empty read (home unreadable) keeps the last crew. Only a read that shows something replaces it.
        if (r.files) crew = buildCrew(r.files, now())
      } catch {
        errors = ['read']
      }
      const next: CrewPayload = { envId: o.envId, crew, errors }
      const json = JSON.stringify(next)
      if (json === sent) return // unchanged records push no event
      sent = json
      payload = next
      for (const l of listeners) l(next)
    })().finally(() => {
      inflight = null
    })
    return inflight
  }

  function schedule() {
    timer = setTimeout(async () => {
      await poll()
      if (listeners.size) schedule()
      else timer = undefined
    }, o.intervalMs?.() ?? DEFAULT_INTERVAL_MS)
    timer.unref() // a pending poll never keeps the process alive
  }

  return {
    get listeners() {
      return listeners.size
    },
    poll,
    // The current payload. With nobody listening nothing keeps it fresh, so this reads first.
    async current(): Promise<CrewPayload> {
      if (!listeners.size || !payload) await poll()
      return payload!
    },
    // Sends the current payload to `l` first, then every change. Returns the function that stops it.
    async subscribe(l: Listener): Promise<() => void> {
      const payloadNow = await this.current()
      l(payloadNow)
      listeners.add(l)
      if (!timer) schedule()
      return () => {
        listeners.delete(l)
        if (!listeners.size && timer) {
          clearTimeout(timer)
          timer = undefined
        }
      }
    },
  }
}
export type Feed = ReturnType<typeof createFeed>

// The feed of a running server: the first configured home is the main firstmate home.
export function liveFeed(config: BridgeConfig, intervalMs?: () => number): Feed {
  const read = createReader(nodeFs, tmuxWindows)
  return createFeed({ envId: envInfo(config).envId, read: () => read(config.homes[0]!), intervalMs })
}
