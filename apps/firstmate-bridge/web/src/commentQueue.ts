// The write queue of the task comments. A write shows on the page at once and the call to the Bridge runs in the background. This
// file keeps the writes that are still running, so a slow save never holds the page. It lives outside React: a write that is running
// when the captain closes the task drawer ends in the same way, and a failed text waits here until its box is drawn again.
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import { addComment, commentsKey, deleteComment, editComment, setThreadStatus, type AddResult, type Comment, type Thread } from './comments'
import { tasksKey, type TasksPayload } from './tasks'

export type Write =
  | { kind: 'add'; text: string; replyTo?: string; thread?: string; comment?: Comment }
  | { kind: 'edit'; target: string; text: string }
  | { kind: 'delete'; target: string }
  | { kind: 'status'; target: string; status: 'open' | 'resolved' }
// `saving` is a write that waits for the Bridge. `landed` is a write that the Bridge accepted and the page keeps on show for one
// tick, until the stored comments carry it too.
export type Op = Write & { id: string; key: string; home: string; at: string; phase: 'saving' | 'landed' }
export interface Back {
  id: string
  key: string
  scope: string
  text: string
}
export interface QueueError {
  id: string
  key: string
  scope: string
  title: string
  message: string
}
export interface QueueState {
  ops: readonly Op[]
  back: readonly Back[]
  errors: readonly QueueError[]
}

// Where a text goes back to when its write fails: the new-comment box, the reply box of a thread or the edit box of a comment.
export const NEW_SCOPE = 'new'
export const replyScope = (thread: string) => `reply:${thread}`
export const editScope = (comment: string) => `edit:${comment}`

const mapComments = (threads: Thread[], f: (c: Comment) => Comment): Thread[] => threads.map((t) => ({ ...t, ...f(t), replies: t.replies.map(f) }))

// The stored threads with the writes laid over them. A pure function: the page draws what it returns.
export function applyOps(threads: readonly Thread[], ops: readonly Op[]): Thread[] {
  let out = threads.map((t) => ({ ...t, replies: [...t.replies] }))
  const has = (id: string) => out.some((t) => t.id === id || t.replies.some((r) => r.id === id))
  for (const op of ops) {
    const saving = op.phase === 'saving'
    if (op.kind === 'add') {
      const c: Comment = op.comment ?? { id: op.id, text: op.text, state: 'saved', locked: false, created_at: op.at, sent_at: null, edited: false }
      // The stored list may carry the comment already (the cache was patched, the write is not yet dropped).
      if (has(c.id)) continue
      const shown = saving ? { ...c, saving: true } : c
      if (op.replyTo) out.find((t) => t.id === op.replyTo)?.replies.push(shown)
      else out.push({ ...shown, status: 'open', replies: [] })
    } else if (op.kind === 'edit') {
      out = mapComments(out, (c) => (c.id === op.target ? { ...c, text: op.text, edited: true, saving } : c))
    } else if (op.kind === 'delete') {
      out = out.filter((t) => t.id !== op.target).map((t) => ({ ...t, replies: t.replies.filter((r) => r.id !== op.target) }))
    } else {
      out = out.map((t) => (t.id === op.target ? { ...t, status: op.status, statusSaving: saving } : t))
    }
  }
  return out
}

export const opsOf = (s: QueueState, key: string) => s.ops.filter((o) => o.key === key)
export const errorsOf = (s: QueueState, key: string) => s.errors.filter((e) => e.key === key)
export const backOf = (s: QueueState, key: string, scope: string) => s.back.filter((b) => b.key === key && b.scope === scope).map((b) => b.text)
// The writes that still wait for the Bridge, for each home. A Send waits for them.
export function savingByHome(s: QueueState): Record<string, number> {
  const out: Record<string, number> = {}
  for (const o of s.ops) if (o.phase === 'saving') out[o.home] = (out[o.home] ?? 0) + 1
  return out
}
// A box that gets a failed text back keeps what the captain typed since: the failed text goes first, a blank line apart.
export const mergeBack = (typed: string, back: readonly string[]) => [...back, typed].filter((t) => t.trim() !== '').join('\n\n')

const scopeOf = (w: Write) => (w.kind === 'add' ? (w.replyTo ? replyScope(w.replyTo) : NEW_SCOPE) : `${w.kind}:${w.target}`)
const TITLES: Record<string, string> = {
  new: 'The comment was not saved. Your text is back in the New comment box.',
  reply: 'The reply was not saved. Your text is back in the Reply box.',
  edit: 'The edit was not saved. Your text is back in the edit box.',
  delete: 'The comment was not deleted. It is back in the list.',
  status: 'The thread was not changed. It is back as it was.',
}
const titleOf = (w: Write) => TITLES[w.kind === 'add' ? (w.replyTo ? 'reply' : 'new') : w.kind] ?? 'The write failed.'

