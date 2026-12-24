// The comment routes, the write guard and the counts, against a fake comment command and a fake bd in a throwaway home.
// The fake command records its arguments, its stdin and its BEADS_DIR, and answers from a file, so no real graph or queue is used.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createApp } from '../server/app.js'
import { parseConfig } from '../server/config.js'
import { createRunComments, mapExit } from '../server/tasks/comments.js'

const GUARD = { Host: 'localhost:4000', 'Tailscale-User-Login': 'captain-login', 'X-Bridge-Write': '1', 'content-type': 'application/json' }
const login = { Host: 'localhost:4000', 'Tailscale-User-Login': 'captain-login' }

const FAKE_COMMENTS = `#!/bin/sh
d=$(dirname "$0")/..
printf '%s\\n' "$@" > "$d/fake-args"
cat > "$d/fake-stdin"
printf '%s' "$BEADS_DIR" > "$d/fake-env"
[ -f "$d/fake-sleep" ] && sleep "$(cat "$d/fake-sleep")"
code=$(head -n 1 "$d/fake-reply")
tail -n +2 "$d/fake-reply"
exit "$code"
`
const FAKE_BD = `#!/bin/sh
cat <<'JSON'
[{"id":"t-one","title":"First task","status":"open","priority":2,"created_at":"2026-12-01T08:00:00Z","metadata":{"tasks_axi":{"created":"2026-12-01","kind":"ship"}}},
 {"id":"t-two","title":"Second task","status":"in_progress","priority":2,"created_at":"2026-12-02T08:00:00Z","metadata":{"tasks_axi":{"created":"2026-12-02"}}}]
JSON
`
const OK = (extra: unknown) => `0\n${JSON.stringify({ schema: 'fm-bridge-comments.v1', ok: true, ...(extra as object) })}`
const ERR = (code: string, message: string) => `0\n${JSON.stringify({ schema: 'fm-bridge-comments.v1', ok: false, error: { code, message } })}`.replace(/^0/, '')

// A home with beads settings, a fake bd, and the fake comment command when `script` is true.
function makeHome(script = true) {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-comments-'))
  mkdirSync(join(dir, 'bin'))
  mkdirSync(join(dir, 'state'))
  writeFileSync(join(dir, 'fake-bd'), FAKE_BD)
  chmodSync(join(dir, 'fake-bd'), 0o755)
  writeFileSync(join(dir, '.tasks.toml'), `backend = "beads"\n[beads]\nprefix = "demo"\npath = ".beads"\nbinary = "${join(dir, 'fake-bd')}"\n`)
  if (script) {
    writeFileSync(join(dir, 'bin/fm-bridge-comments.sh'), FAKE_COMMENTS)
    chmodSync(join(dir, 'bin/fm-bridge-comments.sh'), 0o755)
  }
  const reply = (code: number, body: unknown) => writeFileSync(join(dir, 'fake-reply'), `${code}\n${typeof body === 'string' ? body : JSON.stringify(body)}`)
  const read = (name: string) => (existsSync(join(dir, name)) ? readFileSync(join(dir, name), 'utf8') : undefined)
  return { dir, reply, read, args: () => read('fake-args')?.trim().split('\n') }
}
const ok = (extra: unknown) => ({ schema: 'fm-bridge-comments.v1', ok: true, ...(extra as object) })
const app = (dir: string) => createApp(parseConfig({ hostLabel: 'box', port: 0, allowlist: ['captain-login'], homes: [dir] }))
const send = (a: ReturnType<typeof app>, method: string, path: string, body?: unknown, headers: Record<string, string> = GUARD) =>
  a.request(path, { method, headers, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) })
// The home of a folder with no second-mate list is named after the folder, so the key of a task is `<folder>:<id>`.
const keyOf = (dir: string, id: string) => `${dir.split('/').pop()}:${id}`

