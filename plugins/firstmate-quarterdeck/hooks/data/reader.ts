// @ts-nocheck
// quarterdeck reader: reads the firstmate records and the tmux window list, read only.
// It takes `$` and uses only $.fs.exists, $.fs.read, $.fs.list and $.process.run (a fixed argv, no shell).
// readFiles returns the `files` input of feed.buildCrew, or null when the second-mate list was never readable.
import { parseSecondmates } from '../model/feed.js'

const TMUX_TIMEOUT_MS = 1500
const TMUX = ['tmux', 'list-windows', '-a', '-F', '#{session_name}:#{window_name}']

// A cache keeps each path's last good answer, so a file that is missing, unreadable or unlistable
// shows its last known state. `once` holds immutable files (inbox messages), read one time.
// `routes` holds the last parsed second-mate list.
export function createCache() {
  return { last: new Map(), once: new Map(), routes: null }
}

// `fresh` is for a record that firstmate deletes on purpose (a retired agent's busy-state): a file that is not there reads
// as missing, and the last text is dropped. Only a read that fails keeps the last text, except for the permission marker (`dropOnFail`): a marker is deleted by a hook, and a stale yellow `◆` is worse than a missed one.
async function text($, cache, path, fresh = false, dropOnFail = false) {
  try {
    if (!(await $.fs.exists(path))) {
      if (fresh) cache.last.delete(path)
      return fresh ? undefined : cache.last.get(path)
    }
    const t = await $.fs.read(path)
    cache.last.set(path, t)
    return t
  } catch {
    if (dropOnFail) cache.last.delete(path)
    return dropOnFail ? undefined : cache.last.get(path)
  }
}

async function names($, cache, dir, suffix) {
  try {
    const list = (await $.fs.list(dir)).filter((e) => e.kind === 'file' && e.name.endsWith(suffix)).map((e) => e.name)
    cache.last.set('ls:' + dir, list)
    return list
  } catch {
    return cache.last.get('ls:' + dir) ?? null
  }
}

async function message($, cache, path) {
  if (cache.once.has(path)) return cache.once.get(path)
  const t = await text($, cache, path)
  if (t !== undefined) cache.once.set(path, t)
  return t
}

async function readInbox($, cache, state, id) {
  const inbox = {}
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
async function readHome($, cache, root, only) {
  const state = root + '/state'
  const listed = await names($, cache, state, '.meta')
  if (!listed) return null
  let ids = listed.map((n) => n.slice(0, -5))
  if (only) ids = ids.filter((id) => only.has(id))
  // null-prototype maps: an id like `__proto__` is a plain key
  const out = { meta: Object.create(null), status: Object.create(null), busy: Object.create(null), attention: Object.create(null), inbox: Object.create(null) }
  await Promise.all(
    ids.map(async (id) => {
      out.meta[id] = (await text($, cache, `${state}/${id}.meta`)) ?? ''
      out.status[id] = (await text($, cache, `${state}/${id}.status`)) ?? ''
      out.busy[id] = (await text($, cache, `${state}/${id}.busy-state`, true)) ?? ''
      out.attention[id] = (await text($, cache, `${state}/${id}.inbox.attention`, true, true)) ?? ''
      out.inbox[id] = await readInbox($, cache, state, id)
    }),
  )
  return out
}

async function readWindows($) {
  try {
    const r = await $.process.run(TMUX, { timeoutMs: TMUX_TIMEOUT_MS })
    return r.exitCode === 0 ? r.stdout.split('\n').filter(Boolean) : null
  } catch {
    return null
  }
}

// A route home must be an absolute path without a `..` segment.
export const safeHome = (p) => typeof p === 'string' && p.startsWith('/') && !p.split('/').includes('..')

// The second-mate list: a file with `- ` lines that all fail to parse keeps the last good list.
function routesOf(cache, text) {
  const parsed = parseSecondmates(text)
  if (parsed.length === 0 && /^- /m.test(text) && cache.routes) return cache.routes
  cache.routes = parsed
  return parsed
}

// A home with no `data/secondmates.md` is a second mate home: it shows its own records, as one deck named after the
// directory, with the agents of its own `state/` as the workers. The firstmate row has no records of its own there.
async function readSelf($, cache, root) {
  const home = await readHome($, cache, root)
  if (!home) return null
  const name = root.split('/').filter(Boolean).pop()?.replace(/[^A-Za-z0-9._-]/g, '-') || 'home'
  const none = { meta: Object.create(null), status: Object.create(null), busy: Object.create(null), attention: Object.create(null), inbox: Object.create(null) }
  const homes = Object.create(null)
  homes.firstmate = none
  homes[name] = home
  return { secondmates: `- ${name} - this home (home: ${root}; scope: here; projects: none; added 1970-01-01)\n`, windows: await readWindows($), homes }
}

// Returns null when nothing can be shown yet: the root is unsafe, the list was never readable,
// or the main home cannot be listed.
export async function readFiles($, cache, root) {
  if (!safeHome(root)) return null
  const secondmates = await text($, cache, root + '/data/secondmates.md')
  if (secondmates === undefined) return readSelf($, cache, root)
  const routes = routesOf(cache, secondmates)
  const main = await readHome($, cache, root, new Set(routes.map((r) => r.id)))
  if (!main) return null
  const homes = Object.create(null)
  homes.firstmate = main
  main.busy.firstmate = (await text($, cache, root + '/state/firstmate.busy-state', true)) ?? '' // the firstmate's own record, if it has one
  await Promise.all(
    routes.filter((r) => !r.remote && safeHome(r.home)).map(async (r) => {
      homes[r.id] = (await readHome($, cache, r.home)) ?? { meta: {}, status: {}, busy: {}, attention: {}, inbox: {} }
    }),
  )
  return { secondmates, windows: await readWindows($), homes }
}
