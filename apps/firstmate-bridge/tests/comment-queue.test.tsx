// The write queue of the task comments: a write shows at once, the call runs in the background, and a failed text is never lost.
// The calls go to a fake fetch that each test settles by hand, so a test sees the page state while a save is still running.
import { QueryClient } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { applyOps, backOf, createCommentQueue, editScope, errorsOf, mergeBack, NEW_SCOPE, opsOf, replyScope, savingByHome, type Op } from '../web/src/commentQueue'
import { commentsKey, sendHomes, type AddResult, type Comment, type Thread } from '../web/src/comments'
import { CommentsView } from '../web/src/CommentsSection'
import { SendBarView, SendPanelView } from '../web/src/SendBar'
import { tasksKey, type HomeInfo, type TasksPayload } from '../web/src/tasks'

const KEY = 'mate-a:t-one'
const comment = (id: string, patch: Partial<Comment> = {}): Comment => ({ id, text: `Text of ${id}`, state: 'saved', locked: false, created_at: '2026-12-01T08:00:00Z', sent_at: null, edited: false, ...patch })
const thread = (id: string, patch: Partial<Thread> = {}): Thread => ({ ...comment(id), status: 'open', replies: [], ...patch })
const home = (id: string, patch: Partial<HomeInfo> = {}): HomeInfo => ({ id, label: id, comments: 'on', unsent: 0, ...patch })
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

interface Call {
  method: string
  path: string
  body: { text?: string; replyTo?: string; status?: string }
  ok: (body: unknown) => void
  fail: (message: string, status?: number) => void
}
// A fetch that answers when the test says so. `calls` lists every request in the order that it began.
function fakeFetch() {
  const calls: Call[] = []
  const fetchFn = ((path: string, init?: RequestInit) =>
    new Promise<Response>((resolve) => {
      const answer = (status: number, body: unknown) => resolve({ ok: status < 400, status, json: async () => body } as Response)
      calls.push({
        method: init?.method ?? 'GET',
        path,
        body: init?.body ? JSON.parse(String(init.body)) : {},
        ok: (body) => answer(200, body),
        fail: (message, status = 500) => answer(status, { error: { message } }),
      })
    })) as typeof fetch
  return { calls, fetchFn }
}
const tick = () => new Promise((r) => setTimeout(r, 10))

function setup(threads: Thread[] = [thread('c-1')], homes: HomeInfo[] = [home('mate-a', { unsent: 1 }), home('mate-b')]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, queryFn: ({ queryKey }) => Promise.resolve(qc.getQueryData(queryKey)) } } })
  qc.setQueryData(commentsKey(KEY), threads)
  qc.setQueryData<TasksPayload>(tasksKey, { envId: 'e', tasks: [], homes, errors: [] })
  const { calls, fetchFn } = fakeFetch()
  const queue = createCommentQueue(qc, fetchFn)
  const shown = () => applyOps(qc.getQueryData<Thread[]>(commentsKey(KEY)) ?? [], opsOf(queue.getSnapshot(), KEY))
  return { qc, queue, calls, shown }
}
const w = { key: KEY, home: 'mate-a' }
const added = (id: string, t: string, thread = id): AddResult => ({ task: 't-one', thread, comment: comment(id, { text: t }) })

