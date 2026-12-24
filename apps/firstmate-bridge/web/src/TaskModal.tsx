// The task modal: a header bar (position, previous, next, Close), a main column and the Details bar. Under 900 px it fills the window
// as a sheet, and the Details bar moves below the title as a block that starts closed. The task data is read-only. The Comments
// section is the one place where the page writes, and only through the comment routes of the server.
// `TaskDetail` is pure on its props, so a test renders it without the antd portal.
import { Button, Flex, Modal, Tag, Tooltip, Typography, theme } from 'antd'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { CommentsPanel } from './CommentsSection'
import { Markdown } from './Markdown'
import { ChevronIcon, CloseIcon } from './icons'
import { atText, isWebUrl, priorityWord, STATE_LOOK, STATE_WORDS, taskHash, TYPE_HINT, type HomeInfo, type Task } from './tasks'
import { MONO } from './theme'
import type { Ref as TaskLink, TaskRef } from '../../server/crew/records/record-tasks'

export const SHEET_QUERY = '(max-width: 899px)'
const DETAILS_PX = 320

export function useSheet(): boolean {
  const [sheet, setSheet] = useState(() => (typeof window === 'undefined' ? false : (window.matchMedia?.(SHEET_QUERY).matches ?? false)))
  useEffect(() => {
    const m = window.matchMedia?.(SHEET_QUERY)
    if (!m) return
    const on = () => setSheet(m.matches)
    on()
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return sheet
}

// Text from the records goes through React text only, never through HTML, so markup in a field shows as characters. The ticket text
// is drawn as markdown by `Markdown`, which keeps that rule.
const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title} style={{ marginTop: 20 }}>
    <Typography.Title level={5} style={{ margin: '0 0 8px', fontSize: 12, letterSpacing: '.06em', textTransform: 'uppercase' }}>
      {title}
    </Typography.Title>
    {children}
  </section>
)
const None = ({ children }: { children: ReactNode }) => <Typography.Text type="secondary">{children}</Typography.Text>
const Prose = ({ text }: { text: string }) => <Markdown text={text} />

const External = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">
    {children}
  </a>
)
const RefItem = ({ r }: { r: TaskLink }) => (isWebUrl(r.url) ? <External href={r.url}>{r.text}</External> : <Typography.Text code>{r.text}</Typography.Text>)

// A link to another task opens it in the same modal: the hash changes, the page follows it, and the title takes focus.
export type OnLinked = (key: string) => void
const TaskLinkTo = ({ t, onLinked, children }: { t: TaskRef; onLinked: OnLinked; children?: ReactNode }) => (
  <a href={taskHash(t.key)} onClick={() => onLinked(t.key)}>
    {children ?? (
      <>
        <span style={{ fontFamily: MONO }}>{t.id}</span> {t.title}
      </>
    )}
  </a>
)

const REF_GROUPS = [
  ['mrs', 'MRs', 'No MR.'],
  ['docs', 'Docs', 'No doc.'],
  ['chats', 'Chat conversations', 'No chat conversation.'],
  ['links', 'Links', 'No link.'],
] as const
const LINK_GROUPS = [
  ['blockedBy', 'Blocked by'],
  ['blocks', 'Blocks'],
  ['subItems', 'Sub-items'],
] as const

export function StatusChip({ task }: { task: Task }) {
  const look = STATE_LOOK[task.state]
  return (
    <Tag color={look.color} data-status-chip style={{ margin: 0, fontWeight: 600 }}>
      <span aria-hidden>{look.glyph}</span> {STATE_WORDS[task.state]}
    </Tag>
  )
}

