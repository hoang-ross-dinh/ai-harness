// quarterdeck feed: the only module that knows the firstmate record formats.
// Pure functions: file text in, plain objects out. No I/O, no mods API.

const KEY = 'firstmate'

// `- <id> - <summary> (home: <path>; scope: ...; projects: ...; added YYYY-MM-DD)`
// A remote route has `host: ...; root: ...;` before `home:`.
export function parseSecondmates(text) {
  const out = []
  for (const line of String(text ?? '').split('\n')) {
    const m = /^- ([A-Za-z0-9._-]+) - (.+?) \(((?:host|home): .*)\)\s*$/.exec(line)
    if (!m) continue
    const fields = {}
    for (const part of m[3].split(';')) {
      const f = /^\s*([a-z]+):\s*(.*?)\s*$/.exec(part)
      if (f) fields[f[1]] = f[2]
    }
    if (!fields.home) continue
    out.push({ id: m[1], summary: m[2], home: fields.home, remote: 'host' in fields })
  }
  return out
}

// `key=value` lines of a `state/<id>.meta` file.
export function parseMeta(text) {
  const meta = {}
  for (const line of String(text ?? '').split('\n')) {
    const i = line.indexOf('=')
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return meta
}

// `<state> [corr=<16 hex>] [key=slug] [at=epoch]: <text>`; null when the line does not match.
// A key may also open the text: `needs-decision: [key=slug] note`. A key before the colon wins.
export function parseStatusLine(line) {
  const m = /^([a-z-]+)((?:\s+(?:\[[^\]]*\]|corr=[A-Fa-f0-9]{16}))*):\s*(.*)$/.exec(String(line ?? '').trim())
  if (!m) return null
  const tags = {}
  for (const t of m[2].matchAll(/\[([a-z]+)=([^\]]*)\]/g)) tags[t[1]] = t[2]
  let text = m[3]
  if (!tags.key) {
    const head = /^\[key=([^\]]*)\]\s*(.*)$/.exec(text)
    if (head) {
      tags.key = head[1]
      text = head[2]
    }
  }
  const at = Number(tags.at)
  return { state: m[1], key: tags.key || null, at: Number.isFinite(at) && tags.at ? at * 1000 : null, text }
}

// `schema=fm-task-inbox.v1`, `at=<ISO time>`, `--`, then the body; null without the `--` line.
export function parseInboxMessage(text) {
  const lines = String(text ?? '').split('\n')
  const cut = lines.indexOf('--')
  if (cut < 0) return null
  const head = parseMeta(lines.slice(0, cut).join('\n'))
  const at = Date.parse(head.at ?? '')
  const body = lines.slice(cut + 1).join('\n').trim()
  return { schema: head.schema ?? '', at: Number.isNaN(at) ? null : at, body, firstLine: body.split('\n')[0] }
}

export function shortName(id) {
  const name = id.replace(/^cod-/, '')
  return name.length > 16 ? name.slice(0, 15) + '…' : name
}

// ageMs -> `now`, `Nm`, `Nh` or `Nd`
export function ageText(ageMs) {
  if (!Number.isFinite(ageMs)) return ''
  const min = Math.floor(Math.max(0, ageMs) / 60000)
  if (min < 1) return 'now'
  if (min < 60) return min + 'm'
  if (min < 1440) return Math.floor(min / 60) + 'h'
  return Math.floor(min / 1440) + 'd'
}

// Statuses of one agent, oldest first. Returns the base state, the open decision keys and the newest line.
function readStatus(text) {
  const lines = String(text ?? '').split('\n').map(parseStatusLine).filter(Boolean)
  const open = new Set()
  for (const l of lines) {
    // firstmate gives a keyless decision the key `default`, and a keyless `resolved` closes only that key
    if (l.state === 'blocked' || l.state === 'needs-decision') open.add(l.key ?? 'default')
    else if (l.state === 'resolved') open.delete(l.key ?? 'default')
  }
  const last = lines[lines.length - 1]
  let state = 'idle'
  if (last) state = { working: 'working', paused: 'working', resolved: 'working', failed: 'waiting' }[last.state] ?? 'idle'
  if (open.size) state = 'waiting'
  return { lines, state, last }
}

