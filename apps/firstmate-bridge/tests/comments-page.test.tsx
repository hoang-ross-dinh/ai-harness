// The comment logic of the page and its views drawn as static markup on synthetic threads, homes and tasks.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { Task } from '../server/crew/records/record-tasks'
import { addComment, OFF_FALLBACK, canDelete, canEdit, clock, countThreads, deleteComment, fetchThreads, mateWords, sendHomes, sendLabel, sentLine, setThreadStatus, writeInit, type Comment, type Thread } from '../web/src/comments'
import { CommentsPanel, CommentsView, COMPOSER_HINT, NO_COMMENTS, type CommentsViewProps } from '../web/src/CommentsSection'
import { FAILED_NOTE, SendBarView, SendPanelView } from '../web/src/SendBar'
import { detailRows, TaskDetail } from '../web/src/TaskModal'
import { COMMENT_NOTE, READ_ONLY_NOTE, TasksView, type TasksViewProps } from '../web/src/TasksPage'
import type { HomeInfo } from '../web/src/tasks'

const wrap = (node: ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>)
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ')

const comment = (id: string, patch: Partial<Comment> = {}): Comment => ({ id, text: `Text of ${id}`, state: 'saved', locked: false, created_at: '2026-12-01T08:00:00Z', sent_at: null, edited: false, ...patch })
const thread = (id: string, patch: Partial<Thread> = {}): Thread => ({ ...comment(id), status: 'open', replies: [], ...patch })
const home = (id: string, patch: Partial<HomeInfo> = {}): HomeInfo => ({ id, label: id, comments: 'on', unsent: 0, ...patch })
const noop = () => undefined
const actions: Omit<CommentsViewProps, 'threads'> = { back: () => [], take: noop, onAdd: noop, onEdit: noop, onDelete: noop, onThread: noop }
const view = (threads: Thread[], patch: Partial<CommentsViewProps> = {}) => wrap(<CommentsView threads={threads} {...actions} {...patch} />)

describe('comment rules', () => {
  it('counts threads, open threads and unsent comments, replies included', () => {
    const ts = [thread('c-1', { replies: [comment('c-2'), comment('c-3', { state: 'sent', locked: true })] }), thread('c-4', { status: 'resolved', state: 'sent', locked: true })]
    expect(countThreads(ts)).toEqual({ threads: 2, open: 1, unsent: 2 })
  })

  it('offers Edit by `locked`, not by state, and Delete only for an unlocked comment with no reply', () => {
    const lockedSaved = comment('c-1', { locked: true })
    expect([canEdit(comment('c-2')), canEdit(lockedSaved), canEdit(comment('c-3', { state: 'sent', locked: true }))]).toEqual([true, false, false])
    expect([canDelete(comment('c-2'), 0), canDelete(comment('c-2'), 1), canDelete(lockedSaved, 0)]).toEqual([true, false, false])
  })

  it('words the Send button for the first mate and for a second mate, one comment or many', () => {
    expect(sendLabel(home('_main', { label: 'first mate', unsent: 2 }))).toBe('Send 2 comments to the first mate')
    expect(sendLabel(home('reef', { unsent: 1 }))).toBe('Send 1 comment to the reef mate')
    expect(mateWords(home('cove'))).toBe('the cove mate')
  })

  it('offers a Send for the homes with comments on and unsent comments only', () => {
    const homes = [home('a', { unsent: 2 }), home('b', { unsent: 0 }), home('c', { comments: 'off', reason: 'no-script' }), home('d', { unsent: 1 })]
    expect(sendHomes(homes).map((h) => h.id)).toEqual(['a', 'd'])
  })

  it('words the line of a finished Send, with the time and the comments left for the next Send', () => {
    const line = sentLine(home('reef'), { outcome: 'sent', count: 3, tasks: 2, sent_at: '2026-12-01T08:15:00Z', remaining: 0 })
    expect(line).toMatch(/^Sent 3 comments to the reef mate at \d\d:\d\d as one message\.$/)
    expect(sentLine(home('reef'), { outcome: 'sent', count: 1, tasks: 1, remaining: 2 })).toBe('Sent 1 comment to the reef mate as one message. 2 comments stay saved for the next Send.')
  })

  it('shows a time as local hour and minute, and nothing for a missing or bad time', () => {
    expect(clock('2026-12-01T08:15:00Z')).toMatch(/^\d\d:\d\d$/)
    expect([clock(null), clock(undefined), clock('not a time')]).toEqual([undefined, undefined, undefined])
  })
})