// The Details rows in their fixed order. A row is left out when the task has no value for it.
export function detailRows(task: Task, onLinked: OnLinked): [string, ReactNode][] {
  const rows: [string, ReactNode | undefined][] = [
    ['Priority', priorityWord(task.priority)],
    [
      'Assignee',
      task.mate || task.worker ? (
        <Flex vertical>
          {task.mate && <span>{task.mate}</span>}
          {task.worker && (
            <Typography.Text type="secondary" style={{ fontSize: 12, fontFamily: MONO }}>
              worker {task.worker}
            </Typography.Text>
          )}
        </Flex>
      ) : undefined,
    ],
    ['Type', task.type && <Tag style={{ margin: 0 }}>{task.type}</Tag>],
    ['Repo', task.repo && <Tag style={{ margin: 0 }}>{task.repo}</Tag>],
    ['Tags', task.tags.length ? task.tags.map((g) => <Tag key={g}>{g}</Tag>) : undefined],
    ['Parent', task.parent && <TaskLinkTo t={task.parent} onLinked={onLinked} />],
    ['Created', task.created && <span style={{ fontFamily: MONO }}>{task.created}</span>],
    ['Updated', task.updated && <span style={{ fontFamily: MONO }}>{task.updated}</span>],
    ['Hold until', task.holdUntil && <span style={{ fontFamily: MONO }}>{task.holdUntil}</span>],
    ['Held reason', task.holdReason && <span style={{ whiteSpace: 'pre-wrap' }}>{task.holdReason}</span>],
    ['Jira', task.jira && (isWebUrl(task.jira.url) ? <External href={task.jira.url}>{task.jira.key}</External> : <span style={{ fontFamily: MONO }}>{task.jira.key}</span>)],
  ]
  return rows.filter((r): r is [string, ReactNode] => r[1] !== undefined && r[1] !== '' && r[1] !== false)
}

function DetailsBar({ task, sheet, onLinked }: { task: Task; sheet: boolean; onLinked: OnLinked }) {
  const { token } = theme.useToken()
  const [open, setOpen] = useState(false)
  const shown = !sheet || open
  return (
    <aside aria-label="Details" data-details style={{ border: `1px solid ${token.colorBorderSecondary}`, borderRadius: 8, padding: 16, ...(sheet ? { marginTop: 12 } : { width: DETAILS_PX, flex: 'none', overflow: 'auto' }) }}>
      <Flex align="center" justify="space-between" gap={8}>
        <StatusChip task={task} />
        {sheet && (
          <Button type="text" size="small" aria-expanded={open} aria-controls="task-details-list" onClick={() => setOpen((o) => !o)} icon={<ChevronIcon open={open} />} iconPlacement="end">
            Details
          </Button>
        )}
      </Flex>
      {shown && (
        <dl id="task-details-list" style={{ margin: '12px 0 0' }}>
          {!sheet && (
            <Typography.Text type="secondary" style={{ fontSize: 12, fontWeight: 600, letterSpacing: '.06em' }}>
              DETAILS
            </Typography.Text>
          )}
          {detailRows(task, onLinked).map(([label, value]) => (
            <Flex key={label} gap={12} style={{ padding: '8px 0', borderTop: `1px solid ${token.colorBorderSecondary}` }} data-row={label}>
              <dt style={{ width: 92, flex: 'none', color: token.colorTextSecondary }}>
                {label === 'Type' ? (
                  <Tooltip title={TYPE_HINT}>
                    <span tabIndex={0} style={{ textDecoration: 'underline dotted' }}>
                      Type
                    </span>
                  </Tooltip>
                ) : (
                  label
                )}
              </dt>
              <dd style={{ margin: 0, minWidth: 0, overflowWrap: 'anywhere' }}>{value}</dd>
            </Flex>
          ))}
        </dl>
      )}
    </aside>
  )
}

export interface TaskDetailProps {
  task: Task
  place: { index: number; total: number; prev?: Task; next?: Task }
  sheet: boolean
  onClose: () => void
  onLinked: OnLinked
  // The Comments section, drawn between Linked work items and History. Left out when a caller passes none.
  comments?: ReactNode
  titleRef?: RefObject<HTMLHeadingElement | null>
  bodyRef?: RefObject<HTMLDivElement | null>
}

