// The Send controls of the Tasks page. The captain saves comments on tasks, and one Send for a home posts all of its saved comments
// to that home's second mate as one message. The header shows one button for each home with unsent comments and nothing is sent
// until the captain confirms in the panel. `SendBarView` and `SendPanelView` are pure on their props, so a test renders every state.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Flex, Modal, Spin, Typography, theme } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { savingByHome, useCommentQueue } from './commentQueue'
import { fetchUnsent, mateWords, NOTHING_UNSENT, plural, savingNote, sendHome, sendHomes, sendLabel, sentLine, unsentKey, type SendResult, type Unsent } from './comments'
import { PlaneIcon } from './icons'
import { Markdown } from './Markdown'
import { tasksKey, type HomeInfo } from './tasks'
import { MONO } from './theme'

export const FAILED_NOTE = 'The last send failed. The comments are still Saved.'

export interface SendBarViewProps {
  homes: readonly HomeInfo[]
  failed: readonly string[]
  // The comments that still wait for a save, for each home. Send is off for that home until they are saved.
  saving?: Readonly<Record<string, number>>
  line?: string
  onOpen: (home: HomeInfo) => void
}

export function SendBarView({ homes, failed, saving = {}, line, onOpen }: SendBarViewProps) {
  const groups = sendHomes(homes, saving)
  return (
    <Flex vertical gap={8} data-send-bar>
      {line && <Alert type="success" showIcon title={line} data-send-line role="status" />}
      {groups.length === 0 ? (
        <div>
          <Button disabled icon={<PlaneIcon />}>
            {NOTHING_UNSENT}
          </Button>
        </div>
      ) : (
        groups.map((h) => (
          <Flex key={h.id} wrap gap={8} align="center" data-send-group={h.id}>
            <Typography.Text strong>{h.id === '_main' ? 'First mate' : h.label}</Typography.Text>
            <Typography.Text type="secondary">this machine</Typography.Text>
            <Button type="primary" icon={<PlaneIcon />} disabled={(saving[h.id] ?? 0) > 0} onClick={() => onOpen(h)}>
              {sendLabel(h)}
            </Button>
            {(saving[h.id] ?? 0) > 0 && (
              <Typography.Text type="secondary" data-send-saving>
                {savingNote(saving[h.id] ?? 0)}
              </Typography.Text>
            )}
            {failed.includes(h.id) && (
              <Typography.Text type="danger" data-send-failed>
                {FAILED_NOTE}
              </Typography.Text>
            )}
          </Flex>
        ))
      )}
    </Flex>
  )
}

