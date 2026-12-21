// The reader: the only code that touches a firstmate home. It reads and never writes.
// It takes its file system and its window list from the screen, so it imports no I/O module and runs in Node, in a browser
// bundle and in the Claude Code mod host alike. The `Fs` it takes has no write method, so a write is not expressible here.
// The declared record paths, relative to a home:
//   data/secondmates.md
//   state/<id>.meta  state/<id>.status  state/<id>.busy-state  state/<id>.inbox.attention
//   state/<id>.inbox/*.msg  state/<id>.inbox/handled/*.msg
// A remote deck is read from its mirror on this machine, `state/remote-crew/<id>/` of the main home. The mirror holds the same records
// under its own `state/`, plus `.source`, `.link`, `windows` and `.omitted`. The reader opens no connection, so the remote host is never asked.
import { checkRoutes, emptyHome, parseSecondmates } from './record-parse.js'
import type { Fs, HomeRecords, ReaderOptions, ReadResult, RemoteRecords, Route, Windows } from './record-types.js'

const META = '.meta'
const STATUS = '.status'
const BUSY = '.busy-state'
const ATTENTION = '.inbox.attention'
const MSG = '.msg'
// The records a mirror may name in `.omitted` (a record that was over the size limit and was not copied), relative to the mirror.
const RECORD = /^state\/[A-Za-z0-9][\w.-]*\.(?:meta|status|busy-state|inbox\.attention)$|^state\/[A-Za-z0-9][\w.-]*\.inbox\/(?:handled\/)?[\w.-]+\.msg$/

const missing = (e: unknown) => (e as { code?: unknown } | null)?.code === 'ENOENT'
// A home from a second-mate route must be absolute and free of `..`.
export const safeHome = (p: unknown): p is string => typeof p === 'string' && p.startsWith('/') && !p.split('/').includes('..')

// A reader on a fixed file system and window list.
export function createReader(fs: Fs, windows: Windows, opts: ReaderOptions = {}) {
  const read = createRecordReader(opts)
  return (root: unknown) => read(root, fs, windows)
}

