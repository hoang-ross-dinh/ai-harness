// The Tasks page: the pure list logic, the routes, and the page and modal drawn as static markup on synthetic tasks.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Task } from '../server/crew/records/record-tasks'
import { createTaskReader } from '../server/tasks/reader'
import { AppPage, routeOf } from '../web/src/App'
import { PAGES } from '../web/src/pages'
import { detailRows, TaskDetail, type TaskDetailProps } from '../web/src/TaskModal'
import { keyOfHash, matches, matesOf, NO_FILTERS, placeOf, priorityWord, tagsOf, taskHash, visibleTasks, type Filters } from '../web/src/tasks'
import { READ_ONLY_NOTE, TaskList, TasksView, type TasksViewProps } from '../web/src/TasksPage'
import { fixtureFs, MAIN } from './helpers'

const wrap = (node: ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>)
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ')
const f = (patch: Partial<Filters>): Filters => ({ ...NO_FILTERS, ...patch })

const mk = (key: string, patch: Partial<Task> = {}): Task => ({
  key,
  id: key.split(':').pop()!,
  title: `Title of ${key}`,
  state: 'queued',
  tags: [],
  waiting: false,
  options: [],
  refs: { mrs: [], docs: [], chats: [], links: [] },
  linked: { blockedBy: [], blocks: [], subItems: [] },
  history: [],
  ...patch,
})
// Tags have no record source yet, so the tag cases use built tasks.
const SET = [
  mk('t-one', { state: 'done', tags: ['alpha'] }),
  mk('reef:t-two', { mate: 'reef', state: 'in_flight', tags: ['beta'], title: 'Move the Sample parser' }),
  mk('cove:t-three', { mate: 'cove', worker: 't-three', state: 'held', waiting: true, tags: ['alpha', 'gamma'] }),
  mk('reef:t-four', { mate: 'reef', state: 'queued' }),
]
const keys = (ts: readonly Task[]) => ts.map((t) => t.key)

let fixture: Task[]
beforeAll(async () => {
  fixture = (await createTaskReader(fixtureFs(), 'https://jira.example.test/browse/')(MAIN)).tasks
})
const byKey = (k: string) => fixture.find((t) => t.key === k)!

describe('task routes', () => {
  it('reads the key of `#/tasks/<key>` and nothing from another hash', () => {
    expect(keyOfHash(taskHash('alpha-mate:alpha-worker-1'))).toBe('alpha-mate:alpha-worker-1')
    expect(keyOfHash('#/tasks/alpha-mate%3Aw-1')).toBe('alpha-mate:w-1')
    for (const h of ['#/tasks', '#/tasks/', '#/', '#/tasks/%E0%A4%A']) expect(keyOfHash(h), h).toBeUndefined()
  })

  it('draws the Tasks page for `#/tasks` and every hash below it, and the Crew Map otherwise', () => {
    expect(routeOf(PAGES, '#/tasks').page.key).toBe('tasks')
    expect(routeOf(PAGES, '#/tasks/alpha-mate:alpha-worker-1').page.key).toBe('tasks')
    for (const h of ['#/', '', '#/tasksx', '#/demo']) expect(routeOf(PAGES, h).page.key, h).toBe('crew')
  })

  it('puts Tasks below Crew Map in the menu', () => {
    const h = wrap(<AppPage hash="#/tasks/t-dune-04" />)
    expect(h).toMatch(/Crew Map.*Tasks/s)
    expect(h).toMatch(/ant-menu-item-selected[^>]*>(?:(?!<\/li>).)*Tasks/s)
    expect(h).not.toContain('Crew map') // the card title of the Crew Map page
  })
})

