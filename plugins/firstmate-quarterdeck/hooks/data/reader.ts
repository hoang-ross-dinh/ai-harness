// quarterdeck reader: reads the firstmate records and the tmux window list, read only.
// It takes `$` and uses only $.fs.exists, $.fs.read, $.fs.list and $.process.run (a fixed argv, no shell).
// readFiles returns the `files` input of feed.buildCrew, or null when the second-mate list was never readable.
import type { HomeRecords, RawRecords, ReaderHost, Route } from '../types.js'
import { parseSecondmates } from '../model/parse.js'

const TMUX_TIMEOUT_MS = 1500
const META = '.meta' // the files of `state/`, one per agent id
const STATUS = '.status'
const BUSY = '.busy-state'
const ATTENTION = '.inbox.attention'
const TMUX = ['tmux', 'list-windows', '-a', '-F', '#{session_name}:#{window_name}']

// A home with no records. Null-prototype maps: an id like `__proto__` is a plain key.
export function emptyHome(): HomeRecords {
  return { meta: Object.create(null), status: Object.create(null), busy: Object.create(null), attention: Object.create(null), inbox: Object.create(null) }
}

// A cache keeps each path's last good answer, so a file that is missing, unreadable or unlistable
// shows its last known state. `once` holds immutable files (inbox messages), read one time.
// `routes` holds the last parsed second-mate list.
export interface Cache {
  last: Map<string, string | string[]> // file text by path, and the listing of a directory under `ls:<dir>`
  once: Map<string, string>
  routes: Route[] | null
}
export function createCache(): Cache {
  return { last: new Map(), once: new Map(), routes: null }
}

// `fresh` is for a record that firstmate deletes on purpose (a retired agent's busy-state): a file that is not there reads
// as missing, and the last text is dropped. Only a read that fails keeps the last text, except for the permission marker (`dropOnFail`): a marker is deleted by a hook, and a stale yellow `◆` is worse than a missed one.
async function text($: ReaderHost, cache: Cache, path: string, fresh = false, dropOnFail = false): Promise<string | undefined> {
  try {
    if (!(await $.fs.exists(path))) {
      if (fresh) cache.last.delete(path)
      return fresh ? undefined : (cache.last.get(path) as string | undefined)
    }
    const t = await $.fs.read(path)
    cache.last.set(path, t)
    return t
  } catch {
    if (dropOnFail) cache.last.delete(path)
    return dropOnFail ? undefined : (cache.last.get(path) as string | undefined)
  }
}

async function names($: ReaderHost, cache: Cache, dir: string, suffix: string): Promise<string[] | null> {
  try {
    const list = (await $.fs.list(dir)).filter((e) => e.kind === 'file' && e.name.endsWith(suffix)).map((e) => e.name)
    cache.last.set('ls:' + dir, list)
    return list
  } catch {
    return (cache.last.get('ls:' + dir) as string[] | undefined) ?? null
  }
}

async function message($: ReaderHost, cache: Cache, path: string): Promise<string | undefined> {
  if (cache.once.has(path)) return cache.once.get(path)
  const t = await text($, cache, path)
  if (t !== undefined) cache.once.set(path, t)
  return t
}

async function readInbox($: ReaderHost, cache: Cache, state: string, id: string) {
  const inbox: Record<string, string> = {}
  for (const sub of ['', '/handled']) {
    const dir = `${state}/${id}.inbox${sub}`
    for (const name of (await names($, cache, dir, '.msg')) ?? []) {
      const t = await message($, cache, `${dir}/${name}`)
      if (t !== undefined) inbox[sub ? 'handled/' + name : name] = t
    }
  }
  return inbox
}

// One home: meta, status, busy-state and permission marker per id, and the inbox of every id (`*.msg` and `handled/*.msg`).
async function readHome($: ReaderHost, cache: Cache, root: string, only?: Set<string>): Promise<HomeRecords | null> {
  const state = root + '/state'
  const listed = await names($, cache, state, META)
  if (!listed) return null
  let ids = listed.map((n) => n.slice(0, -META.length))
  if (only) ids = ids.filter((id) => only.has(id))
  const out = emptyHome()
  await Promise.all(
    ids.map(async (id) => {
      out.meta[id] = (await text($, cache, `${state}/${id}${META}`)) ?? ''
      out.status[id] = (await text($, cache, `${state}/${id}${STATUS}`)) ?? ''
      out.busy[id] = (await text($, cache, `${state}/${id}${BUSY}`, true)) ?? ''
      out.attention[id] = (await text($, cache, `${state}/${id}${ATTENTION}`, true, true)) ?? ''
      out.inbox[id] = await readInbox($, cache, state, id)
    }),
  )
  return out
}

async function readWindows($: ReaderHost): Promise<string[] | null> {
  try {
    const r = await $.process.run(TMUX, { timeoutMs: TMUX_TIMEOUT_MS })
    return r.exitCode === 0 ? r.stdout.split('\n').filter(Boolean) : null
  } catch {
    return null
  }
}

// A route home must be an absolute path without a `..` segment.
export const safeHome = (p: unknown): p is string => typeof p === 'string' && p.startsWith('/') && !p.split('/').includes('..')

// The second-mate list: a file with `- ` lines that all fail to parse keeps the last good list.
function routesOf(cache: Cache, text: string) {
  const parsed = parseSecondmates(text)
  if (parsed.length === 0 && /^- /m.test(text) && cache.routes) return cache.routes
  cache.routes = parsed
  return parsed
}

// A home with no `data/secondmates.md` is a second mate home: it shows its own records, as one deck named after the
// directory, with the agents of its own `state/` as the workers. The firstmate row has no records of its own there.
async function readSelf($: ReaderHost, cache: Cache, root: string): Promise<RawRecords | null> {
  const home = await readHome($, cache, root)
  if (!home) return null
  const name = root.split('/').filter(Boolean).pop()?.replace(/[^A-Za-z0-9._-]/g, '-') || 'home'
  const homes: Record<string, HomeRecords> = Object.create(null)
  homes.firstmate = emptyHome()
  homes[name] = home
  return { secondmates: `- ${name} - this home (home: ${root}; scope: here; projects: none; added 1970-01-01)\n`, windows: await readWindows($), homes }
}

// Returns null when nothing can be shown yet: the root is unsafe, the list was never readable,
// or the main home cannot be listed.
export async function readFiles($: ReaderHost, cache: Cache, root: unknown): Promise<RawRecords | null> {
  if (!safeHome(root)) return null
  const secondmates = await text($, cache, root + '/data/secondmates.md')
  if (secondmates === undefined) return readSelf($, cache, root)
  const routes = routesOf(cache, secondmates)
  const main = await readHome($, cache, root, new Set(routes.map((r) => r.id)))
  if (!main) return null
  const homes: Record<string, HomeRecords> = Object.create(null)
  homes.firstmate = main
  main.busy.firstmate = (await text($, cache, root + '/state/firstmate.busy-state', true)) ?? '' // the firstmate's own record, if it has one
  await Promise.all(
    routes.filter((r) => !r.remote && safeHome(r.home)).map(async (r) => {
      homes[r.id] = (await readHome($, cache, r.home)) ?? { meta: {}, status: {}, busy: {}, attention: {}, inbox: {} }
    }),
  )
  return { secondmates, windows: await readWindows($), homes }
}
