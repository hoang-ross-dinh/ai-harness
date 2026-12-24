import { describe, expect, it } from 'vitest'
import { createApp } from '../server/app.js'
import { parseConfig } from '../server/config.js'
import { envInfo } from '../server/env.js'

const config = (over: Record<string, unknown> = {}) => parseConfig({ hostLabel: 'box-a', port: 0, allowlist: ['captain-login'], homes: ['/h/main', '/h/other'], ...over })
const login = { Host: 'localhost:4000', 'Tailscale-User-Login': 'captain-login' }

describe('GET /api/env', () => {
  it('returns the environment id, the host label and the home list', async () => {
    const res = await createApp(config()).request('/api/env', { headers: login })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ envId: envInfo(config()).envId, hostLabel: 'box-a', homes: ['/h/main', '/h/other'] })
  })

  it('answers 403 without an allowlisted login', async () => {
    expect((await createApp(config()).request('/api/env')).status).toBe(403)
  })

  it('gives the same id on every start, and another id to another environment', () => {
    expect(envInfo(config()).envId).toBe(envInfo(config()).envId)
    expect(envInfo(config()).envId).toMatch(/^[0-9a-f]{12}$/)
    expect(envInfo(config({ hostLabel: 'box-b' })).envId).not.toBe(envInfo(config()).envId)
    expect(envInfo(config({ homes: ['/h/else'] })).envId).not.toBe(envInfo(config()).envId)
  })
})
