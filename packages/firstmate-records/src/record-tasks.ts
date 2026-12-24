// The task model: the markdown backlog, the board recap file and the status records of a task, text in, plain objects out. No I/O.
// The backlog grammar is the one tasks-axi writes (its markdown backend): `## In flight`, `## Queued` and `## Done` sections, one
// bullet per task, and canonical tags at the end of the bullet. Only the trailing tags are read, as tasks-axi does, so a parenthesis
// in the middle of a title stays in the title.
import { parseStatusLine } from './record-parse.js'

export type Section = 'in_flight' | 'queued' | 'done'
export type TaskState = 'in_flight' | 'held' | 'queued' | 'done'
export interface Dep {
  type: 'blocked-by' | 'parent' | 'discovered-from'
  id: string
}
export interface Hold {
  reason: string
  kind?: string
  until?: string
}
export interface BacklogTask {
  id: string
  title: string // with the trailing tags removed. Links stay in it, as tasks-axi keeps them in the prose.
  section: Section
  kind?: string
  repo?: string
  priority?: number
  created?: string
  closed?: string
  hold?: Hold
  description?: string // the body of a ticket kept outside the backlog, such as a beads issue. Markdown text, shown as it is stored.
  deps: Dep[]
}

const ID = '[A-Za-z0-9][A-Za-z0-9._-]*'
const OPEN_BULLET = new RegExp(`^- \\[ \\] (${ID}) - (.*)$`)
const OLD_BULLET = new RegExp(`^- \\*\\*(${ID})\\*\\* - (.*)$`) // older tasks-axi output for In flight
const DONE_BULLET = new RegExp(`^- \\[x\\] (${ID}) - (.*)$`)
const DATE = '\\d{4}-\\d{2}-\\d{2}'
const DEP = '(?:blocked-by|parent|discovered-from)'
const TAIL_DEP = new RegExp(`\\s*(${DEP}):\\s*(${ID})(?:\\s+-\\s+((?:(?!\\s+${DEP}:\\s).)+?))?\\s*$`)
const TAILS: [string, RegExp][] = [
  ['repo', /\s*\((?:[^()]*\+\s*)?repo:\s*([^)]+)\)\s*$/],
  ['kind', /\s*\(kind:\s*([^)]+)\)\s*$/],
  ['priority', /\s*\(priority:\s*([0-4])\)\s*$/],
  ['created', new RegExp(`\\s*\\(since\\s+(${DATE})\\)\\s*$`)],
  ['closed', new RegExp(`\\s*\\((?:merged|reported|done|closed)\\s+(${DATE})\\)\\s*$`)],
  ['until', new RegExp(`\\s*\\(hold-until:\\s*(${DATE})\\)\\s*$`)],
  ['holdKind', /\s*\(hold-kind:\s*(captain|external|load|parked|future)\)\s*$/],
  ['reason', /\s*\(hold:\s*([^()]+)\)\s*$/],
]

function sectionOf(line: string): Section | undefined {
  const m = /^##\s+(.*?)\s*$/.exec(line)
  if (!m) return undefined
  const t = m[1]!.toLowerCase()
  return t === 'in flight' ? 'in_flight' : t === 'queued' ? 'queued' : t.startsWith('done') ? 'done' : undefined
}

// Strips the trailing tags one by one, from the end. The first value of a tag that repeats is the one nearest the end, as in tasks-axi.
function bulletTask(id: string, rest: string, section: Section): BacklogTask {
  const deps: Dep[] = []
  const tags: Record<string, string> = {}
  let title = rest
  for (let again = true; again; ) {
    again = false
    const d = TAIL_DEP.exec(title)
    if (d) {
      deps.unshift({ type: d[1] as Dep['type'], id: d[2]! })
      title = title.slice(0, d.index)
      again = true
      continue
    }
    for (const [name, re] of TAILS) {
      const m = re.exec(title)
      if (!m) continue
      tags[name] ??= m[1]!.trim()
      title = title.slice(0, m.index)
      again = true
      break
    }
  }
  const t: BacklogTask = { id, title: title.trim(), section, deps }
  if (tags.kind) t.kind = tags.kind
  if (tags.repo) t.repo = tags.repo
  if (tags.priority) t.priority = Number(tags.priority)
  if (tags.created) t.created = tags.created
  if (tags.closed) t.closed = tags.closed
  if (tags.reason) t.hold = { reason: tags.reason, ...(tags.holdKind ? { kind: tags.holdKind } : {}), ...(tags.until ? { until: tags.until } : {}) }
  return t
}