describe('a new comment', () => {
  it('shows with a Saving mark before the call answers, and the call has not been answered', async () => {
    const { queue, calls, shown } = setup()
    queue.write({ ...w, kind: 'add', text: 'First *note*' })
    // No await: the state changed in the same tick as the click.
    const t = shown().at(-1)
    expect(t).toMatchObject({ text: 'First *note*', saving: true, status: 'open' })
    await tick()
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ method: 'POST', path: '/api/tasks/mate-a%3At-one/comments' })
    expect(savingByHome(queue.getSnapshot())).toEqual({ 'mate-a': 1 })
  })

  it('becomes the stored comment when the call answers, and counts as unsent in the header at once', async () => {
    const { qc, queue, calls, shown } = setup()
    queue.write({ ...w, kind: 'add', text: 'First' })
    await tick()
    calls[0]?.ok(added('c-2', 'First'))
    await tick()
    expect(queue.getSnapshot().ops).toEqual([])
    expect(savingByHome(queue.getSnapshot())).toEqual({})
    expect(shown().map((t) => [t.id, t.saving])).toEqual([['c-1', undefined], ['c-2', undefined]])
    expect(qc.getQueryData<Thread[]>(commentsKey(KEY))?.map((t) => t.id)).toEqual(['c-1', 'c-2'])
    expect(qc.getQueryData<TasksPayload>(tasksKey)?.homes.find((h) => h.id === 'mate-a')?.unsent).toBe(2)
  })

  it('never shows the comment twice while the stored list already has it', () => {
    const landed: Op = { id: 'p-1', key: KEY, home: 'mate-a', at: 'x', phase: 'landed', kind: 'add', text: 'First', thread: 'c-2', comment: comment('c-2', { text: 'First' }) }
    expect(applyOps([thread('c-1'), thread('c-2', { text: 'First' })], [landed]).map((t) => t.id)).toEqual(['c-1', 'c-2'])
  })

  it('puts the text back in the box and names the reason when the save fails', async () => {
    const { queue, calls, shown } = setup()
    queue.write({ ...w, kind: 'add', text: 'Do not lose me' })
    await tick()
    calls[0]?.fail('The command is busy.')
    await tick()
    const s = queue.getSnapshot()
    expect(shown().map((t) => t.id)).toEqual(['c-1'])
    expect(backOf(s, KEY, NEW_SCOPE)).toEqual(['Do not lose me'])
    expect(errorsOf(s, KEY)).toMatchObject([{ title: 'The comment was not saved. Your text is back in the New comment box.', message: 'The command is busy.' }])
    expect(savingByHome(s)).toEqual({})
  })

  it('keeps every text when two comments are added and the first fails', async () => {
    const { queue, calls, shown } = setup()
    queue.write({ ...w, kind: 'add', text: 'First' })
    queue.write({ ...w, kind: 'add', text: 'Second' })
    // Both show at once. The second call waits, so the comments keep the order of the clicks.
    expect(shown().map((t) => t.text)).toEqual(['Text of c-1', 'First', 'Second'])
    await tick()
    expect(calls).toHaveLength(1)
    calls[0]?.fail('The command is busy.')
    await tick()
    expect(calls).toHaveLength(2)
    expect(calls[1]?.body.text).toBe('Second')
    expect(shown().map((t) => t.text)).toEqual(['Text of c-1', 'Second'])
    expect(backOf(queue.getSnapshot(), KEY, NEW_SCOPE)).toEqual(['First'])
    calls[1]?.ok(added('c-2', 'Second'))
    await tick()
    expect(shown().map((t) => t.text)).toEqual(['Text of c-1', 'Second'])
    expect(backOf(queue.getSnapshot(), KEY, NEW_SCOPE)).toEqual(['First'])
  })

  it('keeps the failed text for a box that is drawn later, as after the drawer closed', async () => {
    const { queue, calls } = setup()
    queue.write({ ...w, kind: 'add', text: 'Typed before closing' })
    await tick()
    // No view exists in this test, as when the captain closed the drawer. The queue still holds the write.
    calls[0]?.fail('Offline.')
    await tick()
    expect(backOf(queue.getSnapshot(), KEY, NEW_SCOPE)).toEqual(['Typed before closing'])
    queue.take(KEY, NEW_SCOPE)
    expect(backOf(queue.getSnapshot(), KEY, NEW_SCOPE)).toEqual([])
    expect(errorsOf(queue.getSnapshot(), KEY)).toHaveLength(1)
    queue.dismiss(errorsOf(queue.getSnapshot(), KEY)[0]!.id)
    expect(errorsOf(queue.getSnapshot(), KEY)).toEqual([])
  })

  it('drops the error of a failed write when the captain writes to the same box again', async () => {
    const { queue, calls } = setup()
    queue.write({ ...w, kind: 'add', text: 'Try one' })
    await tick()
    calls[0]?.fail('Offline.')
    await tick()
    expect(errorsOf(queue.getSnapshot(), KEY)).toHaveLength(1)
    queue.write({ ...w, kind: 'add', text: 'Try two' })
    expect(errorsOf(queue.getSnapshot(), KEY)).toEqual([])
    await tick()
    calls[1]?.ok(added('c-2', 'Try two'))
    queue.write({ ...w, kind: 'add', text: 'A reply', replyTo: 'c-1' })
    await tick()
    calls[2]?.fail('Offline again.')
    await tick()
    // The error of the reply box stays when the new-comment box writes again.
    queue.write({ ...w, kind: 'add', text: 'Try three' })
    expect(errorsOf(queue.getSnapshot(), KEY)).toHaveLength(1)
  })

  it('lets two homes save at the same time', async () => {
    const { queue, calls } = setup()
    queue.write({ ...w, kind: 'add', text: 'A' })
    queue.write({ key: 'mate-b:t-two', home: 'mate-b', kind: 'add', text: 'B' })
    await tick()
    expect(calls).toHaveLength(2)
    expect(savingByHome(queue.getSnapshot())).toEqual({ 'mate-a': 1, 'mate-b': 1 })
  })
})

