import { Hono } from 'hono'
import type { Context } from 'hono'
import { COMMENT_ID, TASK_ID, type RunComments } from '../tasks/comments.js'
import { homeName, offText } from '../tasks/capability.js'
import { MAIN_HOME } from '../tasks/homes.js'
import type { HomeEntry } from '../tasks/reader.js'

export interface CommentDeps {
  homes: () => Promise<HomeEntry[]>
  run: RunComments
}

const MAX_TEXT_BYTES = 10_000 // the limit of the comment command: it refuses more, and this check saves a process

const refuse = (c: Context, status: 400 | 404 | 409, code: string, message: string) => c.json({ error: { code, message } }, status)

// The key of the list is `<id>` for the main home and `<mate>:<id>` for a second-mate home.
export function splitKey(key: string): { home: string; id: string } {
  const i = key.indexOf(':')
  return i < 0 ? { home: MAIN_HOME, id: key } : { home: key.slice(0, i), id: key.slice(i + 1) }
}

const readJson = async (c: Context): Promise<Record<string, unknown>> => {
  const body: unknown = await c.req.json().catch(() => undefined)
  return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {}
}
const textOf = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' && Buffer.byteLength(v) <= MAX_TEXT_BYTES ? v : undefined)

// Every route checks its ids with the patterns of the comment command, finds the home in the server's own list and refuses a home
// whose comments are off. Only then does it start the command. No path or home folder comes from the request.
export const commentRoutes = ({ homes, run }: CommentDeps) => {
  const home = async (c: Context, id: string): Promise<HomeEntry | Response> => {
    const found = (await homes()).find((h) => h.id === id)
    if (!found) return refuse(c, 404, 'no-home', 'No home has this id.')
    if (found.comments !== 'on') return refuse(c, 409, found.reason ?? 'comments-off', offText(found.reason ?? 'no-script', found.id))
    return found
  }
  // The task of a route: its home and the checked task id.
  const task = async (c: Context): Promise<{ home: HomeEntry; id: string } | Response> => {
    const { home: homeId, id } = splitKey(c.req.param('key') ?? '')
    if (!TASK_ID.test(id)) return refuse(c, 400, 'bad-id', 'The task id is not valid.')
    const h = await home(c, homeId)
    return h instanceof Response ? h : { home: h, id }
  }
  const send = async (c: Context, h: HomeEntry, args: string[], text?: string) => {
    const r = await run(h.dir, args, text)
    // Exit 3 means the command found no beads graph, although the home says it has one. The answer then names the home.
    const refused = r.status === 409 && (r.body.error as { code?: string } | undefined)?.code === 'not-beads'
    return refused ? refuse(c, 409, 'not-beads', `Comments are off for ${homeName(h.id)}. The comment command finds no beads graph there. Check the beads setup of that home, then reload this page.`) : c.json(r.body, r.status)
  }
  const cid = (c: Context, name: string): string | undefined => {
    const v = c.req.param(name) ?? ''
    return COMMENT_ID.test(v) ? v : undefined
  }

  return new Hono()
    .get('/tasks/:key/comments', async (c) => {
      const t = await task(c)
      return t instanceof Response ? t : send(c, t.home, ['list', t.id])
    })
    .post('/tasks/:key/comments', async (c) => {
      const t = await task(c)
      if (t instanceof Response) return t
      const body = await readJson(c)
      const text = textOf(body.text)
      if (text === undefined) return refuse(c, 400, 'bad-text', 'The comment needs text of 1 to 10000 bytes.')
      if (body.replyTo !== undefined && !(typeof body.replyTo === 'string' && COMMENT_ID.test(body.replyTo))) return refuse(c, 400, 'bad-id', 'The thread id is not valid.')
      return send(c, t.home, ['add', t.id, ...(typeof body.replyTo === 'string' ? ['--reply-to', body.replyTo] : [])], text)
    })
    .put('/tasks/:key/comments/:cid', async (c) => {
      const t = await task(c)
      if (t instanceof Response) return t
      const id = cid(c, 'cid')
      const text = textOf((await readJson(c)).text)
      if (!id) return refuse(c, 400, 'bad-id', 'The comment id is not valid.')
      if (text === undefined) return refuse(c, 400, 'bad-text', 'The comment needs text of 1 to 10000 bytes.')
      return send(c, t.home, ['edit', t.id, id], text)
    })
    .delete('/tasks/:key/comments/:cid', async (c) => {
      const t = await task(c)
      if (t instanceof Response) return t
      const id = cid(c, 'cid')
      return id ? send(c, t.home, ['delete', t.id, id]) : refuse(c, 400, 'bad-id', 'The comment id is not valid.')
    })
    // Resolve and reopen change the thread status only. They are not part of a Send.
    .put('/tasks/:key/threads/:tid', async (c) => {
      const t = await task(c)
      if (t instanceof Response) return t
      const id = cid(c, 'tid')
      const status = (await readJson(c)).status
      if (!id) return refuse(c, 400, 'bad-id', 'The thread id is not valid.')
      if (status !== 'open' && status !== 'resolved') return refuse(c, 400, 'bad-status', 'The status is open or resolved.')
      return send(c, t.home, [status === 'resolved' ? 'resolve' : 'reopen', t.id, id])
    })
    .get('/homes/:home/unsent', async (c) => {
      const h = await home(c, c.req.param('home'))
      return h instanceof Response ? h : send(c, h, ['unsent'])
    })
    .post('/homes/:home/send', async (c) => {
      const h = await home(c, c.req.param('home'))
      return h instanceof Response ? h : send(c, h, ['send'])
    })
}
