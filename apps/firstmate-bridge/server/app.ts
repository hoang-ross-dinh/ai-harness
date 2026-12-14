import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import type { BridgeConfig } from './config.js'
import { envInfo } from './env.js'
import { gate } from './gate.js'

// The gate is registered first on `*`, so every route, static file and 404 sits behind it.
export function createApp(config: BridgeConfig) {
  const env = envInfo(config)
  return new Hono()
    .use('*', gate(config.allowlist))
    .get('/api/ping', (c) => c.json({ ok: true }))
    .get('/api/env', (c) => c.json(env))
    .use('*', serveStatic({ root: './dist/web' }))
}
export type AppType = ReturnType<typeof createApp>
