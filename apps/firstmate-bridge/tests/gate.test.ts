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
  // The test request sets no Host header from the URL, and the host check refuses a missing one.
  const get = (path: string, headers?: Record<string, string>) => app.request(path, { headers: { Host: 'localhost:4000', ...headers } })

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
  // The test request sets no Host header from the URL, so each request names its host.
  const get = (headers?: Record<string, string>) => app.request('/api/ping', { headers: { Host: 'localhost:4000', ...headers } })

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

// With devLogin a request without the header is served, so a page of another origin could read through DNS rebinding:
// its own host name resolves to 127.0.0.1, and the browser sends that name in `Host`.
describe('host check without the identity header', () => {
  const app = createApp({ ...config, devLogin: 'captain-login' })
  const REBIND = 'rebind.example.test:4000'
  const paths = ['/api/ping', '/api/env', '/api/tasks', '/api/crew', '/api/crew/stream', '/api/settings/stream', '/', '/index.html', '/assets/x.js']
  const req = (path: string, headers: Record<string, string>, method = 'GET') => app.request(path, { method, headers })

  it.each(paths)('refuses a GET to %s with a host that is not loopback', async (p) => {
    expect((await req(p, { Host: REBIND })).status).toBe(403)
  })
  it('refuses a HEAD with a host that is not loopback', async () => {
    expect((await req('/api/ping', { Host: REBIND }, 'HEAD')).status).toBe(403)
  })
  it('refuses a request that has no Host header', async () => {
    expect((await req('/api/ping', {})).status).toBe(403)
  })
  it.each(['localhost:4000', 'LOCALHOST:4000', '127.0.0.1:4000', '[::1]:4000', 'localhost'])('serves the loopback host %s', async (host) => {
    expect((await req('/api/ping', { Host: host })).status).toBe(200)
  })
  it.each(['localhost.example.test:4000', '127.0.0.1.example.test:4000', '127.0.0.2:4000'])('refuses the look-alike host %s', async (host) => {
    expect((await req('/api/ping', { Host: host })).status).toBe(403)
  })
})

// A rebound page is same-origin with the Bridge, so its script can set `Tailscale-User-Login` itself. The header proves nothing about
// the Host, so a request with the header needs the same host check.
describe('host check with the identity header', () => {
  const REBIND = 'rebind.example.test:4000'
  const TAILNET = 'box.tailnet.example.test'
  const req = (a: ReturnType<typeof createApp>, path: string, headers: Record<string, string>, method = 'GET') => a.request(path, { method, headers: { [LOGIN]: 'captain-login', ...headers } })

  describe.each([['devLogin set', { devLogin: 'captain-login' }], ['devLogin unset', {}]])('%s, no tailnetHost', (_n, extra) => {
    const app = createApp({ ...config, ...extra })
    it.each(['/api/ping', '/api/tasks', '/api/crew/stream', '/'])('refuses a GET to %s with a rebound host and the header', async (p) => {
      expect((await req(app, p, { Host: REBIND })).status).toBe(403)
    })
    it('refuses a rebound host that forges the write headers', async () => {
      const headers = { Host: REBIND, Origin: `http://${REBIND}`, 'X-Bridge-Write': '1', 'content-type': 'application/json' }
      expect((await app.request('/api/settings', { method: 'PUT', headers: { [LOGIN]: 'captain-login', ...headers }, body: '{}' })).status).toBe(403)
    })
    it('refuses the tailnet name, because none is configured', async () => {
      expect((await req(app, '/api/ping', { Host: TAILNET })).status).toBe(403)
    })
    it('serves the loopback host with the header', async () => {
      expect((await req(app, '/api/ping', { Host: 'localhost:4000' })).status).toBe(200)
    })
    it('still refuses an identity outside the allowlist on a loopback host', async () => {
      expect((await req(app, '/api/ping', { Host: 'localhost:4000', [LOGIN]: 'other-login' })).status).toBe(403)
    })
  })

  describe('with tailnetHost', () => {
    const app = createApp({ ...config, devLogin: 'captain-login', tailnetHost: TAILNET })
    it.each([TAILNET, `${TAILNET}:4000`, TAILNET.toUpperCase()])('serves the tailnet host %s, with or without the header', async (host) => {
      expect((await req(app, '/api/ping', { Host: host })).status).toBe(200)
      expect((await app.request('/api/ping', { headers: { Host: host } })).status).toBe(200)
    })
    it.each([REBIND, `evil.${TAILNET}`, `${TAILNET}.example.test`, 'tailnet.example.test'])('refuses %s', async (host) => {
      expect((await req(app, '/api/ping', { Host: host })).status).toBe(403)
      expect((await app.request('/api/ping', { headers: { Host: host } })).status).toBe(403)
    })
    it('still serves the loopback host', async () => {
      expect((await req(app, '/api/ping', { Host: '127.0.0.1:4000' })).status).toBe(200)
    })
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
