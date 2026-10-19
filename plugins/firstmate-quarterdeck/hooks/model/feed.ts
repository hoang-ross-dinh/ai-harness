// quarterdeck feed: the only module that knows the firstmate record formats.
// Pure functions: file text in, plain objects out. No I/O, no mods API.
import type { Attention, BusyRecord, Crew, Deck, HomeRecords, InboxMessage, Kind, Message, RawRecords, Role, Route, Station, StatusLine } from '../types.js'

const KEY = 'firstmate'
const roleOfKind = (kind: Kind): Role => (kind === 'secondmate' ? 'sm' : 'w')

// `- <id> - <summary> (home: <path>; scope: ...; projects: ...; added YYYY-MM-DD)`
// A remote route has `host: ...; root: ...;` before `home:`.
export function parseSecondmates(text: unknown): Route[] {
  const out: Route[] = []
  for (const line of String(text ?? '').split('\n')) {
    const m = /^- ([A-Za-z0-9._-]+) - (.+?) \(((?:host|home): .*)\)\s*$/.exec(line)
    if (!m) continue
    const fields: Record<string, string> = {}
    for (const part of m[3]!.split(';')) {
      const f = /^\s*([a-z]+):\s*(.*?)\s*$/.exec(part)
      if (f) fields[f[1]!] = f[2]!
    }
    if (!fields.home) continue
    out.push({ id: m[1]!, summary: m[2]!, home: fields.home, remote: 'host' in fields })
  }
  return out
}

// `key=value` lines of a `state/<id>.meta` file.
export function parseMeta(text: unknown): Record<string, string> {
  const meta: Record<string, string> = {}
  for (const line of String(text ?? '').split('\n')) {
    const i = line.indexOf('=')
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return meta
}

// `<state> [corr=<16 hex>] [key=slug] [at=epoch]: <text>`; null when the line does not match.
// A key may also open the text: `needs-decision: [key=slug] note`. A key before the colon wins.
export function parseStatusLine(line: unknown): StatusLine | null {
  const m = /^([a-z-]+)((?:\s+(?:\[[^\]]*\]|corr=[A-Fa-f0-9]{16}))*):\s*(.*)$/.exec(String(line ?? '').trim())
  if (!m) return null
  const tags: Record<string, string> = {}
  for (const t of m[2]!.matchAll(/\[([a-z]+)=([^\]]*)\]/g)) tags[t[1]!] = t[2]!
  let text = m[3]!
  if (!tags.key) {
    const head = /^\[key=([^\]]*)\]\s*(.*)$/.exec(text)
    if (head) {
      tags.key = head[1]!
      text = head[2]!
    }
  }
  const at = Number(tags.at)
  return { state: m[1]!, key: tags.key || null, at: Number.isFinite(at) && tags.at ? at * 1000 : null, text }
}

// `schema=fm-task-inbox.v1`, `at=<ISO time>`, `--`, then the body; null without the `--` line.
export function parseInboxMessage(text: unknown): InboxMessage | null {
  const lines = String(text ?? '').split('\n')
  const cut = lines.indexOf('--')
  if (cut < 0) return null
  const head = parseMeta(lines.slice(0, cut).join('\n'))
  const at = Date.parse(head.at ?? '')
  const body = lines.slice(cut + 1).join('\n').trim()
  return { schema: head.schema ?? '', at: Number.isNaN(at) ? null : at, body, firstLine: body.split('\n')[0]! }
}

export function shortName(id: string) {
  return id.length > 16 ? id.slice(0, 15) + '…' : id
}

// ageMs -> `now`, `Nm`, `Nh` or `Nd`
export function ageText(ageMs: number) {
  if (!Number.isFinite(ageMs)) return ''
  const min = Math.floor(Math.max(0, ageMs) / 60000)
  if (min < 1) return 'now'
  if (min < 60) return min + 'm'
  if (min < 1440) return Math.floor(min / 60) + 'h'
  return Math.floor(min / 1440) + 'd'
}

