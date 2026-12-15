// The reader: the only code that touches a firstmate home. It reads and never writes.
// The `Fs` it takes has no write method, so a write is not expressible here.
// The declared record paths, relative to a home:
//   data/secondmates.md
//   state/<id>.meta  state/<id>.status  state/<id>.busy-state  state/<id>.inbox.attention
//   state/<id>.inbox/*.msg  state/<id>.inbox/handled/*.msg
import { execFile } from 'node:child_process'
import { readFile, readdir } from 'node:fs/promises'
import { parseSecondmates } from './parse.js'
import type { CrewInput, HomeRecords, Route } from './types.js'

export interface Fs {
  read(path: string): Promise<string>
  list(dir: string): Promise<string[]> // names of the regular files in a directory
}
export const nodeFs: Fs = {
  read: (p) => readFile(p, 'utf8'),
  list: async (d) => (await readdir(d, { withFileTypes: true })).filter((e) => e.isFile()).map((e) => e.name),
}

// Names of the live windows (`session:window`), or null when unknown. Null means no agent counts as gone.
export type Windows = () => Promise<string[] | null>
// A fixed argv and no shell. The window list is how a gone agent is told from a live one.
export const tmuxWindows: Windows = () =>
  new Promise((resolve) =>
    execFile('tmux', ['list-windows', '-a', '-F', '#{session_name}:#{window_name}'], { timeout: 1500 }, (err, out) => resolve(err ? null : out.split('\n').filter(Boolean))),
  )

const META = '.meta'
const STATUS = '.status'
const BUSY = '.busy-state'
const ATTENTION = '.inbox.attention'
const MSG = '.msg'

export interface ReadResult {
  files: CrewInput | null // null while nothing can be shown yet
  errors: string[] // the records that could not be read, as `<id>.<suffix>`, sorted
}

const missing = (e: unknown) => (e as NodeJS.ErrnoException)?.code === 'ENOENT'
// A home from a second-mate route must be absolute and free of `..`.
export const safeHome = (p: unknown): p is string => typeof p === 'string' && p.startsWith('/') && !p.split('/').includes('..')

// One reader keeps its caches between polls. Each path keeps its last good text, so an unreadable record shows its last known state
// and is reported instead of being dropped. A record that is simply not there is not an error.
export function createReader(fs: Fs, windows: Windows) {
  const last = new Map<string, string>()
  const lists = new Map<string, string[]>()
  const once = new Map<string, string>() // inbox messages never change, so one read each
  let routes: Route[] | null = null
  let errors = new Set<string>()
  const fail = (path: string) => void errors.add(path.split('/').pop()!)

  // `fresh`: the record is deleted on purpose (a retired agent's busy-state, a permission marker), so a missing file clears the
  // last text. `dropOnFail`: a failed read clears it too, because a stale permission marker misleads more than a missed one.
  async function text(path: string, fresh = false, dropOnFail = false): Promise<string | undefined> {
    try {
      const t = await fs.read(path)
      last.set(path, t)
      return t
    } catch (e) {
      if (!missing(e)) fail(path)
      if ((fresh && missing(e)) || (dropOnFail && !missing(e))) last.delete(path)
      return last.get(path)
    }
  }
  async function names(dir: string, suffix: string): Promise<string[] | null> {
    try {
      const l = (await fs.list(dir)).filter((n) => n.endsWith(suffix))
      lists.set(dir, l)
      return l
    } catch (e) {
      // A missing inbox is normal. Only a failing read of a directory that exists is an error.
      if (!missing(e)) fail(dir)
      return lists.get(dir) ?? null
    }
  }
  async function message(path: string) {
    const hit = once.get(path)
    if (hit !== undefined) return hit
    const t = await text(path)
    if (t !== undefined) once.set(path, t)
    return t
  }

  async function readInbox(state: string, id: string) {
    const inbox: Record<string, string> = {}
    for (const sub of ['', '/handled']) {
      const dir = `${state}/${id}.inbox${sub}`
      for (const name of (await names(dir, MSG)) ?? []) {
        const t = await message(`${dir}/${name}`)
        if (t !== undefined) inbox[sub ? 'handled/' + name : name] = t
      }
    }
    return inbox
  }

  async function readHome(root: string, only?: Set<string>): Promise<HomeRecords | null> {
    const state = root + '/state'
    const listed = await names(state, META)
    if (!listed) return null
    let ids = listed.map((n) => n.slice(0, -META.length))
    if (only) ids = ids.filter((id) => only.has(id))
    const out: HomeRecords = { meta: Object.create(null), status: Object.create(null), busy: Object.create(null), attention: Object.create(null), inbox: Object.create(null) }
    await Promise.all(
      ids.map(async (id) => {
        out.meta[id] = (await text(`${state}/${id}${META}`)) ?? ''
        out.status[id] = (await text(`${state}/${id}${STATUS}`)) ?? ''
        out.busy[id] = (await text(`${state}/${id}${BUSY}`, true)) ?? ''
        out.attention[id] = (await text(`${state}/${id}${ATTENTION}`, true, true)) ?? ''
        out.inbox[id] = await readInbox(state, id)
      }),
    )
    return out
  }

  // `root` is the main firstmate home. Its `data/secondmates.md` names the deck homes.
  return async function read(root: string): Promise<ReadResult> {
    errors = new Set()
    const done = (files: CrewInput | null | void): ReadResult => ({ files: files ?? null, errors: [...errors].sort() })
    if (!safeHome(root)) return done(fail('home'))
    const secondmates = await text(root + '/data/secondmates.md')
    // The list is required: without it there is no crew to show, so a missing file is reported like a failed one.
    if (secondmates === undefined) return done(fail('secondmates.md'))
    // A list whose `- ` lines all fail to parse keeps the last good list.
    const parsed = parseSecondmates(secondmates)
    routes = parsed.length === 0 && /^- /m.test(secondmates) && routes ? routes : parsed
    const main = await readHome(root, new Set(routes.map((r) => r.id)))
    if (!main) return done(null)
    main.busy.firstmate = (await text(`${root}/state/firstmate${BUSY}`, true)) ?? ''
    const homes: Record<string, HomeRecords> = Object.create(null)
    homes.firstmate = main
    await Promise.all(
      routes
        .filter((r) => !r.remote && safeHome(r.home))
        .map(async (r) => {
          const h = await readHome(r.home)
          if (h) homes[r.id] = h
        }),
    )
    return done({ secondmates, windows: await windows(), homes })
  }
}