// The tasks of a backlog in file order. A line outside a known section, an indented body line and free text are skipped.
export function parseBacklog(text: unknown): BacklogTask[] {
  const out: BacklogTask[] = []
  let section: Section | undefined
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw
    if (/^##\s+/.test(line)) {
      section = sectionOf(line)
      continue
    }
    if (!section) continue
    const m = section === 'done' ? DONE_BULLET.exec(line) : (OPEN_BULLET.exec(line) ?? (section === 'in_flight' ? OLD_BULLET.exec(line) : null))
    if (m) out.push(bulletTask(m[1]!, m[2]!, section))
  }
  return out
}

// ---- hold reason ----
// bin/fm-hold-reason-lib.sh stores a reason as `fm-hold-v1:<base64 of UTF-8>`. It is decoded only when the payload re-encodes to the
// same text and the bytes are UTF-8, the same check as that library. Anything else keeps the stored text, so a historical literal shows
// as written. The code uses no `atob` or `TextDecoder`, because the mod host of the Quarterdeck copy may not have them.
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function base64Bytes(s: string): number[] | null {
  if (s.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(s)) return null
  const bytes: number[] = []
  for (let i = 0; i < s.length; i += 4) {
    const [a, b, c, d] = [...s.slice(i, i + 4)].map((ch) => (ch === '=' ? 0 : B64.indexOf(ch)))
    const n = (a! << 18) | (b! << 12) | (c! << 6) | d!
    bytes.push((n >> 16) & 255, (n >> 8) & 255, n & 255)
  }
  bytes.length -= s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0
  return bytes
}
function base64Text(bytes: number[]): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0)
    const left = bytes.length - i
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]! + (left > 1 ? B64[(n >> 6) & 63]! : '=') + (left > 2 ? B64[n & 63]! : '=')
  }
  return out
}
export function decodeHoldReason(stored: string): string {
  const m = /^fm-hold-v1:(.*)$/s.exec(stored)
  if (!m) return stored
  const bytes = base64Bytes(m[1]!)
  if (!bytes || base64Text(bytes) !== m[1]) return stored
  try {
    // decodeURIComponent throws on bytes that are not UTF-8, which is the check this needs.
    return decodeURIComponent(bytes.map((b) => '%' + b.toString(16).padStart(2, '0')).join(''))
  } catch {
    return stored
  }
}

// ---- board recap file ----
export interface BoardOption {
  term: string
  means?: string
  next?: string
}
export interface BoardLink {
  kind: 'ticket' | 'mr' | 'slack' | 'doc' | 'report'
  code: string
  url?: string
  text?: string
}
export interface BoardItem {
  problem?: string
  context?: string
  options: BoardOption[]
  asks: boolean // the item has options or questions: it asks the captain
  links: BoardLink[]
}

const isWeb = (u: unknown): u is string => typeof u === 'string' && /^https?:\/\/\S+$/.test(u)
const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v : undefined)
const LINK_KINDS = ['ticket', 'mr', 'slack', 'doc', 'report']