// The activity of one agent from its `state/<id>.busy-state` record (one line, written by firstmate):
//   v1 gen=<token> seq=<n> state=busy|idle|unknown source=<token> event=<token> ts=<epoch>
// Returns 'busy', 'idle' or 'ended' (event=session-end), or null: the status-log fallback applies. The null cases mirror
// firstmate's own reader (`fm_busy_record_read` in bin/fm-busy-lib.sh), which calls them unknown: a record that is not
// exactly one line, does not start with `v1`, has a field it does not know, a token with a character outside
// [A-Za-z0-9._-], a `seq` or `ts` that is not a number, a `state` that is not busy, idle or unknown, or a `gen` that is not
// the armed one (`armed`, the `busy_gen` of the agent's meta; with none given the gen is not checked). A state of
// `unknown` is null too. The mod does not check the source against the harness table, and it writes nothing.
export function parseBusyState(text: unknown, armed?: string): 'busy' | 'idle' | 'ended' | null {
  const r = parseBusyRecord(text, armed)
  if (!r) return null
  if (r.event === 'session-end') return 'ended'
  return r.state === 'busy' || r.state === 'idle' ? r.state : null
}

// The fields of a valid busy-state record ({ state, event, ts in ms }, state may be `unknown`), or null. The rules of
// parseBusyState above decide validity.
export function parseBusyRecord(text: unknown, armed?: string): BusyRecord | null {
  const lines = String(text ?? '').split('\n')
  if (lines.at(-1) === '') lines.pop() // the one newline that ends the line
  if (lines.length !== 1) return null
  const [ver, ...fields] = lines[0]!.trim().split(/\s+/)
  if (ver !== 'v1') return null
  const f: Record<string, string> = {}
  for (const p of fields) {
    const k = p.indexOf('=')
    if (k < 1 || !['gen', 'seq', 'state', 'source', 'event', 'ts'].includes(p.slice(0, k))) return null
    f[p.slice(0, k)] = p.slice(k + 1)
  }
  const token = (v?: string) => /^[A-Za-z0-9._-]+$/.test(v ?? '')
  if (!token(f.gen) || !token(f.source) || !token(f.event) || !/^\d+$/.test(f.seq ?? '') || !/^\d+$/.test(f.ts ?? '')) return null
  if (!['busy', 'idle', 'unknown'].includes(f.state ?? '')) return null
  if (armed && f.gen !== armed) return null // a record of another incarnation
  if (!Number.isSafeInteger(Number(f.ts) * 1000)) return null
  return { state: f.state as BusyRecord['state'], event: f.event!, ts: Number(f.ts) * 1000 }
}

// The permission marker of one agent, `state/<id>.inbox.attention`, written by scripts/attention.sh:
// `at=<epoch>`, `session=<id>`, `message=<one line>`. Returns { at in ms, message }, or null without a numeric `at`.
export function parseAttention(text: unknown): Attention | null {
  const m = parseMeta(text)
  if (!/^\d+$/.test(m.at ?? '') || !Number.isSafeInteger(Number(m.at) * 1000)) return null
  // The row reads `permission: Bash`, or `permission` when the message says no more: the usual lead of the message
  // (`Claude needs your permission`, as the live Claude Code sends it) and the script's own default are dropped.
  const message = (m.message ?? '').slice(0, 200).replace(/^Claude needs your permission( to use )?/, '').trim()
  return { at: Number(m.at) * 1000, message: message === 'permission needed' ? '' : message }
}

