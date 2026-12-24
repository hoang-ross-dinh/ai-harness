import { Hono } from 'hono'
import type { EnvInfo } from '../env.js'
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

export const taskRoutes = (read: ReadTasks, { envId }: EnvInfo) =>
  new Hono()
    .get('/', async (c) => {
      const { tasks, homes, errors } = await safely(read)
      // The folder of a home stays on the server: the page names a home by its id.
      return c.json({ envId, tasks, homes: homes.map(({ dir: _dir, ...home }) => home), errors })
    })
    // The key is only compared with the keys of the list. It never names a path.
    .get('/:key', async (c) => {
      const key = c.req.param('key')
      const task = (await safely(read)).tasks.find((t) => t.key === key)
      return task ? c.json({ envId, task }) : c.json({ envId, error: 'no task has this key' }, 404)
    })
