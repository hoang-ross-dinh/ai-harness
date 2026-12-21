// The crew model: the firstmate records in, the view model out. Pure, no I/O.
// The Bridge page and the Quarterdeck pane both build their crew here, so they agree on what each mark means.
import { checkRoutes, parseAttention, parseBusyRecord, parseBusyState, parseInboxMessage, parseLink, parseMeta, parseSecondmates, parseStatusLine } from './record-parse.js'
import type { Crew, CrewInput, CrewOptions, Deck, HomeRecords, Kind, Message, Role, Station, StatusLine } from './record-types.js'

const KEY = 'firstmate'
// The Bridge messages box shows at most this many rows, so its payload carries no more.
export const MESSAGE_CAP = 15
const WORKER_KINDS = ['ship', 'scout', 'worker']

export const shortName = (id: string) => (id.length > 16 ? id.slice(0, 15) + '…' : id)

// Lines that the main firstmate writes into a mate's status log are its own bookkeeping, not the mate speaking.
// The log has no author field, so firstmate's own vocabulary tells them apart (its captain-hold, send, pending-reply, watch and
// supervise scripts write them). When one of those scripts changes a phrase, this list changes with it.
const MAIN_KEY = /^(pending-reply-|paused-overdue-)/
export const isMainLine = (l: StatusLine) =>
  l.state === 'captain-held' ||
  (l.state === 'resolved' && /^(answered|pending-reply-resolved):/.test(l.text)) ||
  (['blocked', 'resolved'].includes(l.state) && MAIN_KEY.test(l.key ?? ''))

// The status log is a sparse event log, not the current state. It gives the open decisions (questions for the captain)
// and, when the agent has no busy-state record, the activity. `blocked` is work for the firstmate and opens nothing.
// A main-written line still closes the keys it answers, then it is dropped: it is not the agent's last text or activity.
function readStatus(text: unknown) {
  const all = String(text ?? '').split('\n').map(parseStatusLine).filter((l): l is StatusLine => l !== null)
  const open = new Set<string>()
  for (const l of all) {
    // A keyless decision has the key `default`, and a keyless `resolved` closes only that key.
    if (l.state === 'needs-decision') open.add(l.key ?? 'default')
    else if (l.state === 'resolved') open.delete(l.key ?? 'default')
    else if (['done', 'failed', 'cancelled'].includes(l.state)) open.clear()
  }
  const lines = all.filter((l) => !isMainLine(l))
  const last = lines.at(-1)
  const activity = last && ['working', 'paused', 'resolved'].includes(last.state) ? 'working' : 'idle'
  return { lines, open: open.size > 0, activity: activity as 'working' | 'idle', last }
}

// The firstmate is working while its newest message (`messages` is newest first) is under 2 minutes old.
// A usable busy-state record overrides that.
export function firstmateOf(messages: Message[], now: number, busyText?: unknown): Station {
  const newest = messages[0]
  const busy = parseBusyState(busyText)
  const recent = newest && now - newest.at < 120000
  return {
    id: KEY,
    name: KEY,
    state: busy === 'busy' ? 'working' : busy === 'idle' ? 'idle' : recent ? 'working' : 'idle',
    reason: null,
    lastAt: newest?.at ?? null,
    last: newest?.text ?? '',
  }
}

// Workers keep a stable order: oldest dispatch first, then by id. The meta map follows read order, which varies between polls.
// The dispatch time is the epoch in `spawn_gen` (`s<epoch>.<pid>.<n>`). A worker without one comes last.
const spawnEpoch = (text: string | undefined) => {
  const m = /^s(\d+)/.exec(parseMeta(text).spawn_gen ?? '')
  return m ? Number(m[1]) : Infinity
}
const byDispatch = (meta: Record<string, string>) => (a: string, b: string) => {
  const [x, y] = [spawnEpoch(meta[a]), spawnEpoch(meta[b])]
  return x === y ? (a < b ? -1 : a > b ? 1 : 0) : x < y ? -1 : 1
}

