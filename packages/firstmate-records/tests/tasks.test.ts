// The task model on synthetic backlog, recap and status texts.
import { describe, expect, it } from 'vitest'
import { buildTasks, decodeHoldReason, parseBacklog, parseRecap, type TaskHome } from '../src/record-tasks.js'

// base64 of the UTF-8 text "Waits on the captain's choice (A or B)\nsecond line"
const ENCODED = 'fm-hold-v1:V2FpdHMgb24gdGhlIGNhcHRhaW4ncyBjaG9pY2UgKEEgb3IgQikKc2Vjb25kIGxpbmU='

const BACKLOG = `# Backlog

## In flight
- [ ] t-amber-01 - Move the sample parser to streaming reads (repo: demo-parser) (kind: ship) (priority: 1) (since 2026-12-01)
  body line that the page never shows
- **t-birch-02** - Add a retry budget (see notes) to the uploader (kind: scout) (since 2026-12-02)
- [ ] t-dune-04 - Choose the retention period https://github.com/example-org/demo/pull/77 (repo: demo-docs) (kind: scout) (since 2026-12-05) (hold: ${ENCODED}) (hold-kind: captain) (hold-until: 2027-01-12)
## Queued
- [ ] t-gale-07 - Write the retry notes (kind: docs) (hold: waits for the mirror) (hold-kind: parked) blocked-by: t-amber-01
- [ ] t-hazel-08 - Split the parser module parent: t-amber-01 blocked-by: t-gone-99 - waits on an archived task
- [ ] t-iris-09 - Plain row with no tags
free text that is not a task
## Done
- [x] t-cedar-03 - Report on the config keys data/t-cedar-03/report.md (kind: scout) (reported 2026-12-10) (hold: old reason) (hold-kind: captain)
`

describe('parseBacklog', () => {
  it('reads each bullet of the three sections with its trailing tags, and skips body lines and free text', () => {
    const rows = parseBacklog(BACKLOG)
    expect(rows.map((r) => [r.id, r.section])).toEqual([
      ['t-amber-01', 'in_flight'],
      ['t-birch-02', 'in_flight'],
      ['t-dune-04', 'in_flight'],
      ['t-gale-07', 'queued'],
      ['t-hazel-08', 'queued'],
      ['t-iris-09', 'queued'],
      ['t-cedar-03', 'done'],
    ])
    expect(rows[0]).toEqual({ id: 't-amber-01', title: 'Move the sample parser to streaming reads', section: 'in_flight', repo: 'demo-parser', kind: 'ship', priority: 1, created: '2026-12-01', deps: [] })
  })

  it('keeps a parenthesis in the middle of a title', () => {
    expect(parseBacklog(BACKLOG)[1]!.title).toBe('Add a retry budget (see notes) to the uploader')
  })

  it('reads the hold, its kind and date, and the dependency edges with a reason', () => {
    const rows = parseBacklog(BACKLOG)
    expect(rows[2]!.hold).toEqual({ reason: ENCODED, kind: 'captain', until: '2027-01-12' })
    expect(rows[3]!.deps).toEqual([{ type: 'blocked-by', id: 't-amber-01' }])
    expect(rows[4]!.deps).toEqual([
      { type: 'parent', id: 't-amber-01' },
      { type: 'blocked-by', id: 't-gone-99' },
    ])
  })

  it('takes any value and reads nothing outside a known section', () => {
    expect(parseBacklog(undefined)).toEqual([])
    expect(parseBacklog('- [ ] t-x - no section\n## Notes\n- [ ] t-y - unknown section\n')).toEqual([])
    expect(parseBacklog('## In flight\r\n- [ ] t-z - windows line\r\n').map((r) => r.title)).toEqual(['windows line'])
  })
})

describe('decodeHoldReason', () => {
  it('decodes a well-formed reason, with its line break', () => {
    expect(decodeHoldReason(ENCODED)).toBe("Waits on the captain's choice (A or B)\nsecond line")
    expect(decodeHoldReason('fm-hold-v1:w6l0w6k=')).toBe('été')
  })

  it('keeps plain text, a payload that does not re-encode, and bytes that are not UTF-8', () => {
    expect(decodeHoldReason('waits for the mirror')).toBe('waits for the mirror')
    expect(decodeHoldReason('fm-hold-v1:abc')).toBe('fm-hold-v1:abc')
    expect(decodeHoldReason('fm-hold-v1:YR==')).toBe('fm-hold-v1:YR==') // not canonical: the last bits are not zero
    expect(decodeHoldReason('fm-hold-v1:/w==')).toBe('fm-hold-v1:/w==') // the byte 0xff
  })
})