describe('comment calls', () => {
  const ok = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }))

  it('sends the write header and a JSON body, and encodes the key', async () => {
    const f = ok({ ok: true })
    await addComment('reef:t-one', 'Hello', 'c-1', f as unknown as typeof fetch)
    expect(f).toHaveBeenCalledWith('/api/tasks/reef%3At-one/comments', { method: 'POST', headers: { 'content-type': 'application/json', 'X-Bridge-Write': '1' }, body: '{"text":"Hello","replyTo":"c-1"}' })
    expect(writeInit('DELETE')).toEqual({ method: 'DELETE', headers: { 'content-type': 'application/json', 'X-Bridge-Write': '1' } })
  })

  it('puts the status of a thread in the body and deletes by comment id', async () => {
    const f = ok({})
    await setThreadStatus('t-one', 'c-1', 'resolved', f as unknown as typeof fetch)
    await deleteComment('t-one', 'c-2', f as unknown as typeof fetch)
    expect(f.mock.calls.map((c) => [(c as unknown[])[0], ((c as unknown[])[1] as RequestInit).method])).toEqual([['/api/tasks/t-one/threads/c-1', 'PUT'], ['/api/tasks/t-one/comments/c-2', 'DELETE']])
  })

  it('reads the threads of one task, and throws the message of the server on an error', async () => {
    expect(await fetchThreads('t-one', ok({ tasks: [{ task: 't-one', title: 'T', threads: [thread('c-1')] }] }) as unknown as typeof fetch)).toHaveLength(1)
    expect(await fetchThreads('t-one', ok({ tasks: [] }) as unknown as typeof fetch)).toEqual([])
    await expect(addComment('t-one', 'x', undefined, ok({ error: { code: 'locked', message: 'The comment is sent.' } }, 409) as unknown as typeof fetch)).rejects.toThrow('The comment is sent.')
  })
})