export interface CommentQueue {
  getSnapshot: () => QueueState
  subscribe: (l: () => void) => () => void
  write: (w: Write & { key: string; home: string }) => void
  take: (key: string, scope: string) => void
  dismiss: (id: string) => void
}

export function createCommentQueue(qc: QueryClient, fetchFn?: typeof fetch): CommentQueue {
  let state: QueueState = { ops: [], back: [], errors: [] }
  const listeners = new Set<() => void>()
  const set = (next: Partial<QueueState>) => {
    state = { ...state, ...next }
    for (const l of listeners) l()
  }
  const drop = (id: string) => set({ ops: state.ops.filter((o) => o.id !== id) })
  let n = 0
  // One write runs at a time for each home, so the comments keep the order of the clicks. The command of the home takes a lock
  // anyway, and the lock does not keep an order.
  const tails = new Map<string, Promise<void>>()

  const call = async (op: Op): Promise<AddResult | undefined> => {
    if (op.kind === 'add') return addComment(op.key, op.text, op.replyTo, fetchFn)
    if (op.kind === 'edit') await editComment(op.key, op.target, op.text, fetchFn)
    else if (op.kind === 'delete') await deleteComment(op.key, op.target, fetchFn)
    else await setThreadStatus(op.key, op.target, op.status, fetchFn)
    return undefined
  }

  const land = (op: Op, r: AddResult | undefined) => {
    const landed: Op = r && op.kind === 'add' ? { ...op, phase: 'landed', thread: r.thread, comment: r.comment } : { ...op, phase: 'landed' }
    set({ ops: state.ops.map((o) => (o.id === op.id ? landed : o)) })
    // The stored comments take the write at once, so the page does not wait for the read below. The read then makes them exact.
    qc.setQueryData<Thread[]>(commentsKey(op.key), (old) => old && applyOps(old, [landed]))
    if (op.kind === 'add') qc.setQueryData<TasksPayload>(tasksKey, (p) => p && { ...p, homes: p.homes.map((h) => (h.id === op.home && h.unsent !== undefined ? { ...h, unsent: h.unsent + 1 } : h)) })
    // The cache tells its observers one tick later. The write stays on show until then, and `applyOps` skips a comment that is stored.
    setTimeout(() => drop(op.id), 0)
    void qc.invalidateQueries({ queryKey: tasksKey })
    void qc.invalidateQueries({ queryKey: commentsKey(op.key), refetchType: 'all' })
  }

  const fail = (op: Op, e: unknown) => {
    const err: QueueError = { id: op.id, key: op.key, scope: scopeOf(op), title: titleOf(op), message: e instanceof Error ? e.message : 'The request failed.' }
    const text = op.kind === 'add' || op.kind === 'edit' ? op.text : undefined
    set({
      ops: state.ops.filter((o) => o.id !== op.id),
      errors: [...state.errors, err],
      back: text === undefined ? state.back : [...state.back, { id: op.id, key: op.key, scope: scopeOf(op), text }],
    })
  }

  return {
    getSnapshot: () => state,
    subscribe: (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    write: (w) => {
      const op = { ...w, id: `p-${++n}`, at: new Date().toISOString(), phase: 'saving' } as Op
      // A new write of the same place replaces the error of the failed one, so no old error stays next to a saved comment.
      set({ ops: [...state.ops, op], errors: state.errors.filter((e) => !(e.key === op.key && e.scope === scopeOf(op))) })
      const run = (tails.get(op.home) ?? Promise.resolve()).then(() => call(op).then((r) => land(op, r), (e) => fail(op, e)))
      tails.set(op.home, run)
    },
    take: (key, scope) => set({ back: state.back.filter((b) => !(b.key === key && b.scope === scope)) }),
    dismiss: (id) => set({ errors: state.errors.filter((e) => e.id !== id) }),
  }
}

// One queue for each query client, so a test with its own client has its own queue.
const queues = new WeakMap<QueryClient, CommentQueue>()
export const queueOf = (qc: QueryClient): CommentQueue => {
  let q = queues.get(qc)
  if (!q) queues.set(qc, (q = createCommentQueue(qc)))
  return q
}
export function useCommentQueue() {
  const queue = queueOf(useQueryClient())
  const state = useSyncExternalStore(queue.subscribe, queue.getSnapshot, queue.getSnapshot)
  return { queue, state }
}
