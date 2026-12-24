// The Tasks page: a list of the tasks, grouped by state, with search and filters, the task modal and the Send bar of the comments.
// The task data is read-only. Only comments are written, through the routes of the server.
// The hash is the source of truth for the open task: `#/tasks/<key>` opens it and `#/tasks` closes it, so a link and the back
// button work the same as a click.
import { Alert, Button, Card, Divider, Empty, Flex, Input, Select, Spin, Tag, Typography, theme } from 'antd'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { CommentIcon, DiskIcon } from './icons'
import { PageStatus, type Connection } from './PageToolbar'
import { SendBar } from './SendBar'
import { PageBody } from './Shell'
import { TaskModal } from './TaskModal'
import { countBy, groupTasks, isFiltered, keyOfHash, matches, matesOf, NO_FILTERS, placeOf, STATE_LOOK, STATE_ORDER, STATE_WORDS, tagsOf, taskHash, TASKS_HASH, useTasks, visibleTasks, type Filters, type Task, type TasksPayload } from './tasks'
import { MONO } from './theme'

export const READ_ONLY_NOTE = 'Bridge reads the task data from the home records and changes nothing.'
// Shown instead when a home has comments: they are the one thing that the page saves.
export const COMMENT_NOTE = 'Comments are saved with the task. You send them to the second mate in one message.'
const ALL_MATES = '' // the Select value of "All second mates"

const isTextField = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))

export function TaskRow({ task }: { task: Task }) {
  const { token } = theme.useToken()
  const look = STATE_LOOK[task.state]
  // Up and Down move between rows. A row is a link, so Enter opens it like a click.
  const onKey = (e: KeyboardEvent<HTMLAnchorElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const rows = [...document.querySelectorAll<HTMLElement>('[data-task-row]')]
    const i = rows.indexOf(e.currentTarget)
    const to = rows[i + (e.key === 'ArrowDown' ? 1 : -1)]
    if (to) {
      e.preventDefault()
      to.focus()
    }
  }
  return (
    <a href={taskHash(task.key)} data-task-row={task.key} onKeyDown={onKey} style={{ display: 'flex', gap: 16, padding: '12px 16px', color: token.colorText, borderTop: `1px solid ${token.colorBorderSecondary}`, textDecoration: 'none' }}>
      <span style={{ fontFamily: MONO, width: 112, flex: 'none', color: token.colorTextSecondary, overflowWrap: 'anywhere' }}>{task.id}</span>
      <Flex vertical gap={4} style={{ flex: 1, minWidth: 0 }}>
        <Typography.Text strong>{task.title}</Typography.Text>
        <Flex wrap gap={4} align="center">
          <Tag color={look.color} style={{ margin: 0 }}>
            {STATE_WORDS[task.state]}
          </Tag>
          {task.type && <Tag style={{ margin: 0 }}>{task.type}</Tag>}
          {task.repo && <Tag style={{ margin: 0 }}>{task.repo}</Tag>}
          {task.tags.map((g) => (
            <Tag key={g} style={{ margin: 0 }}>
              {g}
            </Tag>
          ))}
          {task.mate && <Typography.Text type="secondary">mate {task.mate}</Typography.Text>}
          {task.holdUntil && task.state === 'held' && <Typography.Text type="secondary">until {task.holdUntil}</Typography.Text>}
        </Flex>
      </Flex>
      {task.comments && (
        <Flex vertical gap={4} align="flex-end" justify="center" style={{ flex: 'none' }} data-row-comments>
          <Typography.Text type="secondary">
            <CommentIcon /> {task.comments.open} open
          </Typography.Text>
          {task.comments.unsent > 0 && (
            <Typography.Text type="secondary">
              <DiskIcon /> {task.comments.unsent} unsent
            </Typography.Text>
          )}
        </Flex>
      )}
      {task.waiting && (
        <Tag color="gold" style={{ margin: 0, alignSelf: 'center' }}>
          Waiting for you
        </Tag>
      )}
    </a>
  )
}

export interface TaskFiltersProps {
  tasks: readonly Task[]
  filters: Filters
  onFilters: (f: Filters) => void
  shown: number
}

