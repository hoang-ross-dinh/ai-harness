// The task reader of the Bridge: reads the backlog of each local home, the board recap file of the main home and the status and meta
// records of each task id, then builds the list with the task model of the shared records package. It reads and never writes: the
// `Fs` it takes has only `read` and `list`. Every path comes from the config and the parsed routes, never from a request.
// The declared record paths, relative to a home:
//   data/backlog.md  data/recap.json (main home only)  data/secondmates.md (main home only)
//   state/<id>.status  and the names of state/*.meta, for each task id of the backlog
import { SAFE_ID, checkRoutes, parseSecondmates } from '../crew/parse.js'
import { safeHome, type Fs } from '../crew/reader.js'
import { buildTasks, parseBacklog, type Task, type TaskHome } from '../crew/records/record-tasks.js'

export interface TasksResult {
  tasks: Task[]
  errors: string[] // the records that could not be read, sorted
}

const missing = (e: unknown) => (e as { code?: unknown } | null)?.code === 'ENOENT'

export function createTaskReader(fs: Fs, jiraBase?: string) {
  return async function read(root: unknown): Promise<TasksResult> {
    const errors = new Set<string>()
    // A file that is not there is no error: a home may have no backlog or no board yet. A failed read of a file that exists is one.
    const opt = async (path: string, name: string): Promise<string | undefined> => {
      try {
        return await fs.read(path)
      } catch (e) {
        if (!missing(e)) errors.add(name)
        return undefined
      }
    }
    if (!safeHome(root)) return { tasks: [], errors: ['home'] }

    let failedList = false
    let list: string | undefined
    try {
      list = await fs.read(root + '/data/secondmates.md')
    } catch (e) {
      failedList = !missing(e)
      if (failedList) errors.add('secondmates.md')
    }
    // Without a second-mate list the home is one second-mate home named after its folder: the `selfHome` rule of the crew reader.
    // A list that exists but cannot be read gives the main home alone, because guessing its owner would put the wrong name on every row.
    const homes: { mate?: string; dir: string }[] =
      list !== undefined
        ? [{ dir: root }, ...checkRoutes(parseSecondmates(list)).routes.filter((r) => !r.remote && safeHome(r.home)).map((r) => ({ mate: r.id, dir: r.home }))]
        : failedList
          ? [{ dir: root }]
          : [{ mate: root.split('/').filter(Boolean).pop()?.replace(/[^A-Za-z0-9._-]/g, '-') || 'home', dir: root }]

    const taskHomes: TaskHome[] = []
    for (const h of homes) {
      const prefix = h.mate ? `${h.mate}.` : ''
      const backlog = await opt(`${h.dir}/data/backlog.md`, `${prefix}backlog.md`)
      if (backlog === undefined) continue
      // The backlog grammar already limits an id to these characters. The check stays, because the id goes into a path.
      const ids = [...new Set(parseBacklog(backlog).map((t) => t.id))].filter((id) => SAFE_ID.test(id))
      let names: string[] = []
      try {
        names = await fs.list(`${h.dir}/state`)
      } catch (e) {
        if (!missing(e)) errors.add(`${prefix}state`)
      }
      const status: Record<string, string> = Object.create(null)
      await Promise.all(ids.map(async (id) => void (status[id] = (await opt(`${h.dir}/state/${id}.status`, `${id}.status`)) ?? '')))
      taskHomes.push({ ...(h.mate ? { mate: h.mate } : {}), backlog, workers: ids.filter((id) => names.includes(`${id}.meta`)), status })
    }
    const recap = await opt(root + '/data/recap.json', 'recap.json')
    return { tasks: buildTasks(taskHomes, recap, { jiraBase }), errors: [...errors].sort() }
  }
}