export function TaskDetail({ task, place, sheet, onClose, onLinked, comments, titleRef, bodyRef }: TaskDetailProps) {
  const { token } = theme.useToken()
  const linkedCount = task.linked.blockedBy.length + task.linked.blocks.length + task.linked.subItems.length
  const head = (
    <>
      <Flex wrap gap={6} align="center" aria-label="Breadcrumb" role="navigation" style={{ fontSize: 13, color: token.colorTextSecondary }}>
        {task.repo && <span>{task.repo}</span>}
        {task.repo && <span aria-hidden>/</span>}
        {task.parent && (
          <>
            <TaskLinkTo t={task.parent} onLinked={onLinked}>
              <span style={{ fontFamily: MONO }}>{task.parent.id}</span>
            </TaskLinkTo>
            <span aria-hidden>/</span>
          </>
        )}
        <span style={{ fontFamily: MONO, color: token.colorText }}>{task.id}</span>
      </Flex>
      <Typography.Title level={4} id="task-title" ref={titleRef} tabIndex={-1} style={{ margin: '4px 0 0', outline: 'none' }}>
        {task.title}
      </Typography.Title>
    </>
  )
  const sections = (
    <>
      {task.description && <Section title="Description"><Prose text={task.description} /></Section>}
      <Section title="Problem">{task.problem ? <Prose text={task.problem} /> : <None>No problem statement yet.</None>}</Section>
      <Section title="Context">{task.context ? <Prose text={task.context} /> : <None>No context yet.</None>}</Section>
      <Section title="Options">
        {task.options.length ? (
          <Flex vertical gap={8}>
            {task.options.map((o) => (
              <div key={o.term} style={{ border: `1px solid ${token.colorBorderSecondary}`, borderRadius: 8, padding: '8px 12px' }}>
                <Typography.Text strong style={{ fontFamily: MONO }}>
                  {o.term}
                </Typography.Text>
                {o.means && (
                  <div>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Means
                    </Typography.Text>
                    <Prose text={o.means} />
                  </div>
                )}
                {o.next && (
                  <div>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Next
                    </Typography.Text>
                    <Prose text={o.next} />
                  </div>
                )}
              </div>
            ))}
          </Flex>
        ) : (
          <None>This task has no options.</None>
        )}
      </Section>
      <Section title="References">
        <Flex vertical gap={10}>
          {REF_GROUPS.map(([k, label, empty]) => (
            <div key={k} data-ref-group={k}>
              <Typography.Text strong>
                {label} <Typography.Text type="secondary">{task.refs[k].length}</Typography.Text>
              </Typography.Text>
              <div>
                {task.refs[k].length ? (
                  <Flex wrap gap={8}>
                    {task.refs[k].map((r, i) => (
                      <RefItem key={i} r={r} />
                    ))}
                  </Flex>
                ) : (
                  <None>{empty}</None>
                )}
              </div>
            </div>
          ))}
        </Flex>
      </Section>
      <Section title="Linked work items">
        {linkedCount ? (
          <Flex vertical gap={10}>
            {LINK_GROUPS.filter(([k]) => task.linked[k].length).map(([k, label]) => (
              <div key={k} data-link-group={k}>
                <Typography.Text strong>{label}</Typography.Text>
                <ul style={{ margin: '4px 0 0', paddingInlineStart: 20 }}>
                  {task.linked[k].map((t) => (
                    <li key={t.key}>
                      <TaskLinkTo t={t} onLinked={onLinked} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </Flex>
        ) : (
          <None>This task has no linked work items.</None>
        )}
      </Section>
      {comments !== undefined && <Section title="Comments">{comments}</Section>}
      <Section title="History">
        {task.history.length ? (
          <ol style={{ margin: 0, paddingInlineStart: 20 }}>
            {task.history.map((h, i) => (
              <li key={i}>
                <Typography.Text strong>{h.state}</Typography.Text> {atText(h.at) && <Typography.Text type="secondary" style={{ fontFamily: MONO }}>{atText(h.at)}</Typography.Text>} <span>{h.text}</span>
              </li>
            ))}
          </ol>
        ) : (
          <None>No status line yet.</None>
        )}
      </Section>
    </>
  )
  return (
    <Flex vertical style={{ height: sheet ? '100dvh' : 'min(860px, calc(100vh - 48px))' }} data-task={task.key}>
      <Flex align="center" justify="space-between" gap={8} style={{ padding: '10px 16px', borderBottom: `1px solid ${token.colorBorderSecondary}`, flex: 'none' }}>
        <Typography.Text style={{ fontFamily: MONO }} aria-live="polite">
          Task {place.index + 1} of {place.total}
        </Typography.Text>
        <Flex gap={8}>
          <Button aria-label="Previous task" disabled={!place.prev} onClick={() => place.prev && (window.location.hash = taskHash(place.prev.key))} icon={<span aria-hidden>‹</span>} />
          <Button aria-label="Next task" disabled={!place.next} onClick={() => place.next && (window.location.hash = taskHash(place.next.key))} icon={<span aria-hidden>›</span>} />
          <Button onClick={onClose} icon={<CloseIcon />}>
            Close
          </Button>
        </Flex>
      </Flex>
      {sheet ? (
        <div ref={bodyRef} style={{ flex: 1, overflow: 'auto', overscrollBehavior: 'contain', padding: 16 }}>
          {head}
          <DetailsBar task={task} sheet onLinked={onLinked} />
          {sections}
        </div>
      ) : (
        <Flex gap={16} style={{ flex: 1, minHeight: 0, padding: 16 }}>
          <div ref={bodyRef} style={{ flex: 1, minWidth: 0, overflow: 'auto', overscrollBehavior: 'contain', paddingInlineEnd: 4 }}>
            {head}
            {sections}
          </div>
          <DetailsBar task={task} sheet={false} onLinked={onLinked} />
        </Flex>
      )}
    </Flex>
  )
}

export interface TaskModalProps extends Omit<TaskDetailProps, 'sheet' | 'task' | 'titleRef' | 'bodyRef' | 'onLinked' | 'comments'> {
  task?: Task
  homes?: readonly HomeInfo[]
  afterClose: () => void
}

// The antd modal gives the focus trap, Esc and the body scroll lock. The hash is the source of truth: Esc and Close only ask the
// page to set `#/tasks`, and the modal closes when the page drops the task.
export function TaskModal({ task, homes = [], place, onClose, afterClose }: TaskModalProps) {
  const sheet = useSheet()
  const titleRef = useRef<HTMLHeadingElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const last = useRef<Task | undefined>(task)
  if (task) last.current = task
  const shown = task ?? last.current // keeps the content while the modal closes
  // A new task starts at the top of its body. Focus goes to the title only when the modal opens and after a linked item.
  useEffect(() => {
    bodyRef.current?.scrollTo?.({ top: 0 })
  }, [task?.key])
  return (
    <Modal
      open={!!task}
      onCancel={onClose}
      afterClose={afterClose}
      afterOpenChange={(open) => open && titleRef.current?.focus()}
      focusTriggerAfterClose={false}
      closable={false}
      footer={null}
      title={null}
      width={sheet ? '100vw' : 'min(1140px, calc(100vw - 48px))'}
      centered={!sheet}
      aria-labelledby="task-title"
      style={sheet ? { top: 0, margin: 0, maxWidth: '100vw', padding: 0 } : undefined}
      styles={{ container: { padding: 0, overflow: 'hidden', ...(sheet ? { borderRadius: 0 } : {}) }, body: { padding: 0 } }}
    >
      {shown && (
        <TaskDetail
          task={shown}
          place={place}
          sheet={sheet}
          onClose={onClose}
          // The link itself sets the hash. The title takes focus after the page draws the new task.
          onLinked={() => requestAnimationFrame(() => titleRef.current?.focus())}
          comments={<CommentsPanel key={shown.key} taskKey={shown.key} home={homes.find((h) => h.id === shown.home)} />}
          titleRef={titleRef}
          bodyRef={bodyRef}
        />
      )}
    </Modal>
  )
}
