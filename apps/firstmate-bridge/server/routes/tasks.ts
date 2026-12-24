import { Hono } from 'hono'
import type { EnvInfo } from '../env.js'
import { countComments, type Counts, type RunComments } from '../tasks/comments.js'
import type { TasksResult } from '../tasks/reader.js'

export type ReadTasks = () => Promise<TasksResult>

// Each request reads the records again: a backlog is a few kilobytes, and the page asks at the refresh interval.
// A read that throws answers like a read of nothing, with `read` in `errors`, so the page shows its error state.
const safely = async (read: ReadTasks): Promise<TasksResult> => {
  try {
    return await read()
  } catch {
    return { tasks: [], homes: [], errors: ['read'] }
  }
}

// One `list` call for each comment home gives the counts of the page. WHEN a call fails, that home shows no counts and
// `errors` names it, so a home with a broken comment store still lists its tasks.
async function withCounts(result: TasksResult, run?: RunComments) {
  const { tasks, homes } = result
  const errors = [...result.errors]
  const counts = new Map<string, Record<string, Counts> | undefined>()
  await Promise.all(
    homes
      .filter((h) => h.comments === 'on' && run)
      .map(async (h) => {
        const r = await run!(h.dir, ['list']).catch(() => undefined)
        if (r?.status === 200) counts.set(h.id, countComments(r.body))
        else errors.push(`${h.id === '_main' ? '' : h.id + '.'}comments`)
      }),
  )
  const sum = (id: string) => Object.values(counts.get(id) ?? {}).reduce((n, c) => n + c.unsent, 0)
  return {
    // The folder of a home stays on the server: the page names a home by its id.
    homes: homes.map(({ dir: _dir, ...home }) => ({ ...home, ...(counts.has(home.id) ? { unsent: sum(home.id) } : {}) })),
    tasks: tasks.map((t) => (counts.has(t.home) ? { ...t, comments: counts.get(t.home)![t.id] ?? { open: 0, unsent: 0 } } : t)),
    errors: errors.sort(),
  }
}

export const taskRoutes = (read: ReadTasks, { envId }: EnvInfo, run?: RunComments) =>
  new Hono()
    .get('/', async (c) => c.json({ envId, ...(await withCounts(await safely(read), run)) }))
    // The key is only compared with the keys of the list. It never names a path.
    .get('/:key', async (c) => {
      const key = c.req.param('key')
      const task = (await safely(read)).tasks.find((t) => t.key === key)
      return task ? c.json({ envId, task }) : c.json({ envId, error: 'no task has this key' }, 404)
    })