// `fm-recap.v1`: `{ schema, tasks: { <key>: item } }`. A file that is not that schema gives no item. A bad field is dropped, not the item.
export function parseRecap(raw: unknown): Record<string, BoardItem> {
  const out: Record<string, BoardItem> = Object.create(null)
  let doc: unknown
  try {
    doc = JSON.parse(String(raw ?? ''))
  } catch {
    return out
  }
  const tasks = (doc as { schema?: unknown; tasks?: unknown } | null)?.tasks
  if ((doc as { schema?: unknown }).schema !== 'fm-recap.v1' || typeof tasks !== 'object' || tasks === null) return out
  for (const [key, v] of Object.entries(tasks as Record<string, unknown>)) {
    if (typeof v !== 'object' || v === null) continue
    const e = v as Record<string, unknown>
    const options = (Array.isArray(e.options) ? e.options : []).flatMap((o): BoardOption[] => {
      const term = text((o as Record<string, unknown> | null)?.term)
      if (!term) return []
      const { means, next } = o as Record<string, unknown>
      return [{ term, ...(text(means) ? { means: means as string } : {}), ...(text(next) ? { next: next as string } : {}) }]
    })
    const links = (Array.isArray(e.links) ? e.links : []).flatMap((l): BoardLink[] => {
      const { kind, code, url, text: t } = (l ?? {}) as Record<string, unknown>
      if (!LINK_KINDS.includes(kind as string) || !text(code)) return []
      // A url that is not http(s) is dropped, so the page never draws a link of another scheme.
      return [{ kind: kind as BoardLink['kind'], code: code as string, ...(isWeb(url) ? { url } : {}), ...(text(t) ? { text: t as string } : {}) }]
    })
    const asks = options.length > 0 || (Array.isArray(e.questions) && e.questions.length > 0)
    out[key] = { ...(text(e.problem) ? { problem: e.problem as string } : {}), ...(text(e.context) ? { context: e.context as string } : {}), options, asks, links }
  }
  return out
}

// ---- the task list ----
export interface TaskRef {
  key: string
  id: string
  title: string
}
export interface Ref {
  text: string
  url?: string // http(s) only. A local report has no url and shows as plain text.
}
export interface HistoryLine {
  state: string
  at: number | null
  text: string
}
export interface Task {
  key: string // the board key: the id in the main home, `<mate>:<id>` in a second-mate home
  id: string
  title: string
  state: TaskState
  type?: 'ship' | 'scout'
  repo?: string
  tags: string[] // no record holds tags yet, so this is always empty. The page hides the Tags row and filter while it is.
  mate?: string
  worker?: string
  waiting: boolean
  priority?: number
  parent?: TaskRef
  created?: string
  updated?: string
  holdUntil?: string
  holdReason?: string
  jira?: { key: string; url?: string }
  description?: string
  problem?: string
  context?: string
  options: BoardOption[]
  refs: { mrs: Ref[]; docs: Ref[]; chats: Ref[]; links: Ref[] }
  linked: { blockedBy: TaskRef[]; blocks: TaskRef[]; subItems: TaskRef[] }
  history: HistoryLine[]
}

// One home of the list. `mate` is the owning second mate, absent for the main home. `workers` holds the ids with a meta record.
export interface TaskHome {
  mate?: string
  // The rows of a home that keeps its tasks outside a markdown backlog, such as a beads graph. When it is set, `backlog` is not parsed.
  rows?: BacklogTask[]
  backlog: string
  workers: string[]
  status: Record<string, string>
}
export interface TaskOptions {
  jiraBase?: string // an https prefix. Without it a Jira key has no url.
}

export const JIRA_KEY = /^[A-Z][A-Z0-9]+-[0-9]+$/
const URL_IN = /https?:\/\/\S+/g
const REPORT_IN = /\bdata\/\S+?\/report\.md\b/g
const PR_URL = /^https:\/\/[a-z0-9.-]+\/[\w.-]+\/[\w.-]+\/(pull|pulls|merge_requests)\/([1-9][0-9]*)$/
const trimUrl = (u: string) => u.replace(/[).,;]+$/, '')
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10)

// The links tasks-axi keeps in the title prose become references, and the title shows without them.
function titleLinks(title: string) {
  const mrs: Ref[] = []
  const docs: Ref[] = []
  const links: Ref[] = []
  for (const m of title.matchAll(URL_IN)) {
    const url = trimUrl(m[0])
    const pr = PR_URL.exec(url)
    if (pr) mrs.push({ text: (pr[1] === 'merge_requests' ? '!' : '#') + pr[2], url })
    else links.push({ text: url, url })
  }
  for (const m of title.matchAll(REPORT_IN)) docs.push({ text: m[0] })
  const clean = title.replace(URL_IN, '').replace(REPORT_IN, '').replace(/\s+/g, ' ').trim()
  return { clean, mrs, docs, links }
}

const boardRef = (l: BoardLink): Ref => ({ text: l.text ? `${l.code} ${l.text}` : l.code, ...(l.url ? { url: l.url } : {}) })