const RECAP = JSON.stringify({
  schema: 'fm-recap.v1',
  tasks: {
    't-dune-04': {
      problem: 'The archive grows without a limit.',
      context: '<b>Older</b> reports can be rebuilt.',
      options: [{ term: 'keep-90', means: 'Keep 90 days.', next: 'A worker adds the job.' }, { term: '' }],
      links: [
        { kind: 'ticket', code: 'DEMO-30', url: 'https://tickets.example.test/DEMO-30' },
        { kind: 'mr', code: '!77', url: 'https://git.example.test/demo/-/merge_requests/77', text: 'Draft cleanup job' },
        { kind: 'slack', code: 'thread-1', url: 'javascript:alert(1)' },
        { kind: 'report', code: 'data/t-dune-04/report.md' },
        { kind: 'wiki', code: 'x', url: 'https://example.test' },
      ],
    },
    'harbor:t-ember-05': { questions: [{ id: 'Q1' }] },
    't-orphan-00': { problem: 'No backlog row has this key.' },
  },
})

describe('parseRecap', () => {
  it('reads the fields of each item and drops a bad option, link kind or url scheme', () => {
    const item = parseRecap(RECAP)['t-dune-04']!
    expect(item.options).toEqual([{ term: 'keep-90', means: 'Keep 90 days.', next: 'A worker adds the job.' }])
    expect(item.links.map((l) => [l.kind, l.url ?? null])).toEqual([
      ['ticket', 'https://tickets.example.test/DEMO-30'],
      ['mr', 'https://git.example.test/demo/-/merge_requests/77'],
      ['slack', null],
      ['report', null],
    ])
    expect(item.asks).toBe(true)
    expect(parseRecap(RECAP)['harbor:t-ember-05']!.asks).toBe(true)
  })

  it('gives no item for another schema or a text that is not JSON', () => {
    expect(parseRecap('{"schema":"other","tasks":{"a":{}}}')).toEqual({})
    expect(parseRecap('not json')).toEqual({})
    expect(parseRecap(undefined)).toEqual({})
  })
})

const main: TaskHome = {
  backlog: BACKLOG,
  workers: ['t-amber-01'],
  status: { 't-amber-01': 'working [at=1765000000]: started\nnot a status line\ndone [at=1765100000]: finished the parser\n' },
}
const deck: TaskHome = { mate: 'harbor', backlog: '## Queued\n- [ ] t-ember-05 - Approve the palette (kind: scout)\n- [ ] t-amber-01 - Same id in another home\n', workers: [], status: {} }