describe('a reply', () => {
  it('shows under its thread with a Saving mark, and a failed reply goes back to the reply box of that thread', async () => {
    const { queue, calls, shown } = setup()
    queue.write({ ...w, kind: 'add', text: 'Reply text', replyTo: 'c-1' })
    expect(shown()[0]?.replies).toMatchObject([{ text: 'Reply text', saving: true }])
    await tick()
    expect(calls[0]?.body).toEqual({ text: 'Reply text', replyTo: 'c-1' })
    calls[0]?.fail('Gone.')
    await tick()
    expect(shown()[0]?.replies).toEqual([])
    expect(backOf(queue.getSnapshot(), KEY, replyScope('c-1'))).toEqual(['Reply text'])
    expect(errorsOf(queue.getSnapshot(), KEY)[0]?.title).toBe('The reply was not saved. Your text is back in the Reply box.')
  })
})

describe('edit, delete and resolve', () => {
  it('shows the new text at once, and a failed edit gives the new text back', async () => {
    const { queue, calls, shown } = setup()
    queue.write({ ...w, kind: 'edit', target: 'c-1', text: 'New words' })
    expect(shown()[0]).toMatchObject({ text: 'New words', edited: true, saving: true })
    await tick()
    calls[0]?.fail('Locked.')
    await tick()
    expect(shown()[0]).toMatchObject({ text: 'Text of c-1', edited: false })
    expect(backOf(queue.getSnapshot(), KEY, editScope('c-1'))).toEqual(['New words'])
  })

  it('hides a deleted comment at once and brings it back when the delete fails', async () => {
    const { queue, calls, shown } = setup([thread('c-1', { replies: [comment('c-2')] })])
    queue.write({ ...w, kind: 'delete', target: 'c-2' })
    expect(shown()[0]?.replies).toEqual([])
    await tick()
    calls[0]?.fail('Sent.')
    await tick()
    expect(shown()[0]?.replies.map((r) => r.id)).toEqual(['c-2'])
    expect(queue.getSnapshot().back).toEqual([])
    expect(errorsOf(queue.getSnapshot(), KEY)[0]?.title).toBe('The comment was not deleted. It is back in the list.')
  })

  it('shows the new thread status at once and restores it when the call fails', async () => {
    const { queue, calls, shown } = setup()
    queue.write({ ...w, kind: 'status', target: 'c-1', status: 'resolved' })
    expect(shown()[0]).toMatchObject({ status: 'resolved', statusSaving: true })
    await tick()
    calls[0]?.fail('No.')
    await tick()
    expect(shown()[0]?.status).toBe('open')
    expect(shown()[0]?.statusSaving).toBeFalsy()
  })

  it('keeps a landed edit and delete in the stored list', async () => {
    const { qc, queue, calls } = setup([thread('c-1', { replies: [comment('c-2')] })])
    queue.write({ ...w, kind: 'edit', target: 'c-2', text: 'Better' })
    await tick()
    calls[0]?.ok({})
    await tick()
    queue.write({ ...w, kind: 'delete', target: 'c-2' })
    await tick()
    calls[1]?.ok({})
    await tick()
    expect(qc.getQueryData<Thread[]>(commentsKey(KEY))?.[0]?.replies).toEqual([])
    expect(queue.getSnapshot().ops).toEqual([])
  })
})