describe('comment routes', () => {
  it('adds a comment with the text on stdin and never in the arguments', async () => {
    const h = makeHome()
    h.reply(0, ok({ task: 't-one', comment: { id: 'c-1', text: 'x', state: 'saved', locked: false }, thread: 'c-1' }))
    const text = 'a; echo hi $(id) --reply-to c-9'
    const res = await send(app(h.dir), 'POST', `/api/tasks/${keyOf(h.dir, 't-one')}/comments`, { text })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ task: 't-one', comment: { id: 'c-1', text: 'x', state: 'saved', locked: false }, thread: 'c-1' })
    expect(h.args()).toEqual(['--home', h.dir, 'add', 't-one'])
    expect(h.read('fake-stdin')).toBe(text)
  })

  it('passes the thread of a reply', async () => {
    const h = makeHome()
    h.reply(0, ok({ task: 't-one', comment: {}, thread: 'c-1' }))
    await send(app(h.dir), 'POST', `/api/tasks/${keyOf(h.dir, 't-one')}/comments`, { text: 'more', replyTo: 'c-1' })
    expect(h.args()).toEqual(['--home', h.dir, 'add', 't-one', '--reply-to', 'c-1'])
  })

  it('edits, deletes, resolves and reopens with the matching command', async () => {
    const h = makeHome()
    const a = app(h.dir)
    const k = keyOf(h.dir, 't-one')
    h.reply(0, ok({ task: 't-one', comment: {} }))
    expect((await send(a, 'PUT', `/api/tasks/${k}/comments/c-2`, { text: 'new' })).status).toBe(200)
    expect(h.args()).toEqual(['--home', h.dir, 'edit', 't-one', 'c-2'])
    expect(h.read('fake-stdin')).toBe('new')
    h.reply(0, ok({ task: 't-one', deleted: 'c-2' }))
    expect((await send(a, 'DELETE', `/api/tasks/${k}/comments/c-2`, undefined, { ...GUARD })).status).toBe(200)
    expect(h.args()).toEqual(['--home', h.dir, 'delete', 't-one', 'c-2'])
    h.reply(0, ok({ task: 't-one', thread: 'c-1', status: 'resolved' }))
    expect((await send(a, 'PUT', `/api/tasks/${k}/threads/c-1`, { status: 'resolved' })).status).toBe(200)
    expect(h.args()).toEqual(['--home', h.dir, 'resolve', 't-one', 'c-1'])
    await send(a, 'PUT', `/api/tasks/${k}/threads/c-1`, { status: 'open' })
    expect(h.args()).toEqual(['--home', h.dir, 'reopen', 't-one', 'c-1'])
  })

  it('lists the unsent comments and sends once for the named home', async () => {
    const h = makeHome()
    const a = app(h.dir)
    const home = h.dir.split('/').pop()!
    h.reply(0, ok({ count: 2, pending: false, tasks: [] }))
    expect(await (await send(a, 'GET', `/api/homes/${home}/unsent`, undefined, login)).json()).toEqual({ count: 2, pending: false, tasks: [] })
    expect(h.args()).toEqual(['--home', h.dir, 'unsent'])
    h.reply(0, ok({ outcome: 'sent', count: 2, tasks: 1, remaining: 0 }))
    expect((await send(a, 'POST', `/api/homes/${home}/send`, undefined)).status).toBe(200)
    expect(h.args()).toEqual(['--home', h.dir, 'send'])
  })

  it('starts nothing for an invalid id, an empty text, a bad status or an unknown home', async () => {
    const h = makeHome()
    const a = app(h.dir)
    const k = keyOf(h.dir, 't-one')
    const results = [
      await send(a, 'POST', `/api/tasks/${keyOf(h.dir, '-bad')}/comments`, { text: 'x' }),
      await send(a, 'POST', `/api/tasks/${k}/comments`, { text: '   ' }),
      await send(a, 'POST', `/api/tasks/${k}/comments`, { text: 5 }),
      await send(a, 'POST', `/api/tasks/${k}/comments`, { text: 'x', replyTo: '--evil' }),
      await send(a, 'POST', `/api/tasks/${k}/comments`, { text: 'x'.repeat(10_001) }),
      await send(a, 'PUT', `/api/tasks/${k}/comments/not-an-id`, { text: 'x' }),
      await send(a, 'DELETE', `/api/tasks/${k}/comments/c-1x`),
      await send(a, 'PUT', `/api/tasks/${k}/threads/c-1`, { status: 'closed' }),
      await send(a, 'POST', '/api/tasks/ghost:t-one/comments', { text: 'x' }),
      await send(a, 'POST', '/api/homes/ghost/send'),
    ]
    expect(results.map((r) => r.status)).toEqual([400, 400, 400, 400, 400, 400, 400, 400, 404, 404])
    expect(h.read('fake-args')).toBeUndefined()
  })

  it('refuses a home with no comment command, naming the reason, and starts nothing', async () => {
    const h = makeHome(false)
    const res = await send(app(h.dir), 'POST', `/api/tasks/${keyOf(h.dir, 't-one')}/comments`, { text: 'x' })
    expect(res.status).toBe(409)
    const { error } = (await res.json()) as { error: { code: string; message: string } }
    expect(error.code).toBe('no-script')
    expect(error.message).toBe(`Comments are off for ${h.dir.split('/').pop()}. Its copy of firstmate is too old: bin/fm-bridge-comments.sh is missing or not executable. Update that home, then reload this page.`)
  })

  it('names the home when the command itself says the home is not beads, and leaks no path', async () => {
    const h = makeHome()
    h.reply(3, ERR('not_beads', `home ${h.dir} is not beads`))
    const res = await send(app(h.dir), 'GET', `/api/tasks/${keyOf(h.dir, 't-one')}/comments`, undefined, GUARD)
    expect(res.status).toBe(409)
    const { error } = (await res.json()) as { error: { code: string; message: string } }
    expect(error.code).toBe('not-beads')
    expect(error.message).toBe(`Comments are off for ${h.dir.split('/').pop()}. The comment command finds no beads graph there. Check the beads setup of that home, then reload this page.`)
    expect(error.message).not.toContain(h.dir)
  })

  it('gives the command no BEADS_DIR from the server process', async () => {
    const h = makeHome()
    h.reply(0, ok({ task: 't-one', comment: {}, thread: 'c-1' }))
    const before = process.env.BEADS_DIR
    process.env.BEADS_DIR = '/decoy/graph'
    try {
      await send(app(h.dir), 'POST', `/api/tasks/${keyOf(h.dir, 't-one')}/comments`, { text: 'x' })
    } finally {
      if (before === undefined) delete process.env.BEADS_DIR
      else process.env.BEADS_DIR = before
    }
    expect(h.read('fake-env')).toBe('')
  })
})