describe('search and filters', () => {
  it('searches the id, the title, the tags and the second-mate name, ignoring case', () => {
    expect(keys(SET.filter((t) => matches(t, f({ query: 'T-ONE' }))))).toEqual(['t-one'])
    expect(keys(SET.filter((t) => matches(t, f({ query: 'sample parser' }))))).toEqual(['reef:t-two'])
    expect(keys(SET.filter((t) => matches(t, f({ query: 'gamm' }))))).toEqual(['cove:t-three'])
    expect(keys(SET.filter((t) => matches(t, f({ query: ' reef ' }))))).toEqual(['reef:t-two', 'reef:t-four'])
  })

  it('takes a task with at least one selected tag', () => {
    expect(keys(SET.filter((t) => matches(t, f({ tags: ['beta', 'gamma'] }))))).toEqual(['reef:t-two', 'cove:t-three'])
  })

  it('filters by state chips, second mate and waiting, and all filters together', () => {
    expect(keys(SET.filter((t) => matches(t, f({ states: ['held', 'done'] }))))).toEqual(['t-one', 'cove:t-three'])
    expect(keys(SET.filter((t) => matches(t, f({ mate: 'reef' }))))).toEqual(['reef:t-two', 'reef:t-four'])
    expect(keys(SET.filter((t) => matches(t, f({ waiting: true }))))).toEqual(['cove:t-three'])
    expect(keys(SET.filter((t) => matches(t, f({ mate: 'reef', tags: ['alpha'] }))))).toEqual([])
  })

  it('lists the second mates with counts and no worker, and every tag once', () => {
    expect(matesOf(SET)).toEqual([
      { mate: 'cove', count: 1 },
      { mate: 'reef', count: 2 },
    ])
    expect(tagsOf(SET)).toEqual(['alpha', 'beta', 'gamma'])
  })

  it('keeps the visible order by state group, and previous and next follow it', () => {
    const visible = visibleTasks(SET, NO_FILTERS)
    expect(keys(visible)).toEqual(['reef:t-two', 'cove:t-three', 'reef:t-four', 't-one'])
    expect(placeOf(visible, SET, 'cove:t-three')).toMatchObject({ index: 1, total: 4, prev: { key: 'reef:t-two' }, next: { key: 'reef:t-four' } })
    // A task outside the filtered list uses the full list, so the buttons still work.
    const reefOnly = visibleTasks(SET, f({ mate: 'reef' }))
    expect(placeOf(reefOnly, SET, 't-one')).toMatchObject({ index: 3, total: 4, next: undefined })
  })

  it('names the priority numbers', () => {
    expect([0, 1, 2, 3, 4, 7, undefined].map(priorityWord)).toEqual(['Highest', 'High', 'Medium', 'Low', 'Lowest', '7', undefined])
  })
})

describe('task list', () => {
  const view = (p: Partial<TasksViewProps>) => wrap(<TasksView hash="#/tasks" loading={false} updated={0} onRetry={() => undefined} {...p} />)
  const payload = () => ({ envId: 'e', tasks: fixture, homes: [], errors: [] })

  it('groups the tasks in the order In flight, Held for the captain, Queued, Done, each with its count', () => {
    const h = view({ payload: payload() })
    expect([...h.matchAll(/data-group="(\w+)"/g)].map((m) => m[1])).toEqual(['in_flight', 'held', 'queued', 'done'])
    expect(text(h)).toMatch(/In flight 2 .*Held for the captain 1 .*Queued 2 .*Done 2/)
  })

  it('draws a row with the id, title, state word, type, repo and second mate, as a link to its hash', () => {
    const h = view({ payload: payload() })
    const row = /<a href="#\/tasks\/alpha-mate:alpha-worker-1".*?<\/a>/s.exec(h)![0]
    expect(text(row)).toContain('alpha-worker-1 Check the retry budget of the sample uploader In flight ship sample-a mate alpha-mate')
  })

  it('shows the read-only note, the search box and no Tags filter while no task has a tag', () => {
    const h = view({ payload: payload() })
    expect(h).toContain(READ_ONLY_NOTE)
    expect(h).toContain('aria-label="Search tasks"')
    expect(h).toContain('aria-label="Assignee"')
    expect(h).not.toContain('aria-label="Tags"')
    expect(text(h)).toContain('7 of 7 tasks')
    expect(text(h)).toContain('Waiting for you 1')
  })

  it('draws the Tags filter when a task has a tag', () => {
    expect(view({ payload: { envId: 'e', tasks: SET, homes: [], errors: [] } })).toContain('aria-label="Tags"')
  })

  it('shows a loading state with a status role and no row', () => {
    const h = view({ loading: true })
    expect(h).toContain('role="status"')
    expect(h).not.toContain('data-task-row')
  })

  it('shows an error with a Retry button when the read fails, and the record names of a partial read', () => {
    expect(text(view({ error: new Error('tasks request failed: 500') }))).toMatch(/could not be loaded.*tasks request failed: 500.*Retry/)
    const h = view({ payload: { envId: 'e', tasks: fixture, homes: [], errors: ['alpha-mate.backlog.md', 'recap.json'] } })
    expect(text(h)).toMatch(/Some records could not be read.*alpha-mate\.backlog\.md, recap\.json.*Retry/)
    expect(h).toContain('data-task-row') // the tasks that were read still show
  })

  it('says that no task exists when the home has none', () => {
    expect(text(view({ payload: { envId: 'e', tasks: [], homes: [], errors: [] } }))).toContain('No task exists in this home yet.')
  })

  it('says that nothing matches, with the query, and offers to clear', () => {
    const h = wrap(<TaskList tasks={SET} filters={f({ query: 'zzz' })} onClear={() => undefined} />)
    expect(text(h)).toContain('No task matches "zzz" and the filters.')
    expect(text(h)).toContain('Clear filters and search')
  })
})

