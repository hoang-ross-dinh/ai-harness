// quarterdeck crew: the view model of the firstmate records (the record formats are model/parse.ts).
// Pure functions: file text in, plain objects out. No I/O, no mods API.
import type { Crew, CrewInput, Deck, HomeRecords, Kind, Message, Role, Station, StatusLine } from '../types.js'
import { BOX_MAX } from './box.js'
import { parseAttention, parseBusyRecord, parseBusyState, parseInboxMessage, parseMeta, parseSecondmates, parseStatusLine } from './parse.js'


const KEY = 'firstmate'
const roleOfKind = (kind: Kind): Role => (kind === 'secondmate' ? 'sm' : 'w')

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

// Lines that the MAIN firstmate writes into a mate's status log (its own bookkeeping, not the mate speaking). The log has no
// author field, so firstmate's own vocabulary tells them apart (writers: bin/fm-captain-hold.sh, bin/fm-send.sh,
// bin/fm-pending-reply-lib.sh, bin/fm-watch.sh and bin/fm-supervise-daemon.sh). A rename there brings the bug back for that
// phrase, which is why tests/main-lines.test.ts pins each one.
const MAIN_KEY = /^(pending-reply-|paused-overdue-)/
export const isMainLine = (l: StatusLine) =>
  l.state === 'captain-held' ||
  (l.state === 'resolved' && /^(answered|pending-reply-resolved):/.test(l.text)) ||
  (['blocked', 'resolved'].includes(l.state) && MAIN_KEY.test(l.key ?? ''))

// The status log of one agent, oldest first. It is a sparse event log, not the current state, so it gives only what
// the log itself can say: the open decisions (a question for the captain), and the activity as a fallback when the agent
// has no busy-state record. `blocked` is work for the firstmate, not a question for the captain, and opens nothing.
// A `done`, `failed` or `cancelled` line closes every open key of the agent.
// A main-written line (isMainLine) still counts for the open decisions, so a `resolved ... answered:` close keeps closing its
// key. It is then dropped: it is no message from the agent, and it is not the agent's last text or activity.
function readStatus(text: unknown) {
  const all = String(text ?? '').split('\n').map(parseStatusLine).filter((l): l is StatusLine => l !== null)
  const open = new Set<string>()
  for (const l of all) {
    // firstmate gives a keyless decision the key `default`, and a keyless `resolved` closes only that key
    if (l.state === 'needs-decision') open.add(l.key ?? 'default')
    else if (l.state === 'resolved') open.delete(l.key ?? 'default')
    else if (['done', 'failed', 'cancelled'].includes(l.state)) open.clear()
  }
  const lines = all.filter((l) => !isMainLine(l))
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
export function buildCrew(files: CrewInput = {}, now = Date.now()): Crew {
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
    // Gone after a last line of done (or ready) is a finished agent, not a crash. Only the last line counts.
    const state = gone ? (['done', 'ready'].includes(st.last?.state ?? '') ? 'finished' : 'stopped') : st.open || permission ? 'waiting' : activity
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
// Returns the new flights (none on the first poll) and the newest log rows (as many as the largest box, BOX_MAX: the pane shows as many as its Box setting holds).
// Only a message under 30 s old flies, so a new agent's old history never bursts. It still shows in the log.
// The caller keeps the last known crew and never passes a failed or empty read as `next`.
export function diffMessages(prev: Crew | null, next: Crew, now = Date.now()): { flights: Message[]; log: Message[] } {
  const seen = new Set((prev?.messages ?? []).map((m) => m.id))
  const flights = prev ? next.messages.filter((m) => !seen.has(m.id) && now - m.at < 30000) : []
  return { flights, log: next.messages.slice(0, BOX_MAX) }
}
