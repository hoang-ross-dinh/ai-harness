// A remote deck is read from its mirror under `state/remote-crew/<id>/` of the main home. The mirror is built from the fixtures:
// route delta-mate (host example-box) with two workers, a live link and a window list.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildCrew } from '../server/crew/model.js'
import { checkRoutes, parseLink, parseSecondmates } from '../server/crew/parse.js'
import { createReader, nodeFs, type Fs } from '../server/crew/reader.js'
import { FIXTURES, MAIN, expected, fixtureFs, stations, windowList } from './helpers.js'

const NOW = expected.now
const MIRROR = 'state/remote-crew/delta-mate'
const enoent = () => Object.assign(new Error('gone'), { code: 'ENOENT' })

// A text for a path under the main home, or null for a record that is not there (it is not listed, either). `tree` removes a whole folder.
type Edits = Record<string, string | null>
const edited = (get: () => Edits, tree = () => ''): Fs => ({
  list: async (d) => {
    const t = tree()
    if (t && d.startsWith(`${MAIN}/${t}`)) throw enoent()
    // A record that an edit deletes is not listed either, as in a copy that left it out.
    const rel = d.slice(MAIN.length + 1)
    return (await nodeFs.list(d)).filter((n) => get()[`${rel}/${n}`] !== null)
  },
  read: async (p) => {
    const rel = p.startsWith(MAIN + '/') ? p.slice(MAIN.length + 1) : ''
    const t = tree()
    if ((t && rel.startsWith(t)) || get()[rel] === null) throw enoent()
    return (get()[rel] ?? (await nodeFs.read(p))).replaceAll(expected.rootToken, FIXTURES)
  },
})
const readWith = async (edits: Edits, windows: string[] | null = windowList(), tree = '') => {
  const r = await createReader(edited(() => edits, () => tree), async () => windows)(MAIN)
  return { r, crew: buildCrew(r.files!, NOW) }
}
const deck = (c: ReturnType<typeof buildCrew>, id = 'delta-mate') => c.decks.find((d) => d.mate.id === id)!
const ROUTES = readFileSync(`${FIXTURES}/homes/main/data/secondmates.md`, 'utf8')