// The time of the newest message that touches a deck, or null. `messages` is newest first.
export function deckLastAt(deck, messages) {
  const ids = new Set([deck.mate.id, ...deck.workers.map((w) => w.id)])
  return messages.find((m) => ids.has(m.from) || ids.has(m.to))?.at ?? null
}

// The firstmate station: working while its newest message (messages is newest first) is under 2 minutes old.
export function firstmateOf(messages, now) {
  const newest = messages[0]
  return {
    id: KEY,
    name: KEY,
    state: newest && now - newest.at < 120000 ? 'working' : 'idle',
    age: newest ? ageText(now - newest.at) : '',
    last: newest?.text ?? '',
  }
}

// files: { secondmates: text, windows: string[] | null,
//          homes: { [homeId]: { meta: {id: text}, status: {id: text}, inbox: {id: {file: text}} } } }
// homeId is 'firstmate' for the main home and the second mate's id for its home.
// inbox[id] holds both `*.msg` and `handled/*.msg` (an acknowledged steer moves to handled/ within seconds).
// Sequence numbers are never reused, so a file keeps its message id when it moves into handled/.
// windows is null (not []) when the tmux window list is unknown.
// Returns { firstmate, decks: [{ mate, workers, lastAt }], messages } with the newest message first.
export function buildCrew(files = {}, now = Date.now()) {
  const windows = files.windows ? new Set(files.windows) : null
  const messages = []

  const station = (homeId, id, kind) => {
    const home = files.homes?.[homeId] ?? {}
    const st = readStatus(home.status?.[id])
    const meta = parseMeta(home.meta?.[id])
    let state = st.state
    if (windows && meta.window && !windows.has(meta.window)) state = 'stopped'
    const parent = homeId
    st.lines.forEach((l, i) => {
      if (l.at !== null) messages.push({ id: `${homeId}/${id}/status/${i}/${l.at}/${l.state}/${l.key ?? ''}`, at: l.at, from: id, to: parent, dir: 'up', text: l.text })
    })
    const ids = new Set()
    for (const [file, text] of Object.entries(home.inbox?.[id] ?? {})) {
      const base = file.replace(/^handled\//, '') // a steer keeps its id when it moves into handled/
      if (ids.has(base)) continue
      ids.add(base)
      const m = parseInboxMessage(text)
      if (m && m.at !== null) messages.push({ id: `${homeId}/${id}/inbox/${base}`, at: m.at, from: parent, to: id, dir: 'down', text: m.firstLine })
    }
    return {
      id,
      kind,
      name: shortName(id),
      state,
      open: st.state === 'waiting',
      age: st.last?.at != null ? ageText(now - st.last.at) : '',
      last: st.last?.text ?? '',
    }
  }

  const decks = []
  for (const route of parseSecondmates(files.secondmates)) {
    if (route.remote) {
      decks.push({ mate: { id: route.id, kind: 'secondmate', name: shortName(route.id), state: 'idle', age: '', last: 'remote, not shown' }, workers: [], remote: true })
      continue
    }
    const mate = station(KEY, route.id, 'secondmate')
    const wHome = files.homes?.[route.id] ?? {}
    const workers = Object.keys(wHome.meta ?? {})
      .filter((id) => ['ship', 'scout'].includes(parseMeta(wHome.meta[id]).kind))
      .map((id) => station(route.id, id, parseMeta(wHome.meta[id]).kind))
    // A second mate waits when one of its own agents has an open decision.
    if (mate.state !== 'stopped' && workers.some((w) => w.open)) mate.state = 'waiting'
    decks.push({ mate, workers })
  }

  messages.sort((a, b) => b.at - a.at)
  for (const d of decks) d.lastAt = deckLastAt(d, messages)
  const firstmate = firstmateOf(messages, now)
  return { firstmate, decks, messages }
}

// prev and next are buildCrew results; prev is null on the first poll.
// Returns the new flights (none on the first poll) and the 5 newest log rows.
// Only a message under 30 s old flies, so a new agent's old history never bursts. It still shows in the log.
// The caller keeps the last known crew and never passes a failed or empty read as `next`.
export function diffMessages(prev, next, now = Date.now()) {
  const seen = new Set((prev?.messages ?? []).map((m) => m.id))
  const flights = prev ? next.messages.filter((m) => !seen.has(m.id) && now - m.at < 30000) : []
  return { flights, log: next.messages.slice(0, 5) }
}
