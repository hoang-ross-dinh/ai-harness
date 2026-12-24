import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import type { BridgeConfig } from './config.js'
import { envInfo } from './env.js'
import { liveFeed, type Feed } from './feed.js'
import { gate } from './gate.js'
import { hostGuard, writeGuard } from './guard.js'
import { commentRoutes, type CommentDeps } from './routes/comments.js'
import { crewRoutes } from './routes/crew.js'
import { envRoutes } from './routes/env.js'
import { settingsRoutes } from './routes/settings.js'
import { taskRoutes, type ReadTasks } from './routes/tasks.js'
import { memoryHub, type SettingsHub } from './settings/hub.js'
import { nodeFs } from './crew/reader.js'
import { runComments } from './tasks/comments.js'
import { createTaskReader } from './tasks/reader.js'

// The gate is registered first on `*`, so every route, static file and 404 sits behind it.
export function createApp(config: BridgeConfig, feed?: Feed, hub: SettingsHub = memoryHub(), tasks?: ReadTasks, comments?: CommentDeps) {
  const env = envInfo(config)
  // The feed asks the hub before each poll, so a refresh change applies from the next one.
  const crewFeed = feed ?? liveFeed(config, hub.refreshMs)
  const readTasks = createTaskReader(nodeFs, config.jiraBase)
  const commentDeps: CommentDeps = comments ?? { homes: () => readTasks.homes(config.homes[0]), run: runComments }
  return new Hono()
    .use('*', gate(config.allowlist, config.devLogin))
    // Also on `*`, so reads, event streams and static files get the host check too, and a request with the identity header does not skip it.
    .use('*', hostGuard(config.tailnetHost))
    // After the gate, so a request without an identity gets the plain 403 of the gate.
    .use('/api/*', writeGuard())
    .route('/api', envRoutes(env))
    .route('/api', commentRoutes(commentDeps))
    .route('/api/crew', crewRoutes(crewFeed))
    .route('/api/settings', settingsRoutes(hub, env))
    .route('/api/tasks', taskRoutes(tasks ?? (() => readTasks(config.homes[0])), env, commentDeps.run))
    .use('*', serveStatic({ root: './dist/web' }))
}
export type AppType = ReturnType<typeof createApp>
