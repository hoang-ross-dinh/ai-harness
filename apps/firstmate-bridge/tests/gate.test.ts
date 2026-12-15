import { readFileSync, readdirSync } from 'node:fs'
import type { Server } from 'node:http'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../server/app.js'
import { startServer } from '../server/server.js'

const config = { hostLabel: 'test-box', port: 0, allowlist: ['captain-login'], homes: ['/fixture-root/homes/main'] }
const LOGIN = 'Tailscale-User-Login'

describe('identity gate', () => {
  const app = createApp(config)
  const get = (path: string, headers?: Record<string, string>) => app.request(path, { headers })

  it('answers 403 without the header', async () => {
    expect((await get('/api/ping')).status).toBe(403)
  })
  it('answers 403 for a login outside the allowlist', async () => {
    expect((await get('/api/ping', { [LOGIN]: 'other-login' })).status).toBe(403)
  })
  it.each(['Captain-Login', 'captain-login, other-login', ''])('answers 403 unless the match is exact: %j', async (v) => {
    expect((await get('/api/ping', { [LOGIN]: v })).status).toBe(403)
  })
  it('serves a request with an allowlisted login', async () => {
    const res = await get('/api/ping', { [LOGIN]: 'captain-login' })
    expect(res.status).toBe(200)
  })
  it('gates every route, including unknown paths and static files', async () => {
    for (const p of ['/', '/index.html', '/api/unknown', '/assets/x.js']) expect((await get(p)).status).toBe(403)
  })
})

describe('identity gate with devLogin', () => {
  const app = createApp({ ...config, allowlist: ['captain-login', 'viewer-a'], devLogin: 'viewer-a' })
  const get = (headers?: Record<string, string>) => app.request('/api/ping', { headers })

  it('serves a request that has no header', async () => {
    expect((await get()).status).toBe(200)
  })
  it('lets the header win over devLogin', async () => {
    expect((await get({ [LOGIN]: 'captain-login' })).status).toBe(200)
    expect((await get({ [LOGIN]: 'other-login' })).status).toBe(403)
  })
  it('does not fall back to devLogin for an empty header', async () => {
    expect((await get({ [LOGIN]: '' })).status).toBe(403)
  })
  it('keeps answering 403 without the header when devLogin is unset', async () => {
    expect((await createApp(config).request('/api/ping')).status).toBe(403)
  })
})

describe('startup', () => {
  it.each([[[]], [undefined]])('refuses to start with allowlist %j', async (allowlist) => {
    await expect(async () => startServer({ ...config, allowlist })).rejects.toThrow(/allowlist/)
  })

  describe('listening server', () => {
    let server: Server
    beforeAll(async () => {
      server = await startServer(config)
    })
    afterAll(() => new Promise((r) => server.close(r)))

    it('binds 127.0.0.1 only', () => {
      const addr = server.address()
      expect(addr).toMatchObject({ address: '127.0.0.1', family: 'IPv4' })
    })
    it('enforces the gate over a real socket', async () => {
      const addr = server.address() as { port: number }
      const url = `http://127.0.0.1:${addr.port}/api/ping`
      expect((await fetch(url)).status).toBe(403)
      expect((await fetch(url, { headers: { [LOGIN]: 'captain-login' } })).status).toBe(200)
    })
  })
})

// A static scan is a coarse check. It catches a new outbound call or a hard-coded third-party URL in review-sized code.
describe('no outbound network, no third-party host', () => {
  const read = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => readFileSync(join(e.parentPath, e.name), 'utf8'))
  it('server code makes no outbound call', () => {
    for (const src of read('server')) expect(src).not.toMatch(/\bfetch\(|node:https['"]|\bhttps?\.(request|get)\(|node:net['"]|node:dgram|XMLHttpRequest|WebSocket\b/)
  })
  it('web code references no http(s) URL', () => {
    for (const src of [...read('web/src'), readFileSync('web/index.html', 'utf8')]) expect(src).not.toMatch(/https?:\/\//)
  })
  it('server code binds no wildcard address', () => {
    for (const src of read('server')) expect(src).not.toMatch(/0\.0\.0\.0|'::'/)
  })
})
