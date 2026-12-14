import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { streamSSE } from 'hono/streaming'
import type { BridgeConfig } from './config.js'
import { envInfo } from './env.js'
import { liveFeed, type CrewPayload, type Feed } from './feed.js'
import { gate } from './gate.js'
import { parseUpdate, type Settings } from './settings/choices.js'
import { memoryHub, type SettingsHub } from './settings/hub.js'

// The gate is registered first on `*`, so every route, static file and 404 sits behind it.
export function createApp(config: BridgeConfig, feed?: Feed, hub: SettingsHub = memoryHub()) {
  const env = envInfo(config)
  // The feed asks the hub before each poll, so a refresh change applies from the next one.
  const crewFeed = feed ?? liveFeed(config, hub.refreshMs)
  return new Hono()
    .use('*', gate(config.allowlist))
    .get('/api/ping', (c) => c.json({ ok: true }))
    .get('/api/env', (c) => c.json(env))
    .get('/api/crew', async (c) => c.json(await crewFeed.current()))
    // The first event is the current crew, then one event for each change. `crew` is the whole state, so a client that
    // reconnects replaces what it holds with the first event and needs no replay.
    .get('/api/crew/stream', (c) =>
      streamSSE(c, async (stream) => {
        let queue = Promise.resolve() // writes stay in order
        const send = (p: CrewPayload) => {
          queue = queue.then(() => stream.writeSSE({ event: 'crew', data: JSON.stringify(p) })).catch(() => undefined)
        }
        const stop = await crewFeed.subscribe(send)
        // A client that left while the first read ran has already aborted, and onAbort would never fire for it.
        if (!stream.aborted) await new Promise<void>((resolve) => stream.onAbort(resolve))
        stop()
      }),
    )
    .get('/api/settings', (c) => c.json({ envId: env.envId, settings: hub.current() }))
    // The body is checked as a whole before anything is stored, so a refused update changes nothing.
    .put('/api/settings', async (c) => {
      const body = await c.req.json().catch(() => undefined)
      const parsed = parseUpdate(body)
      if (!parsed.ok) return c.json({ error: parsed.error }, 400)
      return c.json({ envId: env.envId, settings: await hub.update(parsed.values) })
    })
    // The first event is the current settings, then one event for each stored change. Every event carries all settings.
    .get('/api/settings/stream', (c) =>
      streamSSE(c, async (stream) => {
        let queue = Promise.resolve()
        const stop = hub.subscribe((settings: Settings) => {
          queue = queue.then(() => stream.writeSSE({ event: 'settings', data: JSON.stringify({ envId: env.envId, settings }) })).catch(() => undefined)
        })
        if (!stream.aborted) await new Promise<void>((resolve) => stream.onAbort(resolve))
        stop()
      }),
    )
    .use('*', serveStatic({ root: './dist/web' }))
}
export type AppType = ReturnType<typeof createApp>
