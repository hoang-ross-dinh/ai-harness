import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import type { BridgeConfig } from './config.js'
import { envInfo } from './env.js'
import { liveFeed, type Feed } from './feed.js'
import { gate } from './gate.js'
import { crewRoutes } from './routes/crew.js'
import { envRoutes } from './routes/env.js'
import { settingsRoutes } from './routes/settings.js'
import { taskRoutes, type ReadTasks } from './routes/tasks.js'
import { memoryHub, type SettingsHub } from './settings/hub.js'
import { nodeFs } from './crew/reader.js'
import { createTaskReader } from './tasks/reader.js'

// The gate is registered first on `*`, so every route, static file and 404 sits behind it.
export function createApp(config: BridgeConfig, feed?: Feed, hub: SettingsHub = memoryHub(), tasks?: ReadTasks) {
  const env = envInfo(config)
  // The feed asks the hub before each poll, so a refresh change applies from the next one.
  const crewFeed = feed ?? liveFeed(config, hub.refreshMs)
  const readTasks = createTaskReader(nodeFs, config.jiraBase)
  return new Hono()
    .use('*', gate(config.allowlist, config.devLogin))
    .route('/api', envRoutes(env))
    .route('/api/crew', crewRoutes(crewFeed))
    .route('/api/settings', settingsRoutes(hub, env))
    .route('/api/tasks', taskRoutes(tasks ?? (() => readTasks(config.homes[0])), env))
    .use('*', serveStatic({ root: './dist/web' }))
}
export type AppType = ReturnType<typeof createApp>