describe('comments section', () => {
  it('says there is no comment and shows the box with the hint', () => {
    const h = view([])
    expect(text(h)).toContain(NO_COMMENTS)
    expect(text(h)).toContain(COMPOSER_HINT)
    expect(h).toContain('aria-label="New comment"')
    expect(text(h)).toContain('0 threads · 0 open · 0 unsent')
  })

  it('shows Saved and Sent as a word and an icon, with the Edit and Delete buttons only for an unlocked comment', () => {
    const h = view([thread('c-1'), thread('c-2', { state: 'sent', locked: true, sent_at: '2026-12-01T09:00:00Z' }), thread('c-3', { locked: true })])
    const item = (id: string) => new RegExp(`data-comment="${id}".*?(?=data-comment=|$)`, 's').exec(h)![0]
    expect(item('c-1')).toContain('data-comment-state="saved"')
    expect(item('c-1')).toMatch(/>Edit<.*>Delete</s)
    expect(text(item('c-2'))).toMatch(/Sent \d\d:\d\d/)
    expect(item('c-2')).toContain('data-comment-state="sent"')
    expect(item('c-2')).not.toMatch(/>Edit<|>Delete</)
    expect(text(item('c-3'))).toContain('Saved · Send pending')
    expect(item('c-3')).not.toMatch(/>Edit<|>Delete</)
    expect(h).toMatch(/<svg/)
  })

  it('shows no Delete on a thread with a reply, and marks an edited comment', () => {
    const h = view([thread('c-1', { edited: true, replies: [comment('c-2')] })])
    const root = /data-comment="c-1".*?(?=data-comment="c-2")/s.exec(h)![0]
    expect(root).toContain('>Edit<')
    expect(root).not.toContain('>Delete<')
    expect(text(root)).toContain('edited')
    expect(/data-comment="c-2".*/s.exec(h)![0]).toContain('>Delete<')
  })

  it('draws a resolved thread collapsed with Show thread, and an open thread with Mark resolved', () => {
    const h = view([thread('c-1', { status: 'resolved' }), thread('c-2')])
    const resolved = /data-thread="c-1".*?(?=data-thread="c-2")/s.exec(h)![0]
    expect(resolved).toContain('data-thread-status="resolved"')
    expect(text(resolved)).toContain('Show thread')
    expect(text(resolved)).toContain('Reopen')
    expect(resolved).not.toContain('data-comment="c-1"')
    expect(text(/data-thread="c-2".*/s.exec(h)![0])).toContain('Mark resolved')
  })

  it('draws comment text as characters, not as markup', () => {
    const h = view([thread('c-1', { text: '<img src=x onerror=alert(1)> <b>bold</b>' })])
    expect(h).not.toContain('<img')
    expect(h).not.toContain('<b>')
    expect(h).toContain('&lt;b&gt;bold&lt;/b&gt;')
  })

  it('shows the error of a failed write', () => {
    expect(text(view([], { errors: [{ id: 'p-1', title: 'The comment was not saved.', message: 'The comment is sent.' }] }))).toContain('The comment is sent.')
  })

  it('shows one line with the reason, and no box, for a home with comments off', () => {
    const note = 'Comments are off for m. It keeps its tasks in a markdown backlog, and comments need beads. Set backend = "beads" in its .tasks.toml, then reload this page.'
    const off = wrap(<CommentsPanel taskKey="t-one" home={home('m', { comments: 'off', reason: 'not-beads', note })} />)
    expect(text(off).trim()).toBe(note)
    expect(off).not.toContain('textarea')
    expect(text(wrap(<CommentsPanel taskKey="t-one" home={home('m', { comments: 'off', reason: 'no-script' })} />)).trim()).toBe(OFF_FALLBACK)
  })
})

