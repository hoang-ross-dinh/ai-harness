// The homes that the Tasks page reads: the main home and the local second-mate homes of its route list. Remote routes are left out,
// because their mirror holds `state/` only, so they have no task. Every folder comes from the config and the parsed routes.
import { checkRoutes, parseSecondmates } from '../crew/parse.js'
import { safeHome, type Fs } from '../crew/reader.js'

// A route id starts with a letter or a digit, so this id cannot be the id of a second-mate home.
export const MAIN_HOME = '_main'

export interface HomeRef {
  id: string // the second-mate id, or MAIN_HOME
  mate?: string // absent for the main home
  dir: string
}

export const missing = (e: unknown) => (e as { code?: unknown } | null)?.code === 'ENOENT'

export async function discoverHomes(fs: Fs, root: string, errors: Set<string>): Promise<HomeRef[]> {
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
  if (list !== undefined) return [{ id: MAIN_HOME, dir: root }, ...checkRoutes(parseSecondmates(list)).routes.filter((r) => !r.remote && safeHome(r.home)).map((r) => ({ id: r.id, mate: r.id, dir: r.home }))]
  if (failedList) return [{ id: MAIN_HOME, dir: root }]
  const mate = root.split('/').filter(Boolean).pop()?.replace(/[^A-Za-z0-9._-]/g, '-') || 'home'
  return [{ id: mate, mate, dir: root }]
}
