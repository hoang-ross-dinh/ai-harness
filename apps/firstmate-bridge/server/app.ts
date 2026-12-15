import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { streamSSE } from 'hono/streaming'
import type { BridgeConfig } from './config.js'
import { envInfo } from './env.js'
import { liveFeed, type CrewPayload, type Feed } from './feed.js'
import { gate } from './gate.js'

// The gate is registered first on `*`, so every route, static file and 404 sits behind it.
export function createApp(config: BridgeConfig, feed: Feed = liveFeed(config)) {
  const env = envInfo(config)
  return new Hono()
    .use('*', gate(config.allowlist))
    .get('/api/ping', (c) => c.json({ ok: true }))
    .get('/api/env', (c) => c.json(env))
    .get('/api/crew', async (c) => c.json(await feed.current()))
    // The first event is the current crew, then one event for each change. `crew` is the whole state, so a client that
    // reconnects replaces what it holds with the first event and needs no replay.
    .get('/api/crew/stream', (c) =>
      streamSSE(c, async (stream) => {
        let queue = Promise.resolve() // writes stay in order
        const send = (p: CrewPayload) => {
          queue = queue.then(() => stream.writeSSE({ event: 'crew', data: JSON.stringify(p) })).catch(() => undefined)
        }
        const stop = await feed.subscribe(send)
        // A client that left while the first read ran has already aborted, and onAbort would never fire for it.
        if (!stream.aborted) await new Promise<void>((resolve) => stream.onAbort(resolve))
        stop()
      }),
    )
    .use('*', serveStatic({ root: './dist/web' }))
}
export type AppType = ReturnType<typeof createApp>