describe('send controls', () => {
  const open = () => undefined
  it('shows one disabled button when no home has an unsent comment', () => {
    const h = wrap(<SendBarView homes={[home('a'), home('b', { unsent: 0 })]} failed={[]} onOpen={open} />)
    expect(h).toMatch(/<button[^>]*disabled[^>]*>.*No unsent comments/s)
    expect(h).not.toContain('data-send-group')
  })

  it('shows one group for each home with unsent comments, and the failure note for a failed home', () => {
    const homes = [home('_main', { label: 'first mate', unsent: 2 }), home('reef', { unsent: 5 }), home('cove', { unsent: 0 })]
    const h = wrap(<SendBarView homes={homes} failed={['reef']} onOpen={open} />)
    expect([...h.matchAll(/data-send-group="([^"]+)"/g)].map((m) => m[1])).toEqual(['_main', 'reef'])
    expect(text(h)).toContain('Send 2 comments to the first mate')
    expect(text(h)).toContain('Send 5 comments to the reef mate')
    expect(h.split(FAILED_NOTE)).toHaveLength(2)
    expect(h).not.toContain('No unsent comments')
  })

  it('shows the line of the last Send', () => {
    expect(text(wrap(<SendBarView homes={[]} failed={[]} line="Sent 2 comments to the reef mate as one message." onOpen={open} />))).toContain('Sent 2 comments to the reef mate as one message.')
  })

  const panel = (patch: Partial<Parameters<typeof SendPanelView>[0]> = {}) =>
    wrap(
      <SendPanelView
        home={home('reef', { unsent: 2 })}
        unsent={{ count: 2, pending: false, tasks: [{ task: 't-one', title: 'First task', comments: [{ id: 'c-1', thread: 'c-1', kind: 'thread', text: 'A question' }, { id: 'c-2', thread: 'c-1', kind: 'reply', text: 'A follow-up' }] }] }}
        loading={false}
        sending={false}
        onCancel={open}
        onSend={open}
        {...patch}
      />,
    )

  it('lists the comments by task and asks before it sends', () => {
    const t = text(panel())
    expect(t).toContain('Send 2 comments to the reef mate?')
    expect(t).toContain('The reef mate gets all of them as one message.')
    expect(t).toContain('t-one First task')
    expect(t).toContain('A question')
    expect(t).toContain('Reply: A follow-up')
    expect(panel()).toMatch(/>Send<\/span>/)
  })

  it('shows Try again with the error after a failed Send, and the earlier unfinished Send', () => {
    const h = panel({ sendError: 'The comment command failed.' })
    expect(text(h)).toContain('The comment command failed.')
    expect(h).toMatch(/>Try again<\/span>/)
    expect(panel({ unsent: { count: 1, pending: true, tasks: [] } })).toContain('data-send-pending')
  })

  it('shows each comment as Sending and disables Cancel while the Send runs', () => {
    const h = panel({ sending: true })
    expect(h.split('Sending').length - 1).toBe(2)
    expect(h).toMatch(/<button[^>]*disabled[^>]*>(?:(?!<button).)*Cancel/s)
  })

  it('has no Send for an empty list', () => {
    expect(panel({ unsent: { count: 0, pending: false, tasks: [] } })).toMatch(/<button[^>]*disabled[^>]*>(?:(?!<button).)*Send/s)
  })
})

describe('tasks page with comments', () => {
  const mk = (key: string, patch: Partial<Task & { home: string; comments: { open: number; unsent: number } }> = {}): Task =>
    ({ key, id: key, title: `Title of ${key}`, state: 'queued', tags: [], waiting: false, options: [], refs: { mrs: [], docs: [], chats: [], links: [] }, linked: { blockedBy: [], blocks: [], subItems: [] }, history: [], ...patch }) as Task
  const page = (p: Partial<TasksViewProps['payload'] & object>) =>
    wrap(<TasksView hash="#/tasks" loading={false} updated={0} onRetry={() => undefined} payload={{ envId: 'e', tasks: [], homes: [], errors: [], ...p }} />)

  it('shows the counts on each row of a comment home, the Send bar and the comment note', () => {
    const h = page({
      tasks: [mk('t-one', { home: 'reef', comments: { open: 2, unsent: 3 } }), mk('t-two', { home: 'reef', comments: { open: 0, unsent: 0 } }), mk('t-three', { home: 'md' })],
      homes: [home('reef', { unsent: 3 }), home('md', { comments: 'off', reason: 'not-beads' })],
    })
    const row = (k: string) => text(new RegExp(`data-task-row="${k}".*?</a>`, 's').exec(h)![0])
    expect(row('t-one')).toContain('2 open')
    expect(row('t-one')).toContain('3 unsent')
    expect(row('t-two')).toContain('0 open')
    expect(row('t-two')).not.toContain('unsent')
    expect(row('t-three')).not.toContain('open')
    expect(h).toContain(COMMENT_NOTE)
    expect(h).not.toContain(READ_ONLY_NOTE)
    expect(text(h)).toContain('Send 3 comments to the reef mate')
  })

  it('shows the read-only note and no Send bar when no home has comments', () => {
    const h = page({ tasks: [mk('t-one', { home: 'md' })], homes: [home('md', { comments: 'off', reason: 'not-beads' })] })
    expect(h).toContain(READ_ONLY_NOTE)
    expect(h).not.toContain('data-send-bar')
  })

  it('draws the Comments section between Linked work items and History in the modal', () => {
    const h = text(wrap(<TaskDetail task={mk('t-one')} place={{ index: 0, total: 1 }} sheet={false} onClose={() => undefined} onLinked={() => undefined} comments={<span>COMMENT SLOT</span>} />))
    const at = ['Linked work items', 'COMMENT SLOT', 'History'].map((s) => h.indexOf(s))
    expect(at.every((n, i) => n > 0 && (i === 0 || n > at[i - 1]!))).toBe(true)
    expect(text(wrap(<TaskDetail task={mk('t-one')} place={{ index: 0, total: 1 }} sheet={false} onClose={() => undefined} onLinked={() => undefined} />))).not.toContain('COMMENT SLOT')
    expect(detailRows(mk('t-one'), () => undefined)).toEqual([])
  })
})
