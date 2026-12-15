import { Hono } from 'hono'
import type { EnvInfo } from '../env.js'

export const envRoutes = (env: EnvInfo) =>
  new Hono()
    .get('/ping', (c) => c.json({ ok: true }))
    .get('/env', (c) => c.json(env))