describe('remote deck from the mirror', () => {
  it('builds the deck of delta-mate from its mirror with the rules of a local deck', async () => {
    const { r, crew } = await readWith({})
    expect(r.errors).toEqual([])
    expect(deck(crew)).toMatchObject({ remote: true, link: { state: 'live' } })
    expect(deck(crew).workers.map((w) => [w.id, w.state, w.reason])).toEqual([
      ['delta-worker-1', 'working', null],
      ['delta-worker-2', 'waiting', 'decision'],
    ])
  })

  it('shows the mate from the main home records, not as stopped, although its window is on another host', async () => {
    const { crew } = await readWith({})
    expect(deck(crew).mate).toMatchObject({ state: 'working', last: 'relaying the fix to delta-worker-1' })
  })

  it('gives the mate of a remote deck the route host as written, and no other agent', async () => {
    const { crew } = await readWith({})
    expect(deck(crew).mate.host).toBe('example-box')
    const others = [crew.firstmate, ...crew.decks.filter((d) => !d.remote).map((d) => d.mate), ...crew.decks.flatMap((d) => d.workers)]
    expect(others.filter((s) => 'host' in s)).toEqual([])
  })

  it('opens no connection: the reader module imports nothing that reaches a network', () => {
    const src = readFileSync('server/crew/reader.ts', 'utf8')
    expect(src).not.toMatch(/node:(net|http|https|http2|tls|dgram|dns)|\bfetch\(|XMLHttpRequest|WebSocket|\bssh\b|\bscp\b|rsync/)
    // The one process it starts is tmux, with no shell.
    expect([...src.matchAll(/execFile\('([^']+)'/g)].map((m) => m[1])).toEqual(['tmux'])
  })

  it('reads a remote deck even when the local window list is unknown', async () => {
    const { crew } = await readWith({}, null)
    expect(deck(crew).workers.map((w) => w.state)).toEqual(['working', 'waiting'])
  })
})

describe('mirror identity', () => {
  it('shows the mate with no workers and reports the mirror when it does not exist', async () => {
    const { r, crew } = await readWith({}, windowList(), MIRROR)
    expect(r.errors).toEqual(['delta-mate.remote-crew'])
    expect(deck(crew).workers).toEqual([])
    expect(deck(crew).mate.state).toBe('working')
    expect(deck(crew).link).toMatchObject({ state: 'lost', reason: 'no link record' })
  })

  it('reads no worker from a mirror that has no .source', async () => {
    const { r, crew } = await readWith({ [`${MIRROR}/.source`]: null })
    expect(r.errors).toEqual(['delta-mate.remote-crew'])
    expect(deck(crew).workers).toEqual([])
  })

  it.each([
    ['another host', 'delta-mate other-box /srv/fm/homes/delta'],
    ['another home', 'delta-mate example-box /srv/fm/homes/other'],
    ['another id', 'other-mate example-box /srv/fm/homes/delta'],
    ['an extra word', 'delta-mate example-box /srv/fm/homes/delta extra'],
  ])('reads no worker from a mirror made for %s', async (_n, source) => {
    const { r, crew } = await readWith({ [`${MIRROR}/.source`]: source + '\n' })
    expect(r.errors).toEqual(['delta-mate.remote-crew'])
    expect(deck(crew).workers).toEqual([])
    expect(stations(crew)['delta-worker-1']).toBeUndefined()
  })

  it('reads no link and no window list from a mirror that failed the check either', async () => {
    const reads: string[] = []
    const base = edited(() => ({ [`${MIRROR}/.source`]: 'delta-mate other-box /srv/fm/homes/delta' }))
    await createReader({ ...base, read: (p) => (reads.push(p), base.read(p)) }, async () => null)(MAIN)
    expect(reads.filter((p) => p.includes('remote-crew'))).toEqual([`${MAIN}/state/remote-crew/delta-mate/.source`])
  })
})

describe('safe route ids', () => {
  const route = (id: string, extra = 'host: example-box; root: /srv/fm; home: /srv/fm/homes/x') => `- ${id} - a deck (${extra}; scope: s; projects: p; added 2026-01-01)\n`

  it('skips a route with the id .. and reads nothing under remote-crew/..', async () => {
    const reads: string[] = []
    const base = edited(() => ({ 'data/secondmates.md': ROUTES + route('..') }))
    const r = await createReader({ ...base, read: (p) => (reads.push(p), base.read(p)), list: (d) => (reads.push(d), base.list(d)) }, async () => null)(MAIN)
    expect(r.errors).toEqual(['...route'])
    expect(reads.filter((p) => p.includes('remote-crew/..'))).toEqual([])
    expect(buildCrew(r.files!, NOW).decks.map((d) => d.mate.id)).toEqual(['alpha-mate', 'beta-mate', 'gamma-mate', 'delta-mate'])
  })

  it.each(['.', '.hidden', '-lead', '_lead'])('skips the id %s and reports it', async (id) => {
    const { r, crew } = await readWith({ 'data/secondmates.md': ROUTES + route(id) })
    expect(r.errors).toEqual([id + '.route'])
    expect(crew.decks.map((d) => d.mate.id)).not.toContain(id)
  })

  it('keeps the first route of a duplicate id and reports the second', async () => {
    const local = '- delta-mate - local copy (home: /fixture-root/homes/alpha; scope: s; projects: p; added 2026-01-01)\n'
    const { r, crew } = await readWith({ 'data/secondmates.md': local + ROUTES.split('\n').filter((l) => l.startsWith('- delta-mate')).join('\n') + '\n' })
    expect(r.errors).toEqual(['delta-mate.duplicate'])
    expect(crew.decks).toHaveLength(1)
    // The first route is local, so the deck is the alpha home and no mirror is read.
    expect(deck(crew)).not.toHaveProperty('remote')
    expect(deck(crew).workers).toHaveLength(4)
  })

  it('checkRoutes keeps the id order and gives each refused route one error', () => {
    const rs = parseSecondmates(ROUTES + route('..') + route('delta-mate') + route('ok.id'))
    const c = checkRoutes(rs)
    expect(c.routes.map((x) => x.id)).toEqual(['alpha-mate', 'beta-mate', 'gamma-mate', 'delta-mate', 'ok.id'])
    expect(c.errors).toEqual(['...route', 'delta-mate.duplicate'])
  })
})

describe('remote liveness', () => {
  it('does not count a remote worker as gone when its window is on the remote host', async () => {
    const { crew } = await readWith({})
    expect(windowList()).not.toContain('fm-remote:w3')
    expect(stations(crew)['delta-worker-1']!.state).toBe('working')
  })

  it('counts a remote worker as gone when the mirror window list lacks its window', async () => {
    const { crew } = await readWith({ [`${MIRROR}/windows`]: 'fm-remote:w3\n' })
    expect(stations(crew)['delta-worker-1']!.state).toBe('working')
    expect(stations(crew)['delta-worker-2']!.state).toBe('stopped')
  })

  it('counts no worker as gone when the mirror has no window list', async () => {
    const { r, crew } = await readWith({ [`${MIRROR}/windows`]: null })
    expect(r.errors).toEqual([])
    expect(deck(crew).workers.map((w) => w.state)).toEqual(['working', 'waiting'])
  })

  it('does not take the window list of the local host for a remote deck', async () => {
    const { crew } = await readWith({ [`${MIRROR}/windows`]: 'fixt:fm-alpha-worker-1\n' })
    expect(deck(crew).workers.map((w) => w.state)).toEqual(['stopped', 'stopped'])
  })

  it('does not count the remote mate as gone by the local window list', async () => {
    const { crew } = await readWith({}, [])
    expect(deck(crew).mate.state).toBe('working')
    expect(deck(crew).workers.map((w) => w.state)).toEqual(['working', 'waiting'])
  })
})

describe('omitted records', () => {
  it('reports the record and keeps the last state of the worker', async () => {
    let edits: Edits = {}
    const read = createReader(edited(() => edits), async () => windowList())
    const good = buildCrew((await read(MAIN)).files!, NOW)
    // The producer left the status log out because it was over the limit, so the copy has no such file.
    edits = { [`${MIRROR}/state/delta-worker-1.status`]: null, [`${MIRROR}/.omitted`]: 'state/delta-worker-1.status\n' }
    const r = await read(MAIN)
    expect(r.errors).toEqual(['delta-worker-1.status'])
    expect(buildCrew(r.files!, NOW)).toEqual(good)
  })

  it('does not take an omitted busy-state record for a deleted one', async () => {
    let edits: Edits = {}
    const read = createReader(edited(() => edits), async () => windowList())
    await read(MAIN)
    edits = { [`${MIRROR}/state/delta-worker-1.busy-state`]: null, [`${MIRROR}/.omitted`]: 'state/delta-worker-1.busy-state\n' }
    const r = await read(MAIN)
    expect(r.errors).toEqual(['delta-worker-1.busy-state'])
    expect(buildCrew(r.files!, NOW).decks[3]!.workers[0]!.state).toBe('working')
    // Once the record is not omitted any more, a missing busy-state clears as it does for a local deck.
    edits = { [`${MIRROR}/state/delta-worker-1.busy-state`]: null }
    expect((await read(MAIN)).errors).toEqual([])
  })

  it('keeps a worker on its deck when its meta record was omitted', async () => {
    let edits: Edits = {}
    const read = createReader(edited(() => edits), async () => windowList())
    const good = buildCrew((await read(MAIN)).files!, NOW)
    // The meta file is how the reader finds a worker, so an omitted one must not make the worker vanish.
    edits = { [`${MIRROR}/state/delta-worker-2.meta`]: null, [`${MIRROR}/.omitted`]: 'state/delta-worker-2.meta\n' }
    const r = await read(MAIN)
    expect(r.errors).toEqual(['delta-worker-2.meta'])
    expect(buildCrew(r.files!, NOW)).toEqual(good)
    expect(stations(buildCrew(r.files!, NOW))['delta-worker-2']!.state).toBe('waiting')
    // Once the producer stops omitting it and the meta is really gone, the worker leaves the deck.
    edits = { [`${MIRROR}/state/delta-worker-2.meta`]: null }
    expect(buildCrew((await read(MAIN)).files!, NOW).decks[3]!.workers.map((w) => w.id)).toEqual(['delta-worker-1'])
  })

  it('keeps the listing of an omitted inbox message from adding a message that was never read', async () => {
    const { r, crew } = await readWith({ [`${MIRROR}/.omitted`]: 'state/delta-worker-1.inbox/009.msg\n' })
    expect(r.errors).toEqual(['009.msg'])
    expect(crew.messages.every((m) => !m.id.endsWith('009.msg'))).toBe(true)
  })

  it('reports every listed record and ignores a line that is no record path', async () => {
    const { r } = await readWith({ [`${MIRROR}/.omitted`]: 'state/delta-worker-1.inbox/001.msg\nstate/delta-worker-2.meta\n../../etc/passwd\nnot a path\n' })
    expect(r.errors).toEqual(['001.msg', 'delta-worker-2.meta'])
  })

  it('reports nothing for an empty .omitted file', async () => {
    expect((await readWith({ [`${MIRROR}/.omitted`]: '' })).r.errors).toEqual([])
  })
})

describe('link state', () => {
  const link = async (text: string | null) => deck((await readWith({ [`${MIRROR}/.link`]: text })).crew).link

  it('is live for a record under 30 seconds old', async () => {
    expect(await link(`live ${NOW / 1000 - 30}\n`)).toEqual({ state: 'live' })
  })
  it('is live at exactly 120 seconds and lost after it, with the age of the record', async () => {
    expect(await link(`live ${NOW / 1000 - 120}`)).toEqual({ state: 'live' })
    expect(await link(`live ${NOW / 1000 - 200}`)).toEqual({ state: 'lost', at: (NOW / 1000 - 200) * 1000, reason: 'no update' })
  })
  it('is lost when the record says so, with its reason', async () => {
    expect(await link(`lost ${NOW / 1000 - 240} box unreachable\n`)).toEqual({ state: 'lost', at: (NOW / 1000 - 240) * 1000, reason: 'box unreachable' })
  })
  it('is lost with no link record when the file is missing, empty or broken', async () => {
    for (const t of [null, '', 'live', 'live soon', 'gone 12', 'live -5']) expect(await link(t), String(t)).toEqual({ state: 'lost', at: null, reason: 'no link record' })
  })
  it('turns lost by the clock alone, with no change of the records', async () => {
    const { r } = await readWith({})
    // The fixture link is 30 s old at NOW, so it is 110 s old 80 s later and 130 s old 100 s later.
    expect(buildCrew(r.files!, NOW + 80_000).decks[3]!.link).toEqual({ state: 'live' })
    expect(buildCrew(r.files!, NOW + 100_000).decks[3]!.link).toMatchObject({ state: 'lost', reason: 'no update' })
  })
  it('cuts a long reason and never reads a second line', () => {
    expect(parseLink(`lost 100 ${'x'.repeat(200)}\nlive 100`, NOW)).toMatchObject({ reason: 'x'.repeat(80) })
    expect(parseLink('lost 100', NOW)).toMatchObject({ state: 'lost', reason: 'no reason given' })
  })
  it('is lost when the .link file is deleted after a live read, so a dead mirror does not look alive', async () => {
    let edits: Edits = {}
    const read = createReader(edited(() => edits), async () => windowList())
    expect(buildCrew((await read(MAIN)).files!, NOW).decks[3]!.link).toEqual({ state: 'live' })
    edits = { [`${MIRROR}/.link`]: null }
    expect(buildCrew((await read(MAIN)).files!, NOW).decks[3]!.link).toMatchObject({ state: 'lost', reason: 'no link record' })
  })
  it('keeps the workers of a deck with a lost link, in their last state', async () => {
    const c = deck((await readWith({ [`${MIRROR}/.link`]: `lost ${NOW / 1000 - 240} box unreachable` })).crew)
    expect(c.workers.map((w) => w.state)).toEqual(['working', 'waiting'])
  })
})

describe('fixture mirror', () => {
  it('has a source that equals the id, the host and the home of its route', () => {
    const route = parseSecondmates(ROUTES).find((r) => r.id === 'delta-mate')!
    expect(readFileSync(`${MAIN}/${MIRROR}/.source`, 'utf8')).toBe(`${route.id} ${route.host} ${route.home}\n`)
  })
  it('reads through the fixture fs with no change of the tree', async () => {
    expect((await fixtureFs().read(`${MAIN}/${MIRROR}/.link`)).trim()).toMatch(/^live \d+$/)
  })
})
