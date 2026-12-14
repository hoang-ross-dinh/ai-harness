import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import type { BridgeConfig } from './config.js'

export function createApp(_config: BridgeConfig) {
  return new Hono()
    .get('/api/ping', (c) => c.json({ ok: true }))
    .use('*', serveStatic({ root: './dist/web' }))
}
export type AppType = ReturnType<typeof createApp>
