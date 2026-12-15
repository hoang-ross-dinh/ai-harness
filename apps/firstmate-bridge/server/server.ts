import { serve } from '@hono/node-server'
import type { Server } from 'node:http'
import { createApp } from './app.js'
import { parseConfig } from './config.js'

// The loopback address is fixed in code, not in config, so no setting can open the server to the network.
export const BIND_ADDRESS = '127.0.0.1'

// Takes the raw config so that validation (non-empty allowlist) cannot be skipped by a caller.
export function startServer(rawConfig: unknown): Promise<Server> {
  const config = parseConfig(rawConfig)
  return new Promise((resolve) => {
    const server = serve({ fetch: createApp(config).fetch, port: config.port, hostname: BIND_ADDRESS }, () => resolve(server as Server))
  })
}