describe('task modal', () => {
  const detail = (task: Task, p: Partial<TaskDetailProps> = {}) => wrap(<TaskDetail task={task} place={{ index: 3, total: 7 }} sheet={false} onClose={() => undefined} onLinked={() => undefined} {...p} />)
  const rowsOf = (task: Task) => detailRows(task, () => undefined).map(([l]) => l)

  it('shows the position, the breadcrumb, the title and the sections in order', () => {
    const t = text(detail(byKey('t-hazel-08')))
    expect(t).toContain('Task 4 of 7')
    expect(t).toMatch(/t-amber-01 \/ t-hazel-08 Split the sample parser module/)
    const order = ['Problem', 'Context', 'Options', 'References', 'Linked work items', 'History'].map((s) => t.indexOf(` ${s} `))
    expect(order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1]!))).toBe(true)
  })

  it('shows the Details rows in order and only with a value', () => {
    expect(rowsOf(byKey('t-dune-04'))).toEqual(['Priority', 'Type', 'Repo', 'Created', 'Hold until', 'Held reason'])
    expect(rowsOf(byKey('t-hazel-08'))).toEqual(['Type', 'Parent', 'Created'])
    expect(rowsOf(mk('k', { mate: 'reef', tags: ['alpha'], jira: { key: 'DEMO-1' }, updated: '2026-01-02' }))).toEqual(['Assignee', 'Tags', 'Updated', 'Jira'])
  })

  it('shows the second mate and the worker in the Assignee row', () => {
    const t = text(detail(byKey('alpha-mate:alpha-worker-1')))
    expect(t).toMatch(/Assignee alpha-mate worker alpha-worker-1/)
  })

  it('shows the read-only status chip with a word and a glyph', () => {
    expect(detail(byKey('t-dune-04'))).toMatch(/data-status-chip[^>]*><span aria-hidden="true">‖<\/span> Held for the captain/)
  })

  it('shows the board options, and says so when there is none', () => {
    expect(text(detail(byKey('t-dune-04')))).toMatch(/keep-90 Means Keep sample reports for 90 days\. Next A worker adds the cleanup job\. keep-all/)
    expect(text(detail(byKey('t-amber-01')))).toContain('This task has no options.')
  })

  it('shows the four reference groups, says when one is empty, and opens a URL in a new tab only for http(s)', () => {
    const h = detail(byKey('t-dune-04'))
    expect(text(h)).toMatch(/MRs 1 .*Docs 0 No doc\. Chat conversations 1 .*Links 0 No link\./)
    expect(h).toContain('<a href="https://git.example.test/sample/-/merge_requests/77" target="_blank" rel="noopener noreferrer">!77 Draft cleanup job</a>')
    const report = detail(byKey('t-cedar-03'))
    expect(report).toContain('data/t-cedar-03/report.md')
    expect(report).not.toMatch(/href="[^"]*report\.md"/)
    expect(text(detail(byKey('t-amber-01')))).toContain('No chat conversation.')
  })

  it('lists linked work items as links to their hash, and says so when there is none', () => {
    const h = detail(byKey('t-amber-01'))
    expect(h).toMatch(/data-link-group="blocks".*href="#\/tasks\/t-gale-07"/s)
    expect(h).toMatch(/data-link-group="subItems".*href="#\/tasks\/t-hazel-08"/s)
    expect(detail(byKey('t-gale-07'))).toMatch(/data-link-group="blockedBy".*href="#\/tasks\/t-amber-01"/s)
    expect(text(detail(byKey('t-cedar-03')))).toContain('This task has no linked work items.')
  })

  it('shows only the Jira key, as a link to the configured base, or as text without a URL', () => {
    const linked = detail(mk('k', { jira: { key: 'DEMO-30', url: 'https://jira.example.test/browse/DEMO-30' } }))
    expect(linked).toContain('<a href="https://jira.example.test/browse/DEMO-30" target="_blank" rel="noopener noreferrer">DEMO-30</a>')
    const plain = detail(mk('k', { jira: { key: 'DEMO-30' } }))
    expect(plain).not.toContain('href="https://jira')
    expect(text(plain)).toContain('Jira DEMO-30')
  })

  it('shows markup in a field as characters, and never links a script URL', () => {
    const h = detail(mk('k', { title: '<b>bold</b>', problem: '<img src=x onerror=alert(1)>', refs: { mrs: [{ text: 'bad', url: 'javascript:alert(1)' }], docs: [], chats: [], links: [] } }))
    expect(h).toContain('&lt;b&gt;bold&lt;/b&gt;')
    expect(h).not.toContain('<img')
    expect(h).not.toContain('javascript:')
  })

  it('on a narrow window shows the status chip and a closed Details toggle, and on a wide one the list and no toggle', () => {
    const narrow = detail(byKey('t-dune-04'), { sheet: true })
    expect(narrow).toMatch(/aria-expanded="false" aria-controls="task-details-list"/)
    expect(narrow).toContain('data-status-chip')
    expect(narrow).not.toContain('id="task-details-list"')
    const wide = detail(byKey('t-dune-04'))
    expect(wide).not.toContain('aria-controls="task-details-list"')
    expect(wide).toContain('id="task-details-list"')
  })

  it('shows the history newest first, and says so when there is none', () => {
    expect(text(detail(byKey('alpha-mate:alpha-worker-1')))).toMatch(/History working 2026-09-\d\d \d\d:\d\d checking the retry budget/)
    expect(text(detail(byKey('t-cedar-03')))).toContain('No status line yet.')
  })
})
