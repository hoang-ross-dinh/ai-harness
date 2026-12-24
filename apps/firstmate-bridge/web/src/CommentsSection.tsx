// The Comments section of the task modal. A comment is the captain's own text, saved with the task by the comment command of the
// home. `CommentsView` is pure on its props, so a test renders it as static markup. `CommentsPanel` adds the calls.
// Comment text goes through React text only, never through HTML, so markup in a comment shows as characters.
// A write shows at once with a Saving mark and the call runs in the background (see commentQueue.ts). `CommentsView` gets the
// threads with the running writes already laid over them.
import { Alert, Button, Flex, Input, Spin, Tag, Typography, theme } from 'antd'
import { useEffect, useMemo, useRef, useState } from 'react'
import { applyOps, backOf, editScope, errorsOf, mergeBack, NEW_SCOPE, opsOf, replyScope, useCommentQueue, type QueueError } from './commentQueue'
import { canDelete, canEdit, clock, countThreads, OFF_FALLBACK, plural, useThreads, type Comment, type Thread } from './comments'
import { DiskIcon, PlaneIcon } from './icons'
import { Markdown } from './Markdown'
import type { HomeInfo } from './tasks'

export const NO_COMMENTS = 'No comments yet.'
export const COMPOSER_HINT = 'Plain text. Saved with the task. Nothing goes to the second mate until you press Send in the page header.'

// The state as a word and an icon, so it reads without colour. The Open or Resolved chip of a thread stays separate.
export function StateTag({ c }: { c: Comment }) {
  if (c.saving)
    return (
      <Tag style={{ margin: 0 }} data-comment-state="saving">
        <Spin size="small" /> Saving…
      </Tag>
    )
  return c.state === 'sent' ? (
    <Tag color="blue" style={{ margin: 0 }} data-comment-state="sent">
      <PlaneIcon /> Sent{clock(c.sent_at) ? ` ${clock(c.sent_at)}` : ''}
    </Tag>
  ) : (
    <Tag style={{ margin: 0 }} data-comment-state="saved">
      <DiskIcon /> Saved{c.locked ? ' · Send pending' : ''}
    </Tag>
  )
}

// What a box needs to take a failed text back: the texts that wait for it, and the call that tells the queue they are in the box.
interface BackProps {
  back: (scope: string) => string[]
  take: (scope: string) => void
}
interface ComposerProps extends BackProps {
  label: string
  submitText: string
  scope: string
  initial?: string
  // An edit box takes the failed text in place of the old text. A new or reply box keeps what the captain typed since.
  replace?: boolean
  hint?: string
  onSubmit: (text: string) => void
  onCancel?: () => void
}
// The box never waits for the save: the text leaves the box when the captain presses the button, and the queue gives it back if
// the save fails.
function Composer({ label, submitText, scope, initial = '', replace, hint, back, take, onSubmit, onCancel }: ComposerProps) {
  const [text, setText] = useState(initial)
  const returned = back(scope)
  useEffect(() => {
    if (returned.length === 0) return
    setText((typed) => (replace ? (returned.at(-1) ?? typed) : mergeBack(typed, returned)))
    take(scope)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the number of waiting texts is the trigger
  }, [returned.length])
  return (
    <Flex vertical gap={8}>
      <Input.TextArea aria-label={label} value={text} onChange={(e) => setText(e.target.value)} autoSize={{ minRows: 2, maxRows: 8 }} />
      {hint && <Typography.Text type="secondary">{hint}</Typography.Text>}
      <Flex gap={8}>
        <Button
          type="primary"
          disabled={text.trim() === ''}
          onClick={() => {
            const sent = text
            setText(initial)
            onSubmit(sent)
          }}
        >
          {submitText}
        </Button>
        {onCancel && <Button onClick={onCancel}>Cancel</Button>}
      </Flex>
    </Flex>
  )
}

interface Actions extends BackProps {
  onAdd: (text: string, replyTo?: string) => void
  onEdit: (id: string, text: string) => void
  onDelete: (id: string) => void
  onThread: (id: string, status: 'open' | 'resolved') => void
}