describe('buildTasks', () => {
  const tasks = buildTasks([main, deck], RECAP, { jiraBase: 'https://jira.example.test/browse/' })
  const byKey = Object.fromEntries(tasks.map((t) => [t.key, t]))

  it('keys a main-home task by its id and a second-mate task by `<mate>:<id>`', () => {
    expect(tasks.map((t) => t.key)).toEqual(['t-amber-01', 't-birch-02', 't-dune-04', 't-gale-07', 't-hazel-08', 't-iris-09', 't-cedar-03', 'harbor:t-ember-05', 'harbor:t-amber-01'])
    expect(byKey['harbor:t-ember-05']!.mate).toBe('harbor')
    expect(byKey['t-amber-01']!.mate).toBeUndefined()
  })

  it('puts a captain hold outside Done in the held state, and keeps another hold kind in its section', () => {
    expect(byKey['t-dune-04']!.state).toBe('held')
    expect(byKey['t-gale-07']!.state).toBe('queued')
    expect(byKey['t-gale-07']!.holdReason).toBe('waits for the mirror')
    expect(byKey['t-cedar-03']!.state).toBe('done')
  })

  it('decodes the held reason and reads the hold date', () => {
    expect(byKey['t-dune-04']).toMatchObject({ holdReason: "Waits on the captain's choice (A or B)\nsecond line", holdUntil: '2027-01-12' })
  })

  it('keeps only ship and scout as a type', () => {
    expect(byKey['t-amber-01']!.type).toBe('ship')
    expect(byKey['t-gale-07']!.type).toBeUndefined()
  })

  it('leaves out each field that has no record value', () => {
    const t = byKey['t-iris-09']!
    for (const f of ['type', 'repo', 'mate', 'worker', 'priority', 'parent', 'created', 'updated', 'holdUntil', 'holdReason', 'jira', 'problem', 'context']) expect(t, f).not.toHaveProperty(f)
    expect(t.tags).toEqual([])
  })

  it('drops the created date of a Done task and uses its closed date as the update', () => {
    expect(byKey['t-cedar-03']).not.toHaveProperty('created')
    expect(byKey['t-cedar-03']!.updated).toBe('2026-12-10')
  })

  it('reads the history newest first and the update from its newest time, and names a worker that has a meta record', () => {
    const t = byKey['t-amber-01']!
    expect(t.history).toEqual([
      { state: 'done', at: 1765100000000, text: 'finished the parser' },
      { state: 'working', at: 1765000000000, text: 'started' },
    ])
    expect(t.updated).toBe('2025-12-07')
    expect(t.worker).toBe('t-amber-01')
  })

  it('links dependencies inside one home and drops a target that is not in the backlog', () => {
    expect(byKey['t-gale-07']!.linked.blockedBy.map((r) => r.key)).toEqual(['t-amber-01'])
    expect(byKey['t-amber-01']!.linked.blocks.map((r) => r.key)).toEqual(['t-gale-07'])
    expect(byKey['t-amber-01']!.linked.subItems.map((r) => r.key)).toEqual(['t-hazel-08'])
    expect(byKey['t-hazel-08']!.parent).toEqual({ key: 't-amber-01', id: 't-amber-01', title: 'Move the sample parser to streaming reads' })
    expect(byKey['t-hazel-08']!.linked.blockedBy).toEqual([])
    expect(byKey['harbor:t-amber-01']!.linked.blocks).toEqual([])
  })

  it('builds the Jira url from the base and the key, never from the stored url', () => {
    expect(byKey['t-dune-04']!.jira).toEqual({ key: 'DEMO-30', url: 'https://jira.example.test/browse/DEMO-30' })
    expect(buildTasks([main], RECAP)[2]!.jira).toEqual({ key: 'DEMO-30' })
  })

  it('takes no Jira key from a code of another pattern', () => {
    const recap = JSON.stringify({ schema: 'fm-recap.v1', tasks: { 't-iris-09': { links: [{ kind: 'ticket', code: 'demo-30', url: 'https://x.example.test' }] } } })
    expect(buildTasks([main], recap)[5]!.jira).toBeUndefined()
  })

  it('moves the links of the title into references and keeps the board text as given', () => {
    const t = byKey['t-dune-04']!
    expect(t.title).toBe('Choose the retention period')
    expect(t.refs.mrs).toEqual([
      { text: '!77 Draft cleanup job', url: 'https://git.example.test/demo/-/merge_requests/77' },
      { text: '#77', url: 'https://github.com/example-org/demo/pull/77' },
    ])
    expect(t.refs.docs).toEqual([{ text: 'data/t-dune-04/report.md' }])
    expect(t.refs.chats).toEqual([{ text: 'thread-1' }])
    expect(t.refs.links).toEqual([{ text: 'DEMO-30', url: 'https://tickets.example.test/DEMO-30' }])
    expect(t.context).toBe('<b>Older</b> reports can be rebuilt.')
    expect(byKey['t-cedar-03']!.refs.docs).toEqual([{ text: 'data/t-cedar-03/report.md' }])
    expect(byKey['t-cedar-03']!.title).toBe('Report on the config keys')
  })

  it('marks a task waiting when it is held for the captain or its board item asks, and never a Done task', () => {
    expect(tasks.filter((t) => t.waiting).map((t) => t.key)).toEqual(['t-dune-04', 'harbor:t-ember-05'])
  })

  it('ignores a board item with no backlog row and keeps the first row of a repeated id', () => {
    expect(byKey['t-orphan-00']).toBeUndefined()
    const twice = buildTasks([{ backlog: '## Queued\n- [ ] t-x - first\n- [ ] t-x - second\n', workers: [], status: {} }], undefined)
    expect(twice.map((t) => t.title)).toEqual(['first'])
  })
})

describe('buildTasks with parsed rows', () => {
  it('builds from the rows of a home and ignores its backlog text', () => {
    const rows = parseBacklog('## Queued\n- [ ] r-one - First row (kind: ship) blocked-by: r-two\n- [ ] r-two - Second row\n')
    const backlog = '## Queued\n- [ ] ignored - Not read\n'
    const [one, two] = buildTasks([{ mate: 'reef', rows, backlog, workers: [], status: {} }], undefined)
    expect(one).toMatchObject({ key: 'reef:r-one', title: 'First row', type: 'ship', mate: 'reef' })
    expect(one!.linked.blockedBy).toEqual([{ key: 'reef:r-two', id: 'r-two', title: 'Second row' }])
    expect(two!.linked.blocks.map((t) => t.id)).toEqual(['r-one'])
    expect([one, two].some((t) => t!.id === 'ignored')).toBe(false)
  })

  it('carries the description of a row and leaves it out when the row has none', () => {
    const rows = [{ ...parseBacklog('## Queued\n- [ ] r-one - First row\n')[0]!, description: 'Some **bold** text' }, ...parseBacklog('## Queued\n- [ ] r-two - Second row\n')]
    const [one, two] = buildTasks([{ rows, backlog: '', workers: [], status: {} }], undefined)
    expect(one!.description).toBe('Some **bold** text')
    expect('description' in two!).toBe(false)
  })
})
