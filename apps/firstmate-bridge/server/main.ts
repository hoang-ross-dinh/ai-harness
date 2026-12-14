import { resolve } from 'node:path'
import { loadConfig } from './config.js'
import { startServer } from './server.js'

const path = resolve(process.env.BRIDGE_CONFIG ?? 'bridge.config.json')
try {
  const server = await startServer(loadConfig(path))
  const addr = server.address()
  console.log(`firstmate-bridge listening on ${typeof addr === 'object' && addr ? `${addr.address}:${addr.port}` : addr}`)
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
}
