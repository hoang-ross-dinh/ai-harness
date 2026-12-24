import type { Server } from 'node:http'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../server/app.js'
import { DEFAULTS, type Settings } from '../server/settings/choices.js'
import { createSettingsHub, type SettingsHub } from '../server/settings/hub.js'
import { openStore, type SettingsStore } from '../server/settings/store.js'
import { startServer } from '../server/server.js'
import { tempData } from './db.js'
import { MAIN } from './helpers.js'

const login = { Host: 'localhost:4000', 'Tailscale-User-Login': 'captain-login', 'content-type': 'application/json', 'X-Bridge-Write': '1' }
const config = { hostLabel: 'box', port: 0, allowlist: ['captain-login'], homes: [MAIN] }
const put = (app: ReturnType<typeof createApp>, body: unknown, raw = false) =>
  app.request('/api/settings', { method: 'PUT', headers: login, body: raw ? (body as string) : JSON.stringify(body) })

let data: ReturnType<typeof tempData>
beforeAll(() => {
  data = tempData()
})
afterAll(() => data.cleanup())

describe('settings API', () => {
  let store: SettingsStore
  let hub: SettingsHub
  let app: ReturnType<typeof createApp>
  beforeEach(async () => {
    store = openStore(data.dir)
    await store.set(DEFAULTS) // every test starts from the defaults
    hub = createSettingsHub(store, await store.get())
    app = createApp(config, undefined, hub)
  })
  afterEach(() => store.close())

  it('answers 403 without the login', async () => {
    expect((await app.request('/api/settings')).status).toBe(403)
    expect((await app.request('/api/settings', { method: 'PUT', body: '{}' })).status).toBe(403)
  })

  it('answers the defaults when nothing was changed', async () => {
    const res = await app.request('/api/settings', { headers: login })
    expect(((await res.json()) as { settings: Settings }).settings).toEqual(DEFAULTS)
  })

  it('stores valid values, answers 200 and keeps them in the database', async () => {
    const res = await put(app, { refresh: '10s', box: '8', mode: 'cap' })
    expect(res.status).toBe(200)
    const expected = { ...DEFAULTS, refresh: '10s', box: '8', mode: 'cap' }
    expect(((await res.json()) as { settings: Settings }).settings).toEqual(expected)
    const reopened = openStore(data.dir) // a restart: a new client on the same file
    expect(await reopened.get()).toEqual(expected)
    await reopened.close()
  })

  it.each([
    ['a value outside the choices', { refresh: '3s' }],
    ['a number for a choice', { box: 5 }],
    ['an unknown key', { colour: 'red' }],
    ['one bad value next to a good one', { style: 'bold', blink: 'forever' }],
    ['a body that is no object', [1]],
  ])('refuses %s with 400 and stores nothing', async (_n, body) => {
    expect((await put(app, body)).status).toBe(400)
    expect(await store.get()).toEqual(DEFAULTS)
    expect(hub.current()).toEqual(DEFAULTS)
  })

  it('refuses a body that is no JSON with 400', async () => {
    expect((await put(app, '{nope', true)).status).toBe(400)
    expect(await store.get()).toEqual(DEFAULTS)
  })
})

describe('settings stream', () => {
  let store: SettingsStore
  let server: Server
  let port: number
  beforeEach(async () => {
    store = openStore(data.dir)
    await store.set(DEFAULTS)
    server = await startServer(config, undefined, createSettingsHub(store, await store.get()))
    port = (server.address() as { port: number }).port
  })
  afterEach(async () => {
    server.closeAllConnections()
    await new Promise<void>((r) => server.close(() => r()))
    await store.close()
  })

  // Reads events from one stream connection, one per call to `next`.
  const connect = async () => {
    const ctl = new AbortController()
    const res = await fetch(`http://127.0.0.1:${port}/api/settings/stream`, { headers: login, signal: ctl.signal })
    expect(res.headers.get('content-type')).toMatch(/text\/event-stream/)
    const reader = res.body!.getReader()
    let buf = ''
    const next = async (): Promise<Settings> => {
      while (!buf.includes('\n\n')) buf += new TextDecoder().decode((await reader.read()).value)
      const [frame, ...rest] = buf.split('\n\n')
      buf = rest.join('\n\n')
      expect(frame!.startsWith('event: settings\ndata: ')).toBe(true)
      return (JSON.parse(frame!.split('data: ')[1]!) as { settings: Settings }).settings
    }
    return { next, close: () => ctl.abort() }
  }

  it('sends the current settings first, then a stored change to every connected client', async () => {
    expect((await fetch(`http://127.0.0.1:${port}/api/settings/stream`)).status).toBe(403)
    const [a, b] = [await connect(), await connect()]
    expect(await a.next()).toEqual(DEFAULTS)
    expect(await b.next()).toEqual(DEFAULTS)
    const res = await fetch(`http://127.0.0.1:${port}/api/settings`, { method: 'PUT', headers: login, body: JSON.stringify({ style: 'dim' }) })
    expect(res.status).toBe(200)
    expect((await a.next()).style).toBe('dim')
    expect((await b.next()).style).toBe('dim')
    // A refused update pushes nothing: the next event is the one from the following valid update.
    await fetch(`http://127.0.0.1:${port}/api/settings`, { method: 'PUT', headers: login, body: JSON.stringify({ style: 'nope' }) })
    await fetch(`http://127.0.0.1:${port}/api/settings`, { method: 'PUT', headers: login, body: JSON.stringify({ blink: 'off' }) })
    expect(await a.next()).toEqual({ ...DEFAULTS, style: 'dim', blink: 'off' })
    a.close()
    b.close()
  })
})