// `homes` is keyed by 'firstmate' for the main home and by the second mate's id for its deck.
// `inbox[id]` holds `*.msg` and `handled/*.msg`: an acknowledged steer moves to handled/ and keeps its number.
// `windows` is null (not []) when the window list is unknown, so no agent counts as gone then.
// A remote deck has its own window list (`remote[id].windows`, from its mirror), because its windows are on another host. Its mate
// has none: the main home holds `window=remote:<id>` for it, which is never a local window.
// WHERE `remoteDecks` is false, a remote deck is an idle mate with no workers, and its records give no messages.
export function buildCrew(files: CrewInput, now: number, opts: CrewOptions = {}): Crew {
  const { workerKinds = WORKER_KINDS, remoteDecks = true, checkIds = true, messageCap = MESSAGE_CAP } = opts
  const windows = files.windows ? new Set(files.windows) : null
  const messages: Message[] = []

  const station = (homeId: string, id: string, kind: Kind, windows: Set<string> | null): Station => {
    const home: Partial<HomeRecords> = files.homes?.[homeId] ?? {}
    const st = readStatus(home.status?.[id])
    const meta = parseMeta(home.meta?.[id])
    // One mark, in this order: stopped, waiting, working, idle. The busy-state record gives the activity, the status log
    // only when there is none.
    const busy = parseBusyState(home.busy?.[id], meta.busy_gen)
    // A permission prompt leaves no firstmate record, so a hook writes a marker. It counts only when it is not older than the
    // agent's last activity (the newest of the busy-state record and the status lines), and not after a final line.
    const marker = parseAttention(home.attention?.[id])
    const activeAt = Math.max(parseBusyRecord(home.busy?.[id], meta.busy_gen)?.ts ?? 0, ...st.lines.map((l) => l.at ?? 0))
    const permission = marker && marker.at >= activeAt && !['done', 'failed', 'cancelled'].includes(st.last?.state ?? '') ? marker : null
    const gone = busy === 'ended' || (windows && meta.window && !windows.has(meta.window))
    const activity = busy === 'busy' ? 'working' : busy === 'idle' ? 'idle' : st.activity
    // Gone after a last line of done or ready is a finished agent, not a crash. Only the last line counts.
    const state = gone ? (['done', 'ready'].includes(st.last?.state ?? '') ? 'finished' : 'stopped') : st.open || permission ? 'waiting' : activity
    const role: Role = kind === 'secondmate' ? 'sm' : 'w'
    const parentRole: Role = homeId === KEY ? 'fm' : 'sm'
    st.lines.forEach((l, i) => {
      if (l.at !== null) messages.push({ id: `${homeId}/${id}/status/${i}/${l.at}/${l.state}/${l.key ?? ''}`, at: l.at, from: id, to: homeId, fromRole: role, toRole: parentRole, dir: 'up', text: l.text })
    })
    const seen = new Set<string>()
    for (const [file, text] of Object.entries(home.inbox?.[id] ?? {})) {
      const base = file.replace(/^handled\//, '')
      if (seen.has(base)) continue
      seen.add(base)
      const m = parseInboxMessage(text)
      if (m && m.at !== null) messages.push({ id: `${homeId}/${id}/inbox/${base}`, at: m.at, from: homeId, to: id, fromRole: parentRole, toRole: role, dir: 'down', text: m.firstLine })
    }
    const asking = state === 'waiting' && !st.open
    return {
      id,
      kind,
      name: shortName(id),
      state,
      reason: state !== 'waiting' ? null : asking ? 'permission' : 'decision',
      lastAt: asking ? permission!.at : (st.last?.at ?? null),
      last: asking ? 'permission' + (permission!.message ? ': ' + permission!.message : '') : (st.last?.text ?? ''),
    }
  }

  const decks: Deck[] = []
  const parsed = parseSecondmates(files.secondmates)
  for (const route of checkIds ? checkRoutes(parsed).routes : parsed) {
    if (route.remote && !remoteDecks) {
      const mate: Station = { id: route.id, kind: 'secondmate', name: shortName(route.id), state: 'idle', reason: null, lastAt: null, last: '' }
      decks.push({ mate, workers: [], lastAt: null, remote: true })
      continue
    }
    const mirror = route.remote ? (files.remote?.[route.id] ?? null) : null
    // A mirror with no window list judges no worker gone, like an unknown local list.
    const deckWindows = route.remote ? (mirror?.windows ? new Set(mirror.windows) : null) : windows
    const mate = station(KEY, route.id, 'secondmate', route.remote ? null : windows)
    if (route.remote) mate.host = route.host ?? ''
    const meta = files.homes?.[route.id]?.meta ?? {}
    const workers = Object.keys(meta)
      .filter((id) => workerKinds.includes(parseMeta(meta[id]).kind ?? ''))
      .sort(byDispatch(meta))
      .map((id) => station(route.id, id, 'worker', deckWindows))
    decks.push(route.remote ? { mate, workers, lastAt: null, remote: true, link: parseLink(mirror?.link, now) } : { mate, workers, lastAt: null })
  }

  messages.sort((a, b) => b.at - a.at)
  for (const d of decks) {
    const ids = new Set([d.mate.id, ...d.workers.map((w) => w.id)])
    d.lastAt = messages.find((m) => ids.has(m.from) || ids.has(m.to))?.at ?? null
  }
  return { firstmate: firstmateOf(messages, now, files.homes?.[KEY]?.busy?.[KEY]), decks, messages: messages.slice(0, messageCap) }
}