export function TaskFilters({ tasks, filters, onFilters, shown }: TaskFiltersProps) {
  const { token } = theme.useToken()
  // A border, so a chip reads as a control before it is selected.
  const chip = { border: `1px solid ${token.colorBorder}`, paddingBlock: 4, margin: 0 }
  const set = (patch: Partial<Filters>) => onFilters({ ...filters, ...patch })
  const mates = matesOf(tasks)
  const tags = tagsOf(tasks)
  const waiting = tasks.filter((t) => t.waiting).length
  return (
    <Flex vertical gap={12} data-filters>
      <Input name="task-search" aria-label="Search tasks" placeholder="Search by id, title, tag or second mate" allowClear value={filters.query} onChange={(e) => set({ query: e.target.value })} style={{ maxWidth: 560 }} />
      <Flex wrap gap={8} align="center">
        {STATE_ORDER.map((s) => (
          <Tag.CheckableTag key={s} checked={filters.states.includes(s)} onChange={(on) => set({ states: on ? [...filters.states, s] : filters.states.filter((x) => x !== s) })} style={chip} data-state-chip={s}>
            {STATE_WORDS[s]} {countBy(tasks, s)}
          </Tag.CheckableTag>
        ))}
        <Tag.CheckableTag checked={filters.waiting} onChange={(on) => set({ waiting: on })} style={chip} data-waiting-chip>
          Waiting for you {waiting}
        </Tag.CheckableTag>
        <Select
          id="task-assignee"
          aria-label="Assignee"
          prefix="Assignee:"
          value={filters.mate ?? ALL_MATES}
          onChange={(v: string) => set({ mate: v === ALL_MATES ? undefined : v })}
          options={[{ value: ALL_MATES, label: 'All second mates' }, ...mates.map(({ mate, count }) => ({ value: mate, label: `${mate} (${count})` }))]}
          popupMatchSelectWidth={false}
          style={{ minWidth: 220 }}
        />
        {/* No record holds tags yet. The filter appears when one does. */}
        {tags.length > 0 && <Select id="task-tags" aria-label="Tags" mode="multiple" prefix="Tags:" placeholder="All tags" value={filters.tags} onChange={(v: string[]) => set({ tags: v })} options={tags.map((g) => ({ value: g, label: g }))} style={{ minWidth: 200 }} />}
        <Typography.Text type="secondary" data-shown>
          {shown} of {tasks.length} tasks
        </Typography.Text>
      </Flex>
    </Flex>
  )
}

export function TaskList({ tasks, filters, onClear }: { tasks: readonly Task[]; filters: Filters; onClear: () => void }) {
  const { token } = theme.useToken()
  const groups = groupTasks(tasks.filter((t) => matches(t, filters)))
  if (!tasks.length) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No task exists in this home yet." style={{ padding: 24 }} />
  if (!groups.length)
    return (
      <Flex vertical align="center" gap={8} style={{ padding: 24 }} data-no-match>
        <Typography.Text>{filters.query.trim() ? `No task matches "${filters.query.trim()}" and the filters.` : 'No task matches the filters.'}</Typography.Text>
        <Button onClick={onClear}>Clear filters and search</Button>
      </Flex>
    )
  return (
    <div>
      {groups.map((g) => (
        <section key={g.state} aria-label={STATE_WORDS[g.state]} data-group={g.state}>
          <Flex align="center" gap={8} style={{ padding: '8px 16px', background: token.colorFillQuaternary, borderTop: `1px solid ${token.colorBorderSecondary}` }}>
            <Tag color={STATE_LOOK[g.state].color} style={{ margin: 0, fontWeight: 600 }}>
              {STATE_WORDS[g.state]}
            </Tag>
            <Typography.Text type="secondary">{g.tasks.length}</Typography.Text>
          </Flex>
          {g.tasks.map((t) => (
            <TaskRow key={t.key} task={t} />
          ))}
        </section>
      ))}
    </div>
  )
}

export interface TasksViewProps {
  hash: string
  payload?: TasksPayload
  loading: boolean
  error?: Error | null
  updated: number
  onRetry: () => void
}

