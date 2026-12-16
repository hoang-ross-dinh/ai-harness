// Parsers of the firstmate record formats: file text in, plain objects out. No I/O.
import type { Attention, BusyRecord, InboxMessage, Link, Route, StatusLine } from './types.js'

// `- <id> - <summary> (home: <path>; scope: ...; projects: ...; added YYYY-MM-DD)`
// A remote route has `host: ...; root: ...;` before `home:`.
export function parseSecondmates(text: string): Route[] {
  const out: Route[] = []
  for (const line of text.split('\n')) {
    const m = /^- ([A-Za-z0-9._-]+) - (.+?) \(((?:host|home): .*)\)\s*$/.exec(line)
    if (!m) continue
    const fields: Record<string, string> = {}
    for (const part of m[3]!.split(';')) {
      const f = /^\s*([a-z]+):\s*(.*?)\s*$/.exec(part)
      if (f) fields[f[1]!] = f[2]!
    }
    if (fields.home) out.push({ id: m[1]!, summary: m[2]!, home: fields.home, remote: 'host' in fields, host: fields.host })
  }
  return out
}

// An id names a folder under `state/remote-crew/`, so it must be one plain path part: not `.`, not `..`, no leading dot or dash.
export const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

// The routes that the page shows, and the records that were refused, as `<id>.route` and `<id>.duplicate`. Both the reader and the model
// call it, so the folder that is read and the deck that is drawn come from the same routes. The first route of an id wins.
export function checkRoutes(routes: Route[]): { routes: Route[]; errors: string[] } {
  const seen = new Set<string>()
  const errors: string[] = []
  const ok = routes.filter((r) => {
    if (!SAFE_ID.test(r.id)) errors.push(r.id + '.route')
    else if (seen.has(r.id)) errors.push(r.id + '.duplicate')
    else return seen.add(r.id)
    return false
  })
  return { routes: ok, errors }
}

// `.link` of a mirror: `live <epoch>` or `lost <epoch> <reason>`. A live record that is more than LINK_STALE_MS old is lost, because
// the producer writes the epoch at every event and a silent link may mean a dead producer. No usable record is lost too.
export const LINK_STALE_MS = 120_000
const NO_LINK: Link = { state: 'lost', at: null, reason: 'no link record' }
export function parseLink(text: string | undefined, now: number): Link {
  const m = /^(live|lost) (\d+)(?: (.*))?$/.exec((text ?? '').split('\n')[0]!.trim())
  if (!m || !Number.isSafeInteger(Number(m[2]) * 1000)) return NO_LINK
  const at = Number(m[2]) * 1000
  if (m[1] === 'live') return now - at > LINK_STALE_MS ? { state: 'lost', at, reason: 'no update' } : { state: 'live' }
  return { state: 'lost', at, reason: (m[3] ?? '').slice(0, 80) || 'no reason given' }
}

// `key=value` lines, as in `state/<id>.meta`.
export function parseMeta(text: string): Record<string, string> {
  const meta: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const i = line.indexOf('=')
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return meta
}

// `<state> [key=slug] [at=epoch]: <text>`, or null when the line does not match.
// A key may also open the text (`needs-decision: [key=slug] note`). A key before the colon wins.
export function parseStatusLine(line: string): StatusLine | null {
  const m = /^([a-z-]+)((?:\s+(?:\[[^\]]*\]|corr=[A-Fa-f0-9]{16}))*):\s*(.*)$/.exec(line.trim())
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
  return { state: m[1]!, key: tags.key || null, at: tags.at && Number.isFinite(at) ? at * 1000 : null, text }
}

// `schema=...`, `at=<ISO time>`, a `--` line, then the body. Null without the `--` line.
export function parseInboxMessage(text: string): InboxMessage | null {
  const lines = text.split('\n')
  const cut = lines.indexOf('--')
  if (cut < 0) return null
  const at = Date.parse(parseMeta(lines.slice(0, cut).join('\n')).at ?? '')
  const body = lines.slice(cut + 1).join('\n').trim()
  return { at: Number.isNaN(at) ? null : at, firstLine: body.split('\n')[0]! }
}

// One line: `v1 gen=<token> seq=<n> state=busy|idle|unknown source=<token> event=<token> ts=<epoch>`.
// A record that is not exactly one line, has an unknown field, a bad token or number, or a `gen` other than the armed one
// (`armed` is `busy_gen` of the agent's meta) belongs to nobody, so the result is null and the status log decides.
export function parseBusyRecord(text: string | undefined, armed?: string): BusyRecord | null {
  const lines = (text ?? '').split('\n')
  if (lines.at(-1) === '') lines.pop()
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
  if (armed && f.gen !== armed) return null
  if (!Number.isSafeInteger(Number(f.ts) * 1000)) return null
  return { state: f.state as BusyRecord['state'], event: f.event!, ts: Number(f.ts) * 1000 }
}

// 'busy', 'idle' or 'ended' (event=session-end), or null for no usable record.
export function parseBusyState(text: string | undefined, armed?: string): 'busy' | 'idle' | 'ended' | null {
  const r = parseBusyRecord(text, armed)
  if (!r) return null
  if (r.event === 'session-end') return 'ended'
  return r.state === 'busy' || r.state === 'idle' ? r.state : null
}

// The permission marker `state/<id>.inbox.attention`: `at=<epoch>` and `message=<one line>`. Null without a numeric `at`.
export function parseAttention(text: string | undefined): Attention | null {
  const m = parseMeta(text ?? '')
  if (!/^\d+$/.test(m.at ?? '') || !Number.isSafeInteger(Number(m.at) * 1000)) return null
  const message = (m.message ?? '').slice(0, 200).replace(/^Claude needs your permission( to use )?/, '').trim()
  return { at: Number(m.at) * 1000, message: message === 'permission needed' ? '' : message }
}