describe('exit code map', () => {
  const json = (code: string, message: string) => JSON.stringify({ schema: 'fm-bridge-comments.v1', ok: false, error: { code, message } })
  it.each([
    [2, 400, 'bad_input', 'The text is empty.'],
    [4, 404, 'not_found', 'No such comment.'],
    [5, 409, 'locked', 'The comment is sent.'],
  ])('maps exit %i to %i with the message of the command', (code, status, errCode, message) => {
    expect(mapExit(code, json(errCode, message))).toEqual({ status, body: { error: { code: errCode, message } } })
  })
  it('answers a fixed message for exit 3, and for exit 1 or bad output, with no path', () => {
    for (const r of [mapExit(3, json('not_beads', 'home /private/home is not beads')), mapExit(1, json('failed', 'bd failed in /private/home')), mapExit(0, 'not json'), mapExit(1, ''), mapExit(7, json('x', 'y')), mapExit(0, '{"ok":false}')]) {
      expect(JSON.stringify(r)).not.toContain('/private')
    }
    expect(mapExit(3, json('x', 'y')).status).toBe(409)
    expect(mapExit(1, json('x', 'y')).status).toBe(502)
    expect(mapExit(0, 'not json').status).toBe(502)
  })
  it('strips the schema and ok fields from a success', () => {
    expect(mapExit(0, JSON.stringify({ schema: 's', ok: true, count: 1 }))).toEqual({ status: 200, body: { count: 1 } })
  })

  it('answers 502 for a failing command through a route, and stops a command that runs too long', async () => {
    const h = makeHome()
    h.reply(1, json('failed', 'bd failed in /private/home'))
    const res = await send(app(h.dir), 'POST', `/api/tasks/${keyOf(h.dir, 't-one')}/comments`, { text: 'x' })
    expect(res.status).toBe(502)
    expect(JSON.stringify(await res.json())).not.toContain('/private')
    writeFileSync(join(h.dir, 'fake-sleep'), '5')
    h.reply(0, ok({}))
    const started = Date.now()
    expect((await createRunComments(300)(h.dir, ['list'])).status).toBe(502)
    expect(Date.now() - started).toBeLessThan(3000)
  })
})