function stateOf(t: BacklogTask): TaskState {
  if (t.section === 'done') return 'done'
  // A hold with no kind is a captain hold: tasks-axi `hold` and firstmate's captain hold are the writers that leave one.
  if (t.hold && (t.hold.kind ?? 'captain') === 'captain') return 'held'
  return t.section
}

// The tasks of every home, in home order and then file order. Dependencies resolve inside one home, because ids are unique only there.
export function buildTasks(homes: TaskHome[], recapText: unknown, opts: TaskOptions = {}): Task[] {
  const board = parseRecap(recapText)
  const out: Task[] = []
  for (const home of homes) {
    const rows = home.rows ?? parseBacklog(home.backlog)
    const keyOf = (id: string) => (home.mate ? `${home.mate}:${id}` : id)
    const titles = new Map<string, string>()
    for (const r of rows) if (!titles.has(r.id)) titles.set(r.id, titleLinks(r.title).clean)
    const ref = (id: string): TaskRef[] => (titles.has(id) ? [{ key: keyOf(id), id, title: titles.get(id)! }] : [])
    const workers = new Set(home.workers)
    const seen = new Set<string>()
    for (const r of rows) {
      if (seen.has(r.id)) continue // a repeated id keeps its first row, as the key must name one task
      seen.add(r.id)
      const key = keyOf(r.id)
      const item = board[key]
      const { clean, mrs, docs, links } = titleLinks(r.title)
      const history = String(home.status[r.id] ?? '')
        .split('\n')
        .map(parseStatusLine)
        .filter((l): l is NonNullable<typeof l> => l !== null)
        .map(({ state, at, text }) => ({ state, at, text }))
        .reverse()
      const newest = history.find((h) => h.at !== null)?.at
      const state = stateOf(r)
      const ticket = item?.links.find((l) => l.kind === 'ticket' && JIRA_KEY.test(l.code))
      const task: Task = {
        key,
        id: r.id,
        title: clean || r.id,
        state,
        tags: [],
        waiting: state !== 'done' && (state === 'held' || item?.asks === true),
        options: item?.options ?? [],
        refs: {
          mrs: [...(item?.links.filter((l) => l.kind === 'mr').map(boardRef) ?? []), ...mrs],
          docs: [...(item?.links.filter((l) => l.kind === 'doc' || l.kind === 'report').map(boardRef) ?? []), ...docs],
          chats: item?.links.filter((l) => l.kind === 'slack').map(boardRef) ?? [],
          links: [...(item?.links.filter((l) => l.kind === 'ticket').map(boardRef) ?? []), ...links],
        },
        linked: {
          blockedBy: r.deps.filter((d) => d.type === 'blocked-by').flatMap((d) => ref(d.id)),
          blocks: rows.filter((o) => o.id !== r.id && o.deps.some((d) => d.type === 'blocked-by' && d.id === r.id)).flatMap((o) => ref(o.id)),
          subItems: rows.filter((o) => o.id !== r.id && o.deps.some((d) => d.type === 'parent' && d.id === r.id)).flatMap((o) => ref(o.id)),
        },
        history,
      }
      if (r.kind === 'ship' || r.kind === 'scout') task.type = r.kind
      if (r.repo) task.repo = r.repo
      if (home.mate) task.mate = home.mate
      if (workers.has(r.id)) task.worker = r.id
      if (r.priority !== undefined) task.priority = r.priority
      const parentId = r.deps.find((d) => d.type === 'parent')?.id
      const parent = parentId === undefined ? undefined : ref(parentId)[0]
      if (parent) task.parent = parent
      if (r.created && r.section !== 'done') task.created = r.created
      const updated = newest != null ? day(newest) : r.closed
      if (updated) task.updated = updated
      if (r.hold?.until) task.holdUntil = r.hold.until
      if (r.hold) task.holdReason = decodeHoldReason(r.hold.reason)
      if (ticket) task.jira = { key: ticket.code, ...(opts.jiraBase ? { url: opts.jiraBase + ticket.code } : {}) }
      if (r.description) task.description = r.description
      if (item?.problem) task.problem = item.problem
      if (item?.context) task.context = item.context
      out.push(task)
    }
  }
  return out
}