// One reader keeps its caches between polls. Each path keeps its last good text, so an unreadable record shows its last known state
// and is reported instead of being dropped. A record that is simply not there is not an error.
// Each read takes its own file system and window list, because the Claude Code mod host gives a new `$` to each hook call and
// lets no object keep it.
export function createRecordReader(opts: ReaderOptions = {}) {
  const { mirrors = true, checkIds = true, selfHome = false } = opts
  const last = new Map<string, string>()
  const lists = new Map<string, string[]>()
  const once = new Map<string, string>() // inbox messages never change, so one read each
  let routes: Route[] | null = null

  // `root` is the main firstmate home. Its `data/secondmates.md` names the deck homes. It comes from a setting, so it is checked here.
  // Each call keeps its own file system, window list and errors, so two calls that overlap (the pane starts a new poll when one
  // hangs) never mix them. Only the caches above outlive a call.
  return async function read(root: unknown, fs: Fs, windows: Windows): Promise<ReadResult> {
    const errors = new Set<string>()
    // The records that a mirror says it left out. They are absent from the copy, so a missing file there is not a deletion.
    const omitted = new Set<string>()
    // `name` is the error for a record whose own name says nothing, such as `.link`.
    const fail = (path: string, name?: string) => void errors.add(name ?? path.split('/').pop()!)

    // `fresh`: the record is deleted on purpose (a retired agent's busy-state, a permission marker), so a missing file clears the
    // last text. `dropOnFail`: a failed read clears it too, because a stale permission marker misleads more than a missed one.
    async function text(path: string, fresh = false, dropOnFail = false, name?: string): Promise<string | undefined> {
      if (omitted.has(path)) return last.get(path)
      try {
        const t = await fs.read(path)
        last.set(path, t)
        return t
      } catch (e) {
        if (!missing(e)) fail(path, name)
        if ((fresh && missing(e)) || (dropOnFail && !missing(e))) last.delete(path)
        return last.get(path)
      }
    }
    async function names(dir: string, suffix: string): Promise<string[] | null> {
      try {
        const l = (await fs.list(dir)).filter((n) => n.endsWith(suffix))
        // An omitted record is not in the copy, so the listing misses it. Without it a worker whose meta was omitted would vanish
        // instead of keeping its last state.
        for (const p of omitted) {
          const name = p.slice(dir.length + 1)
          if (p.startsWith(dir + '/') && !name.includes('/') && name.endsWith(suffix) && !l.includes(name)) l.push(name)
        }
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
      const out = emptyHome()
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

    // The mirror of a remote route: its home records, and the records that tell the link and the live windows. Null when the mirror is
    // missing or is not the copy of this route, so nothing in it is believed. A deleted record clears its last text (`fresh`), because
    // a mirror that lost its `.link` or `windows` must not keep looking alive.
    async function readMirror(root: string, r: Route): Promise<{ home: HomeRecords | null; remote: RemoteRecords } | null> {
      const dir = `${root}/state/remote-crew/${r.id}`
      const name = r.id + '.remote-crew'
      const source = await text(dir + '/.source', true, false, name)
      // The copy must say that it was made from this route. A copy of another host or home must not show here.
      if (source === undefined || source.replace(/\n$/, '') !== `${r.id} ${r.host} ${r.home}`) {
        errors.add(name)
        return null
      }
      const link = await text(dir + '/.link', true, false, r.id + '.link')
      const windows = await text(dir + '/windows', true, false, r.id + '.windows')
      const left = await text(dir + '/.omitted', true, false, r.id + '.omitted')
      for (const rec of (left ?? '').split('\n').filter((l) => RECORD.test(l))) {
        omitted.add(`${dir}/${rec}`)
        errors.add(rec.split('/').pop()!)
      }
      return { home: await readHome(dir), remote: { windows: windows === undefined ? null : windows.split('\n').filter(Boolean), link } }
    }

    // A home with no `data/secondmates.md` is a second-mate home: it shows its own records as one deck named after the directory,
    // with the agents of its own `state/` as the workers. The firstmate row has no records of its own there.
    async function readSelf(root: string): Promise<ReadResult['files']> {
      const home = await readHome(root)
      if (!home) return null
      const name = root.split('/').filter(Boolean).pop()?.replace(/[^A-Za-z0-9._-]/g, '-') || 'home'
      const homes: Record<string, HomeRecords> = Object.create(null)
      homes.firstmate = emptyHome()
      homes[name] = home
      return { secondmates: `- ${name} - this home (home: ${root}; scope: here; projects: none; added 1970-01-01)\n`, windows: await windows(), homes }
    }

    const done = (files: ReadResult['files'] | void): ReadResult => ({ files: files ?? null, errors: [...errors].sort() })
    if (!safeHome(root)) return done(fail('home'))
    const secondmates = await text(root + '/data/secondmates.md')
    if (secondmates === undefined) return selfHome ? done(await readSelf(root)) : done(fail('secondmates.md'))
    // A list whose `- ` lines all fail to parse keeps the last good list.
    const parsed = parseSecondmates(secondmates)
    routes = parsed.length === 0 && /^- /m.test(secondmates) && routes ? routes : parsed
    let shown = routes
    if (checkIds) {
      const checked = checkRoutes(routes)
      for (const e of checked.errors) errors.add(e)
      shown = checked.routes
    }
    const main = await readHome(root, new Set(shown.map((r) => r.id)))
    if (!main) return done(null)
    main.busy.firstmate = (await text(`${root}/state/firstmate${BUSY}`, true)) ?? ''
    const homes: Record<string, HomeRecords> = Object.create(null)
    homes.firstmate = main
    const remote: Record<string, RemoteRecords> = Object.create(null)
    await Promise.all(
      shown.map(async (r) => {
        if (r.remote) {
          if (!mirrors) return
          const m = await readMirror(root, r)
          if (m?.home) homes[r.id] = m.home
          if (m) remote[r.id] = m.remote
        } else if (safeHome(r.home)) {
          const h = await readHome(r.home)
          if (h) homes[r.id] = h
        }
      }),
    )
    return done({ secondmates, windows: await windows(), homes, remote })
  }
}
