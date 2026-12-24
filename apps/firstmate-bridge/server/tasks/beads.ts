// The beads read path: one read-only `bd list` of a home's graph, and the pure mapper from a beads issue to the row of the task model.
// The mapping follows the beads backend of tasks-axi, the tool that writes these issues: its state, field and dependency rules are
// copied here because the Bridge must read the same task as firstmate does. The Bridge never writes the graph: it passes --readonly,
// and the comment store of the task (`bridge_comments`) is never copied out.
import { execFile } from 'node:child_process'
import { SAFE_ID } from '../crew/parse.js'
import type { BacklogTask, Dep, Hold, Section } from '../crew/records/record-tasks.js'
import { childEnv } from '../proc.js'

export interface BdCall {
  binary: string
  graph: string // absolute path of the beads graph
  home: string // the working folder of the call
}
// Runs the read and returns its raw output. A test passes a fake, so no bd binary is needed.
export type RunBd = (call: BdCall) => Promise<string>

const BD_TIMEOUT_MS = 20_000
const BD_MAX_OUTPUT = 64 * 1024 * 1024

export const runBd: RunBd = ({ binary, graph, home }) =>
  new Promise((resolve, reject) => {
    // BEADS_DIR is always the configured graph. execFile has no shell, so the binary name is never parsed as a command line.
    const child = execFile(binary, ['--readonly', 'list', '--all', '--json', '-n', '0'], { cwd: home, env: childEnv({ BEADS_DIR: graph }), timeout: BD_TIMEOUT_MS, maxBuffer: BD_MAX_OUTPUT }, (err, stdout) => (err ? reject(err) : resolve(stdout)))
    child.stdin?.end()
  })

export const DESCRIPTION_MAX = 20_000
const EDGE: Record<string, Dep['type']> = { blocks: 'blocked-by', 'parent-child': 'parent', 'discovered-from': 'discovered-from' }
const STATE: Record<string, Section> = { closed: 'done', in_progress: 'in_flight' }
const ORDER: Section[] = ['in_flight', 'queued', 'done']

const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined)
const day = (v: unknown): string | undefined => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined)

// `bd` can print a warning before the JSON, so the parse starts at the first bracket, as tasks-axi does.
export function parseIssues(out: string): unknown[] {
  const start = out.indexOf('[')
  if (start < 0) return []
  const parsed: unknown = JSON.parse(out.slice(start))
  if (!Array.isArray(parsed)) throw new Error('bd list did not print a list')
  return parsed
}

interface Mapped {
  row: BacklogTask
  at: string // created_at, the sort key of the first pass
}

function mapIssue(issue: unknown): Mapped | undefined {
  const i = obj(issue)
  const id = str(i.id)
  if (!id || !SAFE_ID.test(id)) return undefined
  const meta = obj(i.metadata)
  const m = obj(meta.tasks_axi)
  if (m.archived) return undefined
  const section = STATE[str(i.status) ?? ''] ?? 'queued'
  const links = (Array.isArray(m.links) ? m.links : []).map((l) => str(obj(l).url)).filter((u): u is string => !!u)
  // tasks-axi keeps links in the prose of a markdown title. The task model finds them there, so they are put back in the title.
  const title = [str(i.title) ?? id, ...links].join(' ')
  const row: BacklogTask = { id, title, section, deps: [] }
  for (const e of Array.isArray(i.dependencies) ? i.dependencies : []) {
    const type = EDGE[str(obj(e).type) ?? str(obj(e).dependency_type) ?? '']
    const to = str(obj(e).depends_on_id) ?? str(obj(e).id)
    if (type && to && SAFE_ID.test(to)) row.deps.push({ type, id: to })
  }
  // The description is the ticket text the page shows as markdown. It is cut at a fixed size, because every poll carries it for each task.
  // `notes`, `design` and the metadata of the comment store are left out on purpose.
  if (str(i.description)) row.description = (i.description as string).slice(0, DESCRIPTION_MAX)
  if (str(m.kind)) row.kind = str(m.kind)
  if (str(m.repo)) row.repo = str(m.repo)
  // A row made outside tasks-axi has no flag: its own priority is the captain's. For a row of tasks-axi only a set priority counts.
  const set = m.priority_set ?? !('tasks_axi' in meta && meta.tasks_axi)
  if (typeof i.priority === 'number' && Number.isInteger(i.priority) && i.priority >= 0 && i.priority <= 4 && set) row.priority = i.priority
  const created = day(m.created) ?? day(i.created_at)
  if (created) row.created = created
  if (section === 'done') {
    const closed = day(m.closed) ?? day(i.closed_at)
    if (closed) row.closed = closed
  }
  const hold = obj(m.hold)
  if (str(hold.reason)) {
    const h: Hold = { reason: hold.reason as string }
    if (str(hold.kind)) h.kind = str(hold.kind)
    if (day(hold.until)) h.until = day(hold.until)
    row.hold = h
  }
  return { row, at: str(i.created_at) ?? '' }
}

// The rows in the order of the tasks-axi mirror: In flight, Queued, Done. Queued is oldest first. In flight and Done are newest first.
export function mapIssues(issues: unknown[]): BacklogTask[] {
  const rows = issues.flatMap((i) => mapIssue(i) ?? []).sort((a, b) => a.at.localeCompare(b.at)).map((m) => m.row)
  const pos = new Map(rows.map((r, n) => [r.id, n]))
  const key = (r: BacklogTask) => (r.section === 'done' ? r.closed : r.created) ?? ''
  return rows.sort((a, b) =>
    a.section === 'queued' && b.section === 'queued' ? key(a).localeCompare(key(b)) : a.section === b.section ? key(b).localeCompare(key(a)) || pos.get(b.id)! - pos.get(a.id)! : ORDER.indexOf(a.section) - ORDER.indexOf(b.section),
  )
}

export async function readBeads(call: BdCall, run: RunBd = runBd): Promise<BacklogTask[]> {
  return mapIssues(parseIssues(await run(call)))
}