describe('what the page draws', () => {
  const noop = () => undefined
  const view = (threads: Thread[]) => renderToStaticMarkup(<CommentsView threads={threads} back={() => []} take={noop} onAdd={noop} onEdit={noop} onDelete={noop} onThread={noop} />)

  it('draws a Saving mark and no Edit, Delete or Reply for a thread that still saves', () => {
    const h = view([thread('p-1', { saving: true, text: 'New one' })])
    expect(text(h)).toContain('Saving')
    expect(h).toContain('data-comment-state="saving"')
    expect(text(h)).toContain('New one')
    for (const word of ['Edit', 'Delete', 'Reply']) expect(text(h)).not.toMatch(new RegExp(`\\b${word}\\b`))
  })

  it('keeps Reply on a stored thread, turns off its Edit and Delete for a saving reply, and keeps the reply readable', () => {
    const h = view([thread('c-1', { locked: true, replies: [comment('p-2', { saving: true, text: 'Mine' })] })])
    expect(text(h)).toContain('Mine')
    expect(text(h)).toContain('Reply')
    expect(h.match(/>Edit</g) ?? []).toHaveLength(0)
    expect(h.match(/>Delete</g) ?? []).toHaveLength(0)
  })

  it('turns off Mark resolved while the status change saves', () => {
    expect(view([thread('c-1', { statusSaving: true })])).toMatch(/<button[^>]*disabled[^>]*>(?:<span>)?Mark resolved/)
  })

  it('does not count a saving comment as unsent', () => {
    expect(text(view([thread('c-1', { saving: true })]))).toContain('1 thread · 1 open · 0 unsent')
  })

  it('shows each error with its title and reason', () => {
    const h = renderToStaticMarkup(<CommentsView threads={[]} errors={[{ id: 'p-1', title: 'The comment was not saved.', message: 'Offline.' }]} back={() => []} take={noop} onAdd={noop} onEdit={noop} onDelete={noop} onThread={noop} />)
    expect(text(h)).toContain('The comment was not saved.')
    expect(text(h)).toContain('Offline.')
  })
})

describe('Send waits for a saving comment', () => {
  it('offers the Send of a home that has only a saving comment, with the button off and a note', () => {
    const homes = [home('mate-a', { unsent: 0 }), home('mate-b', { unsent: 0 })]
    expect(sendHomes(homes, { 'mate-a': 2 }).map((h) => h.id)).toEqual(['mate-a'])
    const h = renderToStaticMarkup(<SendBarView homes={homes} failed={[]} saving={{ 'mate-a': 2 }} onOpen={() => undefined} />)
    expect(text(h)).toContain('Waiting for 2 comments to finish saving.')
    expect(h).toMatch(/<button[^>]*disabled/)
  })

  it('keeps Send on in the bar for a home with nothing saving', () => {
    const h = renderToStaticMarkup(<SendBarView homes={[home('mate-a', { unsent: 1 })]} failed={[]} saving={{}} onOpen={() => undefined} />)
    expect(h).not.toMatch(/<button[^>]*disabled/)
  })

  it('turns off Send in the panel and says why', () => {
    const unsent = { count: 1, pending: false, tasks: [{ task: 't-one', title: 'One', comments: [{ id: 'c-1', thread: 'c-1', kind: 'thread' as const, text: 'x' }] }] }
    const props = { home: home('mate-a'), unsent, loading: false, sending: false, onCancel: vi.fn(), onSend: vi.fn() }
    const waiting = renderToStaticMarkup(<SendPanelView {...props} saving={1} />)
    expect(text(waiting)).toContain('Waiting for 1 comment to finish saving.')
    expect(waiting).toMatch(/<button[^>]*disabled[^>]*><span>Send<\/span>/)
    expect(renderToStaticMarkup(<SendPanelView {...props} />)).not.toMatch(/<button[^>]*disabled[^>]*><span>Send<\/span>/)
  })
})

describe('a text that comes back', () => {
  it('goes before what the captain typed since, with a blank line between', () => {
    expect(mergeBack('', ['Failed'])).toBe('Failed')
    expect(mergeBack('Newer', ['Failed one', 'Failed two'])).toBe('Failed one\n\nFailed two\n\nNewer')
    expect(mergeBack('  ', ['Failed'])).toBe('Failed')
  })
})