// The status log of one agent, oldest first. It is a sparse event log, not the current state, so it gives only what
// the log itself can say: the open decisions (a question for the captain), and the activity as a fallback when the agent
// has no busy-state record. `blocked` is work for the firstmate, not a question for the captain, and opens nothing.
// A `done`, `failed` or `cancelled` line closes every open key of the agent.
function readStatus(text: unknown) {
  const lines = String(text ?? '').split('\n').map(parseStatusLine).filter((l): l is StatusLine => l !== null)
  const open = new Set<string>()
  for (const l of lines) {
    // firstmate gives a keyless decision the key `default`, and a keyless `resolved` closes only that key
    if (l.state === 'needs-decision') open.add(l.key ?? 'default')
    else if (l.state === 'resolved') open.delete(l.key ?? 'default')
    else if (['done', 'failed', 'cancelled'].includes(l.state)) open.clear()
  }
  const last = lines[lines.length - 1]
  const activity: 'working' | 'idle' = last && ['working', 'paused', 'resolved'].includes(last.state) ? 'working' : 'idle'
  return { lines, open: open.size > 0, activity, last }
}

// The time of the newest message that touches a deck, or null. `messages` is newest first.
function deckLastAt(deck: Deck, messages: Message[]): number | null {
  const ids = new Set([deck.mate.id, ...deck.workers.map((w) => w.id)])
  return messages.find((m) => ids.has(m.from) || ids.has(m.to))?.at ?? null
}

// The firstmate station: working while its newest message (messages is newest first) is under 2 minutes old.
// WHERE a `state/firstmate.busy-state` record exists, it gives the state like the other agents (busy is working, idle is
// idle). Without a usable record the message recency decides.
export function firstmateOf(messages: Message[], now: number, busyText?: unknown): Station {
  const newest = messages[0]
  const busy = parseBusyState(busyText)
  return {
    id: KEY,
    name: KEY,
    state: busy === 'busy' ? 'working' : busy === 'idle' ? 'idle' : newest && now - newest.at < 120000 ? 'working' : 'idle',
    age: newest ? ageText(now - newest.at) : '',
    last: newest?.text ?? '',
  }
}

// The order of the workers of a deck: oldest dispatch first, then by id. The key order of `meta` is the order in which the
// reader finished its reads, so it changes between polls and must not decide where a worker is drawn. The dispatch time is
// the epoch in the `spawn_gen` field of the meta (`s<epoch>.<pid>.<n>`). A worker with no usable time comes after those
// with one. The decks keep the order of the second-mate list, which is a file and does not change between polls.
const spawnEpoch = (text: unknown) => {
  const m = /^s(\d+)/.exec(parseMeta(text).spawn_gen ?? '')
  return m ? Number(m[1]) : Infinity
}
const byDispatch = (meta: Record<string, string>) => (a: string, b: string) => {
  const [x, y] = [spawnEpoch(meta[a]), spawnEpoch(meta[b])]
  return x === y ? (a < b ? -1 : a > b ? 1 : 0) : x < y ? -1 : 1
}