describe('write guard', () => {
  const h = makeHome()
  h.reply(0, ok({ task: 't-one', comment: {}, thread: 'c-1' }))
  const a = app(h.dir)
  const path = `/api/tasks/${keyOf(h.dir, 't-one')}/comments`
  const body = { text: 'x' }
  const refused = async (headers: Record<string, string>, p = path) => {
    const res = await send(a, 'POST', p, body, headers)
    expect(res.status).toBe(403)
  }

  it('lets the page of the Bridge through', async () => {
    expect((await send(a, 'POST', path, body, { ...GUARD, Origin: 'http://localhost:4000', Host: 'localhost:4000', 'Sec-Fetch-Site': 'same-origin' })).status).toBe(200)
  })
  it('refuses another origin', () => refused({ ...GUARD, Origin: 'https://other.example.test', Host: 'localhost:4000' }))
  it('refuses the null origin of a sandboxed page', () => refused({ ...GUARD, Origin: 'null', Host: 'localhost:4000' }))
  it('refuses a cross-site fetch', () => refused({ ...GUARD, 'Sec-Fetch-Site': 'cross-site' }))
  it('refuses a form post and a text body', async () => {
    await refused({ ...GUARD, 'content-type': 'application/x-www-form-urlencoded' })
    await refused({ ...GUARD, 'content-type': 'text/plain' })
  })
  it('refuses a request with no write header', () => refused({ Host: 'localhost:4000', 'Tailscale-User-Login': 'captain-login', 'content-type': 'application/json' }))
  it('refuses a request with no identity header and a host that is not loopback', async () => {
    const dev = createApp(parseConfig({ hostLabel: 'box', port: 0, allowlist: ['captain-login'], homes: [h.dir], devLogin: 'captain-login' }))
    const headers = { 'X-Bridge-Write': '1', 'content-type': 'application/json' }
    // The test request sets no Host header from the URL, so each request names its host.
    const post = (host: string) => dev.request(path, { method: 'POST', headers: { ...headers, Host: host, Origin: `http://${host}` }, body: '{"text":"x"}' })
    expect((await post('rebind.example.test:4000')).status).toBe(403)
    expect((await post('localhost:4000')).status).toBe(200)
    expect((await post('127.0.0.1:4000')).status).toBe(200)
  })
  it('covers the settings write and leaves reads alone', async () => {
    expect((await a.request('/api/settings', { method: 'PUT', headers: { ...login, 'content-type': 'application/json' }, body: '{}' })).status).toBe(403)
    expect((await a.request('/api/settings', { headers: login })).status).toBe(200)
  })
})

describe('task counts', () => {
  it('adds the open threads and unsent comments to each task of a comment home', async () => {
    const h = makeHome()
    const c = (id: string, state: string) => ({ id, text: 't', state, locked: state === 'sent' })
    h.reply(
      0,
      ok({
        tasks: [
          { task: 't-one', title: 'First task', threads: [{ ...c('c-1', 'saved'), status: 'open', replies: [c('c-2', 'saved')] }, { ...c('c-3', 'sent'), status: 'resolved', replies: [] }] },
        ],
      }),
    )
    const res = await send(app(h.dir), 'GET', '/api/tasks', undefined, login)
    const data = (await res.json()) as { tasks: { id: string; comments?: unknown }[]; homes: Record<string, unknown>[]; errors: string[] }
    expect(data.errors).toEqual([])
    expect(Object.fromEntries(data.tasks.map((t) => [t.id, t.comments]))).toEqual({ 't-one': { open: 1, unsent: 2 }, 't-two': { open: 0, unsent: 0 } })
    expect(data.homes).toEqual([{ id: h.dir.split('/').pop(), label: h.dir.split('/').pop(), comments: 'on', unsent: 2 }])
    expect(JSON.stringify(data)).not.toContain(h.dir)
  })

  it('lists the tasks without counts and names the home when the list command fails', async () => {
    const h = makeHome()
    h.reply(1, ERR('failed', 'boom'))
    const data = (await (await send(app(h.dir), 'GET', '/api/tasks', undefined, login)).json()) as { tasks: { comments?: unknown }[]; errors: string[]; homes: { unsent?: number }[] }
    expect(data.tasks.length).toBe(2)
    expect(data.tasks.some((t) => t.comments)).toBe(false)
    expect(data.errors).toEqual([`${h.dir.split('/').pop()}.comments`])
    expect(data.homes[0]!.unsent).toBeUndefined()
  })

  it('adds no counts to a home without the command', async () => {
    const h = makeHome(false)
    const data = (await (await send(app(h.dir), 'GET', '/api/tasks', undefined, login)).json()) as { tasks: { comments?: unknown }[]; homes: { comments: string; reason: string }[] }
    expect(data.tasks.some((t) => t.comments)).toBe(false)
    expect(data.homes[0]).toMatchObject({ comments: 'off', reason: 'no-script', note: expect.stringContaining('is too old') })
  })
})
