import { Hono } from 'hono'
import { streamSSE } from 'hono/streaming'
import type { EnvInfo } from '../env.js'
import { parseUpdate, type Settings } from '../settings/choices.js'
import type { SettingsHub } from '../settings/hub.js'

// The first event is the current settings, then one event for each stored change. Every event carries all settings.
const streamSettings = (hub: SettingsHub, envId: string) => (c: Parameters<typeof streamSSE>[0]) =>
  streamSSE(c, async (stream) => {
    let queue = Promise.resolve()
    const stop = hub.subscribe((settings: Settings) => {
      queue = queue.then(() => stream.writeSSE({ event: 'settings', data: JSON.stringify({ envId, settings }) })).catch(() => undefined)
    })
    if (!stream.aborted) await new Promise<void>((resolve) => stream.onAbort(resolve))
    stop()
  })

export const settingsRoutes = (hub: SettingsHub, { envId }: EnvInfo) =>
  new Hono()
    .get('/', (c) => c.json({ envId, settings: hub.current() }))
    // The body is checked as a whole before anything is stored, so a refused update changes nothing.
    .put('/', async (c) => {
      const body = await c.req.json().catch(() => undefined)
      const parsed = parseUpdate(body)
      if (!parsed.ok) return c.json({ error: parsed.error }, 400)
      return c.json({ envId, settings: await hub.update(parsed.values) })
    })
    .get('/stream', streamSettings(hub, envId))
