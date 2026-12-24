// The data layer and the pure list logic of the Tasks page: the read, the routes, the filters, the groups and the modal order.
// The page only draws what these return, so the logic is tested without a browser.
import { useQuery } from '@tanstack/react-query'
import { REFRESH_MS } from '../../server/settings/choices'
import type { Task as RecordTask, TaskState } from '../../server/crew/records/record-tasks'
import { TASKS_HASH } from './routes'
import { useSettings } from './settings'

export { TASKS_HASH }

export type { TaskState }

// The counts of a task of a home with comments: the open threads and the comments that a Send has not posted.
export interface TaskCounts {
  open: number
  unsent: number
}
// A task as the server lists it: the record model, the id of its home and, for a comment home, its counts.
export type Task = RecordTask & { home?: string; comments?: TaskCounts }
// A home of the list. `unsent` is there only for a home with comments on.
export interface HomeInfo {
  id: string
  label: string
  comments: 'on' | 'off'
  reason?: 'not-beads' | 'no-script'
  note?: string // what to tell the captain when comments are off, from the server
  unsent?: number
}

export const taskHash = (key: string) => `${TASKS_HASH}/${key}`
// The key of the open task, or undefined on the list. A key never names a path: the page only compares it with the keys of the list.
export function keyOfHash(hash: string): string | undefined {
  if (!hash.startsWith(TASKS_HASH + '/')) return undefined
  try {
    return decodeURIComponent(hash.slice(TASKS_HASH.length + 1)) || undefined
  } catch {
    return undefined
  }
}

export interface TasksPayload {
  envId: string
  tasks: Task[]
  homes: HomeInfo[]
  errors: string[]
}
export const tasksKey = ['tasks'] as const

export async function fetchTasks(fetchFn: typeof fetch = fetch): Promise<TasksPayload> {
  const res = await fetchFn('/api/tasks')
  if (!res.ok) throw new Error(`tasks request failed: ${res.status}`)
  return (await res.json()) as TasksPayload
}

// The page polls at the refresh interval of the settings. A backlog changes a few times an hour, so no stream is needed.
export function useTasks() {
  const { refresh } = useSettings()
  return useQuery({ queryKey: tasksKey, queryFn: () => fetchTasks(), refetchInterval: REFRESH_MS[refresh], refetchOnWindowFocus: false })
}

export const STATE_ORDER: readonly TaskState[] = ['in_flight', 'held', 'queued', 'done']
export const STATE_WORDS: Record<TaskState, string> = { in_flight: 'In flight', held: 'Held for the captain', queued: 'Queued', done: 'Done' }
// The antd tag colour and a glyph of each state, so the state reads without colour too.
export const STATE_LOOK: Record<TaskState, { color: string; glyph: string }> = {
  in_flight: { color: 'green', glyph: '●' },
  held: { color: 'gold', glyph: '‖' }, // not U+23F8, which many systems draw as a colour emoji
  queued: { color: 'default', glyph: '○' },
  done: { color: 'blue', glyph: '✓' },
}
// Assumed words for the tasks-axi priority numbers 0 to 4. The backlog stores only the number.
export const PRIORITY_WORDS = ['Highest', 'High', 'Medium', 'Low', 'Lowest'] as const
export const priorityWord = (p: number | undefined) => (p === undefined ? undefined : (PRIORITY_WORDS[p] ?? String(p)))
export const TYPE_HINT = 'ship: a code change delivered as a PR. scout: an investigation that delivers a report.'

export interface Filters {
  query: string
  states: TaskState[] // empty means every state
  mate?: string // undefined means every second mate
  tags: string[] // empty means every tag. A task matches when it has at least one of them.
  waiting: boolean
}
export const NO_FILTERS: Filters = { query: '', states: [], tags: [], waiting: false }
export const isFiltered = (f: Filters) => f.query.trim() !== '' || f.states.length > 0 || f.mate !== undefined || f.tags.length > 0 || f.waiting

export function matches(t: Task, f: Filters): boolean {
  const q = f.query.trim().toLowerCase()
  if (q && ![t.id, t.title, t.mate ?? '', ...t.tags].some((s) => s.toLowerCase().includes(q))) return false
  if (f.states.length && !f.states.includes(t.state)) return false
  if (f.mate !== undefined && t.mate !== f.mate) return false
  if (f.tags.length && !t.tags.some((g) => f.tags.includes(g))) return false
  if (f.waiting && !t.waiting) return false
  return true
}

// The groups in the fixed state order, each with its tasks in backlog order. An empty group is left out.
export function groupTasks(tasks: readonly Task[]): { state: TaskState; tasks: Task[] }[] {
  return STATE_ORDER.map((state) => ({ state, tasks: tasks.filter((t) => t.state === state) })).filter((g) => g.tasks.length > 0)
}
// The visible order: the order of the rows on screen, which previous and next follow.
export const visibleTasks = (tasks: readonly Task[], f: Filters) => groupTasks(tasks.filter((t) => matches(t, f))).flatMap((g) => g.tasks)

// The second mates of the data with their task counts, sorted by name. Workers are not assignees here.
export function matesOf(tasks: readonly Task[]): { mate: string; count: number }[] {
  const n = new Map<string, number>()
  for (const t of tasks) if (t.mate) n.set(t.mate, (n.get(t.mate) ?? 0) + 1)
  return [...n].sort(([a], [b]) => a.localeCompare(b)).map(([mate, count]) => ({ mate, count }))
}
export const tagsOf = (tasks: readonly Task[]) => [...new Set(tasks.flatMap((t) => t.tags))].sort()
export const countBy = (tasks: readonly Task[], state: TaskState) => tasks.filter((t) => t.state === state).length

// The place of the open task for previous and next. A task opened by its hash may be outside the visible list: then the order is
// the full list, so the buttons still work.
export function placeOf(visible: readonly Task[], all: readonly Task[], key: string) {
  const order = visible.some((t) => t.key === key) ? visible : groupTasks(all).flatMap((g) => g.tasks)
  const i = order.findIndex((t) => t.key === key)
  return { index: i, total: order.length, prev: i > 0 ? order[i - 1] : undefined, next: i >= 0 && i < order.length - 1 ? order[i + 1] : undefined }
}

const two = (n: number) => String(n).padStart(2, '0')
// A status line time is in milliseconds, as the record parser gives it. It shows as the local date and minute.
export function atText(at: number | null): string | undefined {
  if (at === null || !Number.isFinite(at)) return undefined
  const d = new Date(at)
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`
}
// Only http and https open as links. The server drops other schemes too. This is the second guard.
export const isWebUrl = (url: string | undefined): url is string => !!url && /^https?:\/\//i.test(url)
