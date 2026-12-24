// The Comments section of the task modal. A comment is the captain's own text, saved with the task by the comment command of the
// home. `CommentsView` is pure on its props, so a test renders it as static markup. `CommentsPanel` adds the calls.
// Comment text goes through React text only, never through HTML, so markup in a comment shows as characters.
import { Alert, Button, Flex, Input, Spin, Tag, Typography, theme } from 'antd'
import { useRef, useState } from 'react'
import { addComment, canDelete, canEdit, clock, countThreads, deleteComment, editComment, OFF_WORDS, plural, setThreadStatus, useCommentWrite, useThreads, type Comment, type Thread } from './comments'
import { DiskIcon, PlaneIcon } from './icons'
import type { HomeInfo } from './tasks'

export const NO_COMMENTS = 'No comments yet.'
export const COMPOSER_HINT = 'Plain text. Saved with the task. Nothing goes to the second mate until you press Send in the page header.'

// The state as a word and an icon, so it reads without colour. The Open or Resolved chip of a thread stays separate.
export function StateTag({ c }: { c: Comment }) {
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

interface ComposerProps {
  label: string
  submitText: string
  initial?: string
  busy: boolean
  hint?: string
  onSubmit: (text: string) => Promise<boolean>
  onCancel?: () => void
}
function Composer({ label, submitText, initial = '', busy, hint, onSubmit, onCancel }: ComposerProps) {
  const [text, setText] = useState(initial)
  const go = async () => {
    if (await onSubmit(text)) setText(initial)
  }
  return (
    <Flex vertical gap={8}>
      <Input.TextArea aria-label={label} value={text} onChange={(e) => setText(e.target.value)} autoSize={{ minRows: 2, maxRows: 8 }} disabled={busy} />
      {hint && <Typography.Text type="secondary">{hint}</Typography.Text>}
      <Flex gap={8}>
        <Button type="primary" disabled={busy || text.trim() === ''} onClick={() => void go()}>
          {submitText}
        </Button>
        {onCancel && (
          <Button disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        )}
      </Flex>
    </Flex>
  )
}

interface Actions {
  busy: boolean
  onAdd: (text: string, replyTo?: string) => Promise<boolean>
  onEdit: (id: string, text: string) => Promise<boolean>
  onDelete: (id: string) => Promise<boolean>
  onThread: (id: string, status: 'open' | 'resolved') => Promise<boolean>
}

function CommentItem({ c, replies, actions }: { c: Comment; replies: number; actions: Actions }) {
  const { token } = theme.useToken()
  const [editing, setEditing] = useState(false)
  const [asking, setAsking] = useState(false)
  const editRef = useRef<HTMLButtonElement>(null)
  const stop = () => {
    setEditing(false)
    // The Edit button is drawn again after the form closes, so the focus goes there on the next frame.
    requestAnimationFrame(() => editRef.current?.focus())
  }
  return (
    <div data-comment={c.id} style={{ padding: '8px 0' }}>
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
            busy={actions.busy}
            onSubmit={async (t) => {
              const ok = await actions.onEdit(c.id, t)
              if (ok) stop()
              return false // the form closes on success, so no reset of the field is needed
            }}
            onCancel={stop}
          />
        </div>
      ) : (
        <Typography.Paragraph style={{ whiteSpace: 'pre-wrap', margin: '6px 0 0', overflowWrap: 'anywhere' }}>{c.text}</Typography.Paragraph>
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
          <Button size="small" danger disabled={actions.busy} onClick={() => void actions.onDelete(c.id).then((ok) => ok && setAsking(false))}>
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
            disabled={actions.busy}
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
                busy={actions.busy}
                onSubmit={async (text) => {
                  const ok = await actions.onAdd(text, t.id)
                  if (ok) setReplying(false)
                  return ok
                }}
                onCancel={() => setReplying(false)}
              />
            </div>
          ) : (
            <Button type="text" size="small" onClick={() => setReplying(true)} style={{ marginBottom: 4 }}>
              Reply
            </Button>
          )}
        </>
      )}
    </div>
  )
}

export interface CommentsViewProps extends Actions {
  threads: readonly Thread[]
  error?: string
}

export function CommentsView({ threads, error, ...actions }: CommentsViewProps) {
  const n = countThreads(threads)
  return (
    <Flex vertical gap={12} data-comments>
      <Typography.Text type="secondary" data-comment-counts>
        {plural(n.threads, 'thread')} · {n.open} open · {n.unsent} unsent
      </Typography.Text>
      {error && <Alert type="error" showIcon title="The comment was not saved." description={error} data-comment-error />}
      <Composer label="New comment" submitText="Add comment" busy={actions.busy} hint={COMPOSER_HINT} onSubmit={(text) => actions.onAdd(text)} />
      {threads.length === 0 ? <Typography.Text type="secondary">{NO_COMMENTS}</Typography.Text> : threads.map((t) => <ThreadView key={t.id} t={t} actions={actions} />)}
    </Flex>
  )
}

// The section for one task. A home with comments off shows one line with the reason and no box.
export function CommentsPanel({ taskKey, home }: { taskKey: string; home?: HomeInfo }) {
  const on = home?.comments === 'on'
  const q = useThreads(taskKey, on)
  const write = useCommentWrite(taskKey)
  const [error, setError] = useState<string>()
  if (!on) return <Typography.Text type="secondary">{OFF_WORDS[home?.reason ?? 'not-beads']}</Typography.Text>
  const run = async (job: () => Promise<unknown>) => {
    setError(undefined)
    try {
      await write.mutateAsync(job)
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The request failed.')
      return false
    }
  }
  if (q.isPending) return <Spin size="small" />
  if (q.error) return <Alert type="error" showIcon title="The comments could not be read." description={q.error.message} action={<Button onClick={() => void q.refetch()}>Retry</Button>} />
  return (
    <CommentsView
      threads={q.data ?? []}
      error={error}
      busy={write.isPending}
      onAdd={(text, replyTo) => run(() => addComment(taskKey, text, replyTo))}
      onEdit={(id, text) => run(() => editComment(taskKey, id, text))}
      onDelete={(id) => run(() => deleteComment(taskKey, id))}
      onThread={(id, status) => run(() => setThreadStatus(taskKey, id, status))}
    />
  )
}
