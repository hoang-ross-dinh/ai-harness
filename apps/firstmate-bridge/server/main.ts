import { resolve } from 'node:path'
import { loadConfig } from './config.js'
import { startServer } from './server.js'
import { createSettingsHub } from './settings/hub.js'
import { openStore } from './settings/store.js'

const path = resolve(process.env.BRIDGE_CONFIG ?? 'bridge.config.json')
try {
  const config = loadConfig(path)
  // The data folder is Bridge's own. The store refuses a folder inside a firstmate home.
  const store = openStore(resolve(process.env.BRIDGE_DATA_DIR ?? 'data'), config.homes)
  const server = await startServer(config, undefined, createSettingsHub(store, await store.get()))
  const addr = server.address()
  console.log(`firstmate-bridge listening on ${typeof addr === 'object' && addr ? `${addr.address}:${addr.port}` : addr}`)
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
}
