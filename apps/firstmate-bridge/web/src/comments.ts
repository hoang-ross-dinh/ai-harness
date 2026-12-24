// The data layer and the pure logic of the task comments: the calls to the Bridge server, the query keys and the texts. The page only
// draws what these return. Every call goes through the routes of the Bridge: the server runs the comment command, and the page never
// writes a record.
import { useQuery } from '@tanstack/react-query'
import { tasksKey, type HomeInfo } from './tasks'

export interface Comment {
  id: string
  text: string
  state: 'saved' | 'sent'
  locked: boolean
  created_at: string
  sent_at: string | null
  edited: boolean
  saving?: boolean // set by the page only, while the write of this comment runs. The server never sends it.
}
export interface Thread extends Comment {
  status: 'open' | 'resolved'
  replies: Comment[]
  statusSaving?: boolean // set by the page only, while a Mark resolved or Reopen runs
}
// The answer of an add: the thread of the comment, and the comment itself as stored.
export interface AddResult {
  task: string
  thread: string
  comment: Comment
}
export interface UnsentTask {
  task: string
  title: string
  comments: { id: string; thread: string; kind: 'thread' | 'reply'; text: string }[]
}
export interface Unsent {
  count: number
  pending: boolean
  tasks: UnsentTask[]
}
export interface SendResult {
  outcome: 'sent' | 'nothing'
  count: number
  tasks: number
  sent_at?: string
  remaining?: number
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

// The write header and the JSON type are what the server guard asks of a write. A page of another origin cannot send them.
export const writeInit = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json', 'X-Bridge-Write': '1' },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
})

async function call<T>(path: string, init?: RequestInit, fetchFn: typeof fetch = fetch): Promise<T> {
  const res = await fetchFn(path, init)
  const body = (await res.json().catch(() => undefined)) as { error?: { message?: string } } | undefined
  if (!res.ok) throw new ApiError(body?.error?.message ?? `The request failed: ${res.status}`, res.status)
  return body as T
}

const taskPath = (key: string) => `/api/tasks/${encodeURIComponent(key)}`
export const commentsKey = (key: string) => ['comments', key] as const
export const unsentKey = (home: string) => ['unsent', home] as const

export async function fetchThreads(key: string, fetchFn?: typeof fetch): Promise<Thread[]> {
  const body = await call<{ tasks: { threads: Thread[] }[] }>(`${taskPath(key)}/comments`, undefined, fetchFn)
  return body.tasks[0]?.threads ?? []
}
export const addComment = (key: string, text: string, replyTo?: string, fetchFn?: typeof fetch) => call<AddResult>(`${taskPath(key)}/comments`, writeInit('POST', { text, ...(replyTo ? { replyTo } : {}) }), fetchFn)
export const editComment = (key: string, id: string, text: string, fetchFn?: typeof fetch) => call(`${taskPath(key)}/comments/${id}`, writeInit('PUT', { text }), fetchFn)
export const deleteComment = (key: string, id: string, fetchFn?: typeof fetch) => call(`${taskPath(key)}/comments/${id}`, writeInit('DELETE'), fetchFn)
export const setThreadStatus = (key: string, id: string, status: 'open' | 'resolved', fetchFn?: typeof fetch) => call(`${taskPath(key)}/threads/${id}`, writeInit('PUT', { status }), fetchFn)
export const fetchUnsent = (home: string, fetchFn?: typeof fetch) => call<Unsent>(`/api/homes/${encodeURIComponent(home)}/unsent`, undefined, fetchFn)
export const sendHome = (home: string, fetchFn?: typeof fetch) => call<SendResult>(`/api/homes/${encodeURIComponent(home)}/send`, writeInit('POST'), fetchFn)

export const useThreads = (key: string, enabled: boolean) => useQuery({ queryKey: commentsKey(key), queryFn: () => fetchThreads(key), enabled })

// The counts of one task, from its threads. A thread is open until it is resolved. A comment is unsent while it is saved.
export function countThreads(threads: readonly Thread[]) {
  let unsent = 0
  for (const t of threads) for (const c of [t, ...t.replies]) if (c.state === 'saved' && !c.saving) unsent++
  return { threads: threads.length, open: threads.filter((t) => t.status === 'open').length, unsent }
}

// Edit and Delete follow `locked`, not `state`: a saved comment of an unfinished Send is locked too.
export const canEdit = (c: Comment) => !c.locked && !c.saving
// A thread with a reply cannot be deleted, as the comment command rules.
export const canDelete = (c: Comment, replies: number) => !c.locked && !c.saving && replies === 0

// The server words the note and names the home. This line is only for a home the page does not know.
export const OFF_FALLBACK = 'Comments are off for this home. Reload this page.'

export const MAIN_HOME = '_main'
// "the first mate" for the main home and "the <id> mate" for a second mate.
export const mateWords = (home: Pick<HomeInfo, 'id' | 'label'>) => (home.id === MAIN_HOME ? 'the first mate' : `the ${home.label} mate`)
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
export const sendLabel = (home: HomeInfo) => `Send ${plural(home.unsent ?? 0, 'comment')} to ${mateWords(home)}`
export const NOTHING_UNSENT = 'No unsent comments'

// The homes that the header offers a Send for: comments on and at least one unsent or saving comment. A home with a comment that
// still saves is in the list, so the captain sees the comment and knows that Send waits for it.
export const sendHomes = (homes: readonly HomeInfo[], saving: Readonly<Record<string, number>> = {}) => homes.filter((h) => h.comments === 'on' && ((h.unsent ?? 0) > 0 || (saving[h.id] ?? 0) > 0))
export const savingNote = (n: number) => `Waiting for ${plural(n, 'comment')} to finish saving.`

const two = (n: number) => String(n).padStart(2, '0')
// A time of the command is UTC text. It shows as the local hour and minute.
export function clock(iso: string | null | undefined): string | undefined {
  if (!iso) return undefined
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? undefined : `${two(d.getHours())}:${two(d.getMinutes())}`
}
export function sentLine(home: HomeInfo, r: SendResult): string {
  const at = clock(r.sent_at)
  const rest = r.remaining ? ` ${plural(r.remaining, 'comment')} stay saved for the next Send.` : ''
  return `Sent ${plural(r.count, 'comment')} to ${mateWords(home)}${at ? ` at ${at}` : ''} as one message.${rest}`
}