// Pure on its props, apart from the hash writes and the focus moves, so a test renders every state.
export function TasksView({ hash, payload, loading, error, updated, onRetry }: TasksViewProps) {
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const tasks = useMemo(() => payload?.tasks ?? [], [payload])
  const commentHomes = payload?.homes.some((h) => h.comments === 'on') ?? false
  const visible = useMemo(() => visibleTasks(tasks, filters), [tasks, filters])
  const key = keyOfHash(hash)
  const open = key === undefined ? undefined : tasks.find((t) => t.key === key)
  const place = open ? placeOf(visible, tasks, open.key) : { index: -1, total: 0, prev: undefined, next: undefined }

  // A task hash with no task goes back to the list, once the list is read.
  useEffect(() => {
    if (key !== undefined && payload && !open) window.location.replace(TASKS_HASH)
  }, [key, payload, open])

  // The list behind the modal keeps its place: the scroll top is saved when the modal opens and put back when it closes.
  const saved = useRef<{ top: number; key: string } | undefined>(undefined)
  const isOpen = !!open
  useEffect(() => {
    if (isOpen && !saved.current) saved.current = { top: document.querySelector('main')?.scrollTop ?? 0, key: open!.key }
    if (open && saved.current) saved.current.key = open.key
  }, [isOpen, open])
  const afterClose = useCallback(() => {
    const s = saved.current
    saved.current = undefined
    if (!s) return
    const main = document.querySelector('main')
    if (main) main.scrollTop = s.top
    document.querySelector<HTMLElement>(`[data-task-row="${CSS.escape(s.key)}"]`)?.focus({ preventScroll: true })
  }, [])

  // Left and Right move through the visible list while the modal is open and no text field has focus.
  useEffect(() => {
    if (!open) return
    const on = (e: globalThis.KeyboardEvent) => {
      if (isTextField(e.target) || e.altKey || e.ctrlKey || e.metaKey) return
      const to = e.key === 'ArrowRight' ? place.next : e.key === 'ArrowLeft' ? place.prev : undefined
      if (to) {
        e.preventDefault()
        window.location.hash = taskHash(to.key)
      }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [open, place.next, place.prev])

  const connection: Connection = error ? { status: 'error', text: 'Read failed' } : payload ? { status: 'success', text: 'Records read' } : { status: 'processing', text: 'Reading' }
  let body
  if (!payload && error)
    body = (
      <Alert type="error" title="The tasks could not be loaded." description={error.message} action={<Button onClick={onRetry}>Retry</Button>} style={{ margin: 16 }} />
    )
  else if (!payload || loading)
    body = (
      <Flex role="status" align="center" justify="center" gap={8} style={{ padding: 32 }}>
        <Spin />
        <Typography.Text type="secondary">Loading tasks</Typography.Text>
      </Flex>
    )
  else
    body = (
      <>
        {payload.errors.length > 0 && (
          <Alert type="error" title="Some records could not be read." description={payload.errors.join(', ')} action={<Button onClick={onRetry}>Retry</Button>} style={{ margin: '12px 16px 0' }} data-read-errors />
        )}
        {tasks.length > 0 && (
          <div style={{ padding: '12px 16px' }}>
            <TaskFilters tasks={tasks} filters={filters} onFilters={setFilters} shown={visible.length} />
          </div>
        )}
        <TaskList tasks={tasks} filters={filters} onClear={() => setFilters(NO_FILTERS)} />
      </>
    )

  return (
    <PageBody>
      <Card style={{ margin: '0 auto' }} styles={{ body: { padding: 0 } }}>
        <Flex vertical gap={12} style={{ padding: '12px 16px' }}>
          <Typography.Title level={5} style={{ margin: 0 }}>
            Tasks
          </Typography.Title>
          {(payload || error) && <PageStatus connection={connection} updated={updated} paused={false} />}
          <Alert type="info" showIcon title="Task data is read-only." description={commentHomes ? COMMENT_NOTE : READ_ONLY_NOTE} />
          {commentHomes && payload && <SendBar homes={payload.homes} />}
        </Flex>
        <Divider style={{ margin: 0 }} />
        {body}
      </Card>
      <TaskModal task={open} homes={payload?.homes} place={place} onClose={() => (window.location.hash = TASKS_HASH)} afterClose={afterClose} />
    </PageBody>
  )
}

export function TasksPage({ hash }: { hash: string }) {
  const q = useTasks()
  return <TasksView hash={hash} payload={q.data} loading={q.isPending} error={q.error} updated={q.dataUpdatedAt} onRetry={() => void q.refetch()} />
}
