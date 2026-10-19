// quarterdeck record parsers: file text in, plain objects out. They are the only code that knows the firstmate record formats.
// Pure functions. No I/O, no mods API.
import type { Attention, BusyRecord, InboxMessage, Route, StatusLine } from '../types.js'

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