export interface SendPanelViewProps {
  home: HomeInfo
  unsent?: Unsent
  loading: boolean
  loadError?: string
  saving?: number
  sending: boolean
  sendError?: string
  onCancel: () => void
  onSend: () => void
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

// What the captain confirms: the comments the command would post, grouped by task.
export function SendPanelView({ home, unsent, loading, loadError, saving = 0, sending, sendError, onCancel, onSend }: SendPanelViewProps) {
  const { token } = theme.useToken()
  const count = unsent?.count ?? 0
  return (
    <Flex vertical gap={12} data-send-panel>
      <Typography.Title level={4} id="send-title" style={{ margin: 0 }}>
        Send {plural(count, 'comment')} to {mateWords(home)}?
      </Typography.Title>
      <Typography.Text type="secondary">{capital(mateWords(home))} gets all of them as one message. A sent comment cannot be edited or deleted.</Typography.Text>
      {loading && (
        <Flex role="status" gap={8} align="center">
          <Spin size="small" />
          <Typography.Text type="secondary">Reading the unsent comments</Typography.Text>
        </Flex>
      )}
      {loadError && <Alert type="error" showIcon title="The unsent comments could not be read." description={loadError} />}
      {saving > 0 && <Alert type="info" showIcon title={savingNote(saving)} description="Send is off until they are saved." data-send-saving />}
      {unsent?.pending && <Alert type="info" showIcon title="An earlier Send did not finish. This Send finishes it first." data-send-pending />}
      {unsent?.tasks.map((t) => (
        <div key={t.task} data-send-task={t.task} style={{ border: `1px solid ${token.colorBorderSecondary}`, borderRadius: 8, padding: '8px 12px' }}>
          <Typography.Text strong>
            <span style={{ fontFamily: MONO }}>{t.task}</span> {t.title}
          </Typography.Text>
          <ul style={{ margin: '4px 0 0', paddingInlineStart: 20 }}>
            {t.comments.map((c) => (
              <li key={c.id} style={{ overflowWrap: 'anywhere' }}>
                {c.kind === 'reply' ? 'Reply: ' : ''}
                {sending ? <Typography.Text type="secondary">Sending · </Typography.Text> : null}
                <Markdown text={c.text} gap={4} inline />
              </li>
            ))}
          </ul>
        </div>
      ))}
      {sendError && <Alert type="error" showIcon title="The send failed. The comments are still Saved." description={sendError} data-send-error />}
      <Flex gap={8} justify="flex-end">
        <Button disabled={sending} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="primary" loading={sending} disabled={loading || !!loadError || count === 0 || saving > 0} onClick={onSend}>
          {sendError ? 'Try again' : 'Send'}
        </Button>
      </Flex>
    </Flex>
  )
}

function SendDialog({ home, saving, onClose, onResult }: { home: HomeInfo; saving: number; onClose: () => void; onResult: (r: SendResult | Error) => void }) {
  const qc = useQueryClient()
  // The list is read again at each opening, so the panel shows what the command would post now.
  const q = useQuery({ queryKey: unsentKey(home.id), queryFn: () => fetchUnsent(home.id), gcTime: 0, staleTime: 0 })
  // A comment that finished saving while the panel is open is not in the list yet, so the list is read again.
  const before = useRef(saving)
  useEffect(() => {
    if (before.current > 0 && saving === 0) void q.refetch()
    before.current = saving
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the count of saving comments is the trigger
  }, [saving])
  const send = useMutation({
    mutationFn: () => sendHome(home.id),
    // Not awaited: the task list read is slow, and the panel must show the answer of the Send at once.
    onSettled: () => void qc.invalidateQueries({ queryKey: tasksKey }),
    onSuccess: (r) => {
      onResult(r)
      onClose()
    },
    onError: (e) => onResult(e),
  })
  return (
    <Modal open footer={null} closable={false} title={null} width={640} maskClosable={!send.isPending} keyboard={!send.isPending} onCancel={() => !send.isPending && onClose()} aria-labelledby="send-title">
      <SendPanelView
        home={home}
        unsent={q.data}
        loading={q.isPending}
        loadError={q.error?.message}
        saving={saving}
        sending={send.isPending}
        sendError={send.error?.message}
        onCancel={onClose}
        // A press while a Send runs does nothing: one Send is one message.
        onSend={() => !send.isPending && saving === 0 && send.mutate()}
      />
    </Modal>
  )
}

// The state of the bar: the open panel, the homes whose last send failed, and the line of the last send.
export function SendBar({ homes }: { homes: readonly HomeInfo[] }) {
  const [open, setOpen] = useState<string>()
  const [failed, setFailed] = useState<string[]>([])
  const [line, setLine] = useState<string>()
  const home = homes.find((h) => h.id === open)
  const { state } = useCommentQueue()
  const saving = savingByHome(state)
  return (
    <>
      <SendBarView homes={homes} failed={failed} saving={saving} line={line} onOpen={(h) => setOpen(h.id)} />
      {home && (
        <SendDialog
          home={home}
          saving={saving[home.id] ?? 0}
          onClose={() => setOpen(undefined)}
          onResult={(r) => {
            if (r instanceof Error) setFailed((f) => [...new Set([...f, home.id])])
            else {
              setFailed((f) => f.filter((id) => id !== home.id))
              setLine(r.outcome === 'nothing' ? 'There was nothing to send.' : sentLine(home, r))
            }
          }}
        />
      )}
    </>
  )
}
