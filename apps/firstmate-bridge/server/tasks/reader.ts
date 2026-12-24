// The task reader of the Bridge: reads the backlog of each local home, the board recap file of the main home and the status and meta
// records of each task id, then builds the list with the task model of the shared records package. It reads and never writes: the
// `Fs` it takes has only `read` and `list`. Every path comes from the config and the parsed routes, never from a request.
// The declared record paths, relative to a home:
//   .tasks.toml  data/backlog.md  data/recap.json (main home only)  data/secondmates.md (main home only)
//   state/<id>.status  and the names of state/*.meta, for each task id of the backlog
// A home whose `.tasks.toml` selects the beads backend gets its rows from one read-only `bd list` of its graph instead of the backlog.
import { SAFE_ID } from '../crew/parse.js'
import { safeHome, type Fs } from '../crew/reader.js'
import { buildTasks, parseBacklog, type BacklogTask, type Task, type TaskHome } from '../crew/records/record-tasks.js'
import { readBeads, runBd, type RunBd } from './beads.js'
import { canRun as nodeCanRun, commentScript, offText, type CanRun, type CommentsOff } from './capability.js'
import { discoverHomes, MAIN_HOME, missing, type HomeRef } from './homes.js'
import { parseTasksToml, type TasksToml } from './toml.js'

// A home of the list. `dir` stays on the server: the payload never carries a path.
export interface HomeEntry {
  id: string
  label: string
  dir: string
  comments: 'on' | 'off'
  reason?: CommentsOff
  note?: string // what the captain reads when comments are off
}
export type ListedTask = Task & { home: string }
export interface TasksResult {
  tasks: ListedTask[]
  homes: HomeEntry[]
  errors: string[] // the records that could not be read, sorted
}

export interface TaskReaderDeps {
  bd?: RunBd
  canRun?: CanRun
}

export function createTaskReader(fs: Fs, jiraBase?: string, { bd = runBd, canRun = nodeCanRun }: TaskReaderDeps = {}) {
  // A file that is not there is no error: a home may have no backlog or no board yet. A failed read of a file that exists is one.
  const optional = (errors: Set<string>) => async (path: string, name: string): Promise<string | undefined> => {
    try {
      return await fs.read(path)
    } catch (e) {
      if (!missing(e)) errors.add(name)
      return undefined
    }
  }

  // The homes with their backend and comment capability. A comment route needs this and not the tasks, so it does not run bd.
  async function listHomes(root: string, errors: Set<string>) {
    const opt = optional(errors)
    const out: { ref: HomeRef; entry: HomeEntry; toml: TasksToml }[] = []
    for (const ref of await discoverHomes(fs, root, errors)) {
      const prefix = ref.mate ? `${ref.mate}.` : ''
      const toml = parseTasksToml((await opt(`${ref.dir}/.tasks.toml`, `${prefix}tasks.toml`)) ?? '')
      const beads = toml.backend === 'beads'
      const on = beads && (await canRun(commentScript(ref.dir)))
      // The page words a Send as "the <label> mate", so a trailing `-mate` of the id is left out of the label.
      const label = ref.id === MAIN_HOME ? 'first mate' : ref.id.replace(/-mate$/, '') || ref.id
      const reason: CommentsOff = beads ? 'no-script' : 'not-beads'
      const entry: HomeEntry = { id: ref.id, label, dir: ref.dir, comments: on ? 'on' : 'off', ...(on ? {} : { reason, note: offText(reason, ref.id) }) }
      out.push({ ref, entry, toml })
    }
    return out
  }

  async function homes(root: unknown): Promise<HomeEntry[]> {
    if (!safeHome(root)) return []
    return (await listHomes(root, new Set())).map((h) => h.entry)
  }

  async function read(root: unknown): Promise<TasksResult> {
    const errors = new Set<string>()
    const opt = optional(errors)
    if (!safeHome(root)) return { tasks: [], homes: [], errors: ['home'] }

    const listed = await listHomes(root, errors)

    const taskHomes: TaskHome[] = []
    const entries: HomeEntry[] = listed.map((l) => l.entry)
    for (const { ref: h, toml } of listed) {
      const prefix = h.mate ? `${h.mate}.` : ''
      const beads = toml.backend === 'beads'
      let rows: BacklogTask[] | undefined
      let backlog: string | undefined
      if (beads) {
        // A relative graph path resolves against the home folder, the rule of tasks-axi. A failed read gives the home no task rather
        // than the tasks of a markdown mirror, which may be older than the graph.
        const path = toml.beads.path
        try {
          if (!path) throw new Error('no graph path')
          rows = await readBeads({ binary: toml.beads.binary || 'bd', graph: path.startsWith('/') ? path : `${h.dir}/${path}`, home: h.dir }, bd)
        } catch {
          errors.add(`${prefix}beads`)
          continue
        }
      } else {
        backlog = await opt(`${h.dir}/data/backlog.md`, `${prefix}backlog.md`)
        if (backlog === undefined) continue
        rows = parseBacklog(backlog)
      }
      // The backlog grammar already limits an id to these characters. The check stays, because the id goes into a path.
      const ids = [...new Set(rows.map((t) => t.id))].filter((id) => SAFE_ID.test(id))
      let names: string[] = []
      try {
        names = await fs.list(`${h.dir}/state`)
      } catch (e) {
        if (!missing(e)) errors.add(`${prefix}state`)
      }
      const status: Record<string, string> = Object.create(null)
      await Promise.all(ids.map(async (id) => void (status[id] = (await opt(`${h.dir}/state/${id}.status`, `${id}.status`)) ?? '')))
      taskHomes.push({ ...(h.mate ? { mate: h.mate } : {}), ...(beads ? { rows } : {}), backlog: backlog ?? '', workers: ids.filter((id) => names.includes(`${id}.meta`)), status })
    }
    const recap = await opt(root + '/data/recap.json', 'recap.json')
    const tasks = buildTasks(taskHomes, recap, { jiraBase }).map((t) => ({ ...t, home: t.mate ?? MAIN_HOME }))
    return { tasks, homes: entries, errors: [...errors].sort() }
  }

  return Object.assign(read, { homes })
}
