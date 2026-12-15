import { loadConfig } from './config.js'
import { startServer } from './server.js'

try {
  const server = await startServer(loadConfig(process.argv.slice(2)))
  const addr = server.address()
  console.log(`firstmate-bridge listening on ${typeof addr === 'object' && addr ? `${addr.address}:${addr.port}` : addr}`)
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
}