function CommentItem({ c, replies, actions }: { c: Comment; replies: number; actions: Actions }) {
  const { token } = theme.useToken()
  const [editing, setEditing] = useState(false)
  const [asking, setAsking] = useState(false)
  const editRef = useRef<HTMLButtonElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  // A failed edit reopens its box with the text of the captain.
  const editBack = actions.back(editScope(c.id)).length > 0
  useEffect(() => {
    if (editBack) setEditing(true)
  }, [editBack])
  // A new comment can land below the fold of a long thread list. The page brings it into view once.
  useEffect(() => {
    if (c.saving) rootRef.current?.scrollIntoView?.({ block: 'nearest' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the comment first shows
  }, [])
  const stop = () => {
    setEditing(false)
    // The Edit button is drawn again after the form closes, so the focus goes there on the next frame.
    requestAnimationFrame(() => editRef.current?.focus())
  }
  return (
    <div data-comment={c.id} ref={rootRef} style={{ padding: '8px 0' }}>
      <Flex wrap gap={8} align="center">
        <StateTag c={c} />
        {clock(c.created_at) && <Typography.Text type="secondary">{clock(c.created_at)}</Typography.Text>}
        {c.edited && <Typography.Text type="secondary">edited</Typography.Text>}
      </Flex>
      {editing ? (
        <div style={{ marginTop: 8 }}>
          <Composer
            label="Edit the comment"
            submitText="Save"
            initial={c.text}
            scope={editScope(c.id)}
            replace
            back={actions.back}
            take={actions.take}
            onSubmit={(t) => {
              actions.onEdit(c.id, t)
              stop()
            }}
            onCancel={stop}
          />
        </div>
      ) : (
        <div style={{ margin: '6px 0 0' }}>
          <Markdown text={c.text} gap={6} />
        </div>
      )}
      {!editing && (canEdit(c) || canDelete(c, replies)) && (
        <Flex gap={4} style={{ marginTop: 4 }}>
          {canEdit(c) && (
            <Button type="text" size="small" ref={editRef} onClick={() => setEditing(true)}>
              Edit
            </Button>
          )}
          {canDelete(c, replies) && !asking && (
            <Button type="text" size="small" danger onClick={() => setAsking(true)}>
              Delete
            </Button>
          )}
        </Flex>
      )}
      {asking && (
        <Flex align="center" gap={8} wrap style={{ marginTop: 4, padding: '6px 8px', border: `1px solid ${token.colorBorderSecondary}`, borderRadius: 6 }} role="group" aria-label="Delete this comment?">
          <Typography.Text>Delete this comment?</Typography.Text>
          <Button
            size="small"
            danger
            onClick={() => {
              actions.onDelete(c.id)
              setAsking(false)
            }}
          >
            Delete
          </Button>
          <Button size="small" onClick={() => setAsking(false)}>
            Keep
          </Button>
        </Flex>
      )}
    </div>
  )
}

function ThreadView({ t, actions }: { t: Thread; actions: Actions }) {
  const { token } = theme.useToken()
  const [expanded, setExpanded] = useState(t.status === 'open')
  const [replying, setReplying] = useState(false)
  // A failed reply reopens its box with the text of the captain, also in a thread that was folded meanwhile.
  const replyBack = actions.back(replyScope(t.id)).length > 0
  useEffect(() => {
    if (replyBack) {
      setReplying(true)
      setExpanded(true)
    }
  }, [replyBack])
  const resolved = t.status === 'resolved'
  const collapsed = resolved && !expanded
  return (
    <div data-thread={t.id} data-thread-status={t.status} style={{ border: `1px solid ${token.colorBorderSecondary}`, borderRadius: 8, padding: '4px 12px', opacity: resolved ? 0.85 : 1 }}>
      <Flex align="center" justify="space-between" gap={8} wrap style={{ paddingTop: 4 }}>
        <Tag color={resolved ? 'default' : 'green'} style={{ margin: 0 }}>
          {resolved ? 'Resolved' : 'Open'}
        </Tag>
        <Flex gap={4}>
          {resolved && (
            <Button type="text" size="small" aria-expanded={!collapsed} onClick={() => setExpanded((e) => !e)}>
              {collapsed ? 'Show thread' : 'Hide thread'}
            </Button>
          )}
          {/* A resolved thread folds and a reopened one unfolds, so the row follows the status the captain just chose. */}
          <Button
            type="text"
            size="small"
            disabled={t.saving || t.statusSaving}
            onClick={() => {
              setExpanded(resolved)
              void actions.onThread(t.id, resolved ? 'open' : 'resolved')
            }}
          >
            {resolved ? 'Reopen' : 'Mark resolved'}
          </Button>
        </Flex>
      </Flex>
      {collapsed ? (
        <Typography.Paragraph type="secondary" ellipsis={{ rows: 1 }} style={{ margin: '4px 0 8px' }}>
          {t.text}
        </Typography.Paragraph>
      ) : (
        <>
          <CommentItem c={t} replies={t.replies.length} actions={actions} />
          {t.replies.map((r) => (
            <div key={r.id} style={{ marginInlineStart: 16, borderInlineStart: `2px solid ${token.colorBorderSecondary}`, paddingInlineStart: 12 }}>
              <CommentItem c={r} replies={0} actions={actions} />
            </div>
          ))}
          {replying ? (
            <div style={{ margin: '4px 0 8px' }}>
              <Composer
                label="Reply"
                submitText="Reply"
                scope={replyScope(t.id)}
                back={actions.back}
                take={actions.take}
                onSubmit={(text) => {
                  actions.onAdd(text, t.id)
                  setReplying(false)
                }}
                onCancel={() => setReplying(false)}
              />
            </div>
          ) : (
            // A reply needs the stored id of the thread, so a thread that still saves has no Reply yet.
            !t.saving && (
              <Button type="text" size="small" onClick={() => setReplying(true)} style={{ marginBottom: 4 }}>
                Reply
              </Button>
            )
          )}
        </>
      )}
    </div>
  )
}

export interface CommentsViewProps extends Actions {
  threads: readonly Thread[]
  errors?: readonly Pick<QueueError, 'id' | 'title' | 'message'>[]
  onDismiss?: (id: string) => void
}

export function CommentsView({ threads, errors = [], onDismiss, ...actions }: CommentsViewProps) {
  const n = countThreads(threads)
  return (
    <Flex vertical gap={12} data-comments>
      <Typography.Text type="secondary" data-comment-counts>
        {plural(n.threads, 'thread')} · {n.open} open · {n.unsent} unsent
      </Typography.Text>
      {errors.map((e) => (
        <Alert key={e.id} type="error" showIcon closable={{ onClose: () => onDismiss?.(e.id) }} title={e.title} description={e.message} data-comment-error />
      ))}
      <Composer label="New comment" submitText="Add comment" scope={NEW_SCOPE} hint={COMPOSER_HINT} back={actions.back} take={actions.take} onSubmit={(text) => actions.onAdd(text)} />
      {threads.length === 0 ? <Typography.Text type="secondary">{NO_COMMENTS}</Typography.Text> : threads.map((t) => <ThreadView key={t.id} t={t} actions={actions} />)}
    </Flex>
  )
}

// The section for one task. A home with comments off shows one line with the reason and no box.
export function CommentsPanel({ taskKey, home }: { taskKey: string; home?: HomeInfo }) {
  const on = home?.comments === 'on'
  const q = useThreads(taskKey, on)
  const { queue, state } = useCommentQueue()
  const threads = useMemo(() => applyOps(q.data ?? [], opsOf(state, taskKey)), [q.data, state, taskKey])
  if (!on) return <Typography.Text type="secondary">{home?.note ?? OFF_FALLBACK}</Typography.Text>
  if (q.isPending) return <Spin size="small" />
  if (q.error) return <Alert type="error" showIcon title="The comments could not be read." description={q.error.message} action={<Button onClick={() => void q.refetch()}>Retry</Button>} />
  const w = { key: taskKey, home: home.id }
  return (
    <CommentsView
      threads={threads}
      errors={errorsOf(state, taskKey)}
      onDismiss={queue.dismiss}
      back={(scope) => backOf(state, taskKey, scope)}
      take={(scope) => queue.take(taskKey, scope)}
      onAdd={(text, replyTo) => queue.write({ ...w, kind: 'add', text, replyTo })}
      onEdit={(target, text) => queue.write({ ...w, kind: 'edit', target, text })}
      onDelete={(target) => queue.write({ ...w, kind: 'delete', target })}
      onThread={(target, status) => queue.write({ ...w, kind: 'status', target, status })}
    />
  )
}