// files: { secondmates: text, windows: string[] | null,
//          homes: { [homeId]: { meta: {id: text}, status: {id: text}, busy: {id: text}, attention: {id: text}, inbox: {id: {file: text}} } } }
// homeId is 'firstmate' for the main home and the second mate's id for its home.
// inbox[id] holds both `*.msg` and `handled/*.msg` (an acknowledged steer moves to handled/ within seconds).
// Sequence numbers are never reused, so a file keeps its message id when it moves into handled/.
// windows is null (not []) when the tmux window list is unknown.
// Returns { firstmate, decks: [{ mate, workers, lastAt }], messages } with the newest message first.
export function buildCrew(files: Partial<RawRecords> = {}, now = Date.now()): Crew {
  const windows = files.windows ? new Set(files.windows) : null
  const messages: Message[] = []

  const station = (homeId: string, id: string, kind: Kind): Station => {
    const home: Partial<HomeRecords> = files.homes?.[homeId] ?? {}
    const st = readStatus(home.status?.[id])
    const meta = parseMeta(home.meta?.[id])
    // One mark, in this order: stopped, then waiting (an open decision), then working, then idle.
    // Activity comes from the busy-state record, and from the status log only when there is none.
    const busy = parseBusyState(home.busy?.[id], meta.busy_gen)
    // A permission prompt leaves no firstmate record, so scripts/attention.sh writes a marker. It counts only when it is
    // not older than the last activity of the agent (the newest of the busy-state record and the status log).
    const marker = parseAttention(home.attention?.[id])
    // The newest time over all status lines counts, and an agent whose last line is done, failed or cancelled asks nothing.
    const activeAt = Math.max(parseBusyRecord(home.busy?.[id], meta.busy_gen)?.ts ?? 0, ...st.lines.map((l) => l.at ?? 0))
    const permission = marker && marker.at >= activeAt && !['done', 'failed', 'cancelled'].includes(st.last?.state ?? '') ? marker : null
    const gone = busy === 'ended' || (windows && meta.window && !windows.has(meta.window))
    const activity = busy === 'busy' ? 'working' : busy === 'idle' ? 'idle' : st.activity
    const state = gone ? 'stopped' : st.open || permission ? 'waiting' : activity
    const parent = homeId
    const role = roleOfKind(kind)
    const parentRole = homeId === KEY ? 'fm' : 'sm'
    st.lines.forEach((l, i) => {
      if (l.at !== null) messages.push({ id: `${homeId}/${id}/status/${i}/${l.at}/${l.state}/${l.key ?? ''}`, at: l.at, from: id, to: parent, fromRole: role, toRole: parentRole, dir: 'up', text: l.text })
    })
    const ids = new Set<string>()
    for (const [file, text] of Object.entries(home.inbox?.[id] ?? {})) {
      const base = file.replace(/^handled\//, '') // a steer keeps its id when it moves into handled/
      if (ids.has(base)) continue
      ids.add(base)
      const m = parseInboxMessage(text)
      if (m && m.at !== null) messages.push({ id: `${homeId}/${id}/inbox/${base}`, at: m.at, from: parent, to: id, fromRole: parentRole, toRole: role, dir: 'down', text: m.firstLine })
    }
    const asking = state === 'waiting' && !st.open // a prompt, not a decision: the row says so
    return {
      id,
      kind,
      name: shortName(id),
      state,
      open: st.open,
      reason: state !== 'waiting' ? null : asking ? 'permission' : 'decision',
      age: asking ? ageText(now - permission!.at) : st.last?.at != null ? ageText(now - st.last.at) : '',
      last: asking ? 'permission' + (permission!.message ? ': ' + permission!.message : '') : st.last?.text ?? '',
    }
  }

  const decks: Deck[] = []
  for (const route of parseSecondmates(files.secondmates)) {
    if (route.remote) {
      decks.push({ mate: { id: route.id, kind: 'secondmate', name: shortName(route.id), state: 'idle', age: '', last: 'remote, not shown' }, workers: [], remote: true })
      continue
    }
    const mate = station(KEY, route.id, 'secondmate')
    const wHome: Partial<HomeRecords> = files.homes?.[route.id] ?? {}
    const workers = Object.keys(wHome.meta ?? {})
      .filter((id) => ['ship', 'scout'].includes(parseMeta(wHome.meta?.[id]).kind ?? ''))
      .sort(byDispatch(wHome.meta ?? {}))
      .map((id) => station(route.id, id, parseMeta(wHome.meta?.[id]).kind as Kind))
    decks.push({ mate, workers })
  }

  messages.sort((a, b) => b.at - a.at)
  for (const d of decks) d.lastAt = deckLastAt(d, messages)
  const firstmate = firstmateOf(messages, now, files.homes?.[KEY]?.busy?.[KEY])
  return { firstmate, decks, messages }
}

// prev and next are buildCrew results; prev is null on the first poll.
// Returns the new flights (none on the first poll) and the 5 newest log rows.
// Only a message under 30 s old flies, so a new agent's old history never bursts. It still shows in the log.
// The caller keeps the last known crew and never passes a failed or empty read as `next`.
export function diffMessages(prev: Crew | null, next: Crew, now = Date.now()): { flights: Message[]; log: Message[] } {
  const seen = new Set((prev?.messages ?? []).map((m) => m.id))
  const flights = prev ? next.messages.filter((m) => !seen.has(m.id) && now - m.at < 30000) : []
  return { flights, log: next.messages.slice(0, 5) }
}
