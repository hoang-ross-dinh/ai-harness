// Reader and refresh timer on an in-memory firstmate home, with synthetic records.
import { expect, test } from 'claude-code/testing'
import { createCache, readFiles } from '../hooks/data/reader.js'
import { fileSource } from '../hooks/data/source.js'
import { COMMAND, fake, RENDER, ROOT, SECONDMATES, START, tree, world } from './helpers/host.ts'

test('reads the main home, each second-mate home, the handled inbox and the tmux windows', async () => {
  const { $, calls } = fake(tree())
  const files = await readFiles($ as never, createCache(), ROOT)
  expect(Object.keys(files!.homes)).toEqual(['firstmate', 'alpha-mate'])
  expect(Object.keys(files!.homes.firstmate!.meta)).toEqual(['alpha-mate']) // other-ship is not a second mate
  expect(Object.keys(files!.homes.firstmate!.inbox['alpha-mate']!)).toEqual(['002.msg', 'handled/001.msg'])
  expect(files!.homes['alpha-mate']!.status['alpha-sample']).toContain('tests')
  expect(files!.windows).toEqual(['sess:fm-alpha-mate', 'sess:fm-alpha-sample'])
  expect(calls.runs).toEqual([['tmux', 'list-windows', '-a', '-F', '#{session_name}:#{window_name}']])
})

test('an unreadable file shows its last known text, and a failed tmux gives null windows', async () => {
  const fs = tree()
  const status = `${ROOT}/state/alpha-mate.status`
  const first = fake(fs)
  const cache = createCache()
  await readFiles(first.$ as never, cache, ROOT)
  const broken = fake(fs, { failRead: new Set([status]), tmux: async () => ({ exitCode: 1, stdout: '' }) })
  const files = await readFiles(broken.$ as never, cache, ROOT)
  expect(files!.homes.firstmate!.status['alpha-mate']).toContain('hello')
  expect(files!.windows).toBeNull()
})

test('a file that never existed reads as empty, and no second-mate list makes the directory a second mate home', async () => {
  const fs = tree()
  fs.delete(`${ROOT}/state/alpha-mate.status`)
  const files = await readFiles(fake(fs).$ as never, createCache(), ROOT)
  expect(files!.homes.firstmate!.status['alpha-mate']).toBe('')
  fs.delete(`${ROOT}/data/secondmates.md`)
  const self = await readFiles(fake(fs).$ as never, createCache(), ROOT) // a home with no list: one deck, its own state
  expect(self!.secondmates).toContain('- fm - this home (home: /fm;')
  expect(Object.keys(self!.homes.fm!.meta).sort()).toEqual(['alpha-mate', 'other-ship'])
  const empty = new Map([[`${ROOT}/bin/fm-session-start.sh`, '']]) // no list and no state: nothing to show
  expect(await readFiles(fake(empty).$ as never, createCache(), ROOT)).toBeNull()
})

test('a file that disappears after a good read keeps its last known text', async () => {
  const fs = tree()
  const cache = createCache()
  await readFiles(fake(fs).$ as never, cache, ROOT)
  fs.delete(`${ROOT}/state/alpha-mate.status`)
  const files = await readFiles(fake(fs).$ as never, cache, ROOT)
  expect(files!.homes.firstmate!.status['alpha-mate']).toContain('hello')
})

test('an unlistable state directory keeps the last listing, or gives null on the first read', async () => {
  const fs = tree()
  const cache = createCache()
  expect(await readFiles(fake(new Map([[`${ROOT}/data/secondmates.md`, SECONDMATES]])).$ as never, createCache(), ROOT)).toBeNull()
  await readFiles(fake(fs).$ as never, cache, ROOT)
  const broken = fake(fs)
  broken.$.fs.list = async () => {
    throw new Error('EIO')
  }
  const files = await readFiles(broken.$ as never, cache, ROOT)
  expect(Object.keys(files!.homes.firstmate!.meta)).toEqual(['alpha-mate'])
})

test('a second-mate list that no longer parses keeps the last good routes', async () => {
  const fs = tree()
  const cache = createCache()
  await readFiles(fake(fs).$ as never, cache, ROOT)
  fs.set(`${ROOT}/data/secondmates.md`, '- alpha-mate - garbled line without fields\n')
  const files = await readFiles(fake(fs).$ as never, cache, ROOT)
  expect(Object.keys(files!.homes)).toEqual(['firstmate', 'alpha-mate'])
  fs.set(`${ROOT}/data/secondmates.md`, '# no second mates left\n')
  expect(Object.keys((await readFiles(fake(fs).$ as never, cache, ROOT))!.homes)).toEqual(['firstmate'])
})

test('a relative or dotted home is not read, and an id of __proto__ is a plain key', async () => {
  const fs = tree()
  fs.set(`${ROOT}/data/secondmates.md`,
    '- rel-mate - R. (home: ../x; scope: s; projects: p; added 2026-01-01)\n' +
    '- dot-mate - D. (home: /a/../etc; scope: s; projects: p; added 2026-01-01)\n' +
    '- __proto__ - P. (home: /mates/p; scope: s; projects: p; added 2026-01-01)\n')
  fs.set(`${ROOT}/state/__proto__.meta`, 'kind=secondmate\n')
  fs.set('/mates/p/state/x.meta', 'kind=ship\n')
  const { $, calls } = fake(fs)
  const files = await readFiles($ as never, createCache(), ROOT)
  expect(Object.keys(files!.homes)).toEqual(['firstmate', '__proto__'])
  expect(calls.lists.some((d) => d.includes('..'))).toBe(false)
  expect(await readFiles($ as never, createCache(), 'relative/root')).toBeNull()
})

test('an inbox message is read once', async () => {
  const { $, calls } = fake(tree())
  const cache = createCache()
  await readFiles($ as never, cache, ROOT)
  await readFiles($ as never, cache, ROOT)
  expect(calls.reads.filter((p) => p.endsWith('002.msg'))).toHaveLength(1)
  expect(calls.reads.filter((p) => p.endsWith('alpha-mate.status'))).toHaveLength(2)
})

test('while the pane is closed nothing is read and no timer runs', async ($, on) => {
  const { clock, calls } = world(on)
  await $.session.start(START)
  await clock.advance(10_000)
  expect(calls.reads).toEqual([])
  expect(calls.runs).toEqual([])
})

test('opening the pane reads at once, then every 2 s, and closing the pane stops it', async ($, on) => {
  const { clock, calls, journal } = world(on)
  await $.session.start(START)
  await $.command.run(COMMAND)
  expect(journal.opened).toBe(1)
  await clock.advance(0)
  const afterOpen = calls.runs.length
  expect(afterOpen).toBe(1)
  await clock.advance(2000)
  expect(calls.runs.length).toBe(afterOpen + 1)
  await clock.advance(4000)
  expect(calls.runs.length).toBe(afterOpen + 3)
  await $.command.run(COMMAND) // toggle: closes
  expect(journal.closed).toBe(1)
  const frozen = calls.runs.length
  await clock.advance(10_000)
  expect(calls.runs.length).toBe(frozen)
})

test('every poll draws, never writes, and runs only the one tmux command', async ($, on) => {
  const { clock, calls, journal } = world(on)
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  await $.ui.render(RENDER as never)
  const first = journal.invalidations
  expect(first).toBeGreaterThan(0)
  await clock.advance(2000)
  await $.ui.render(RENDER as never)
  await clock.advance(2000)
  expect(journal.invalidations).toBeGreaterThan(first)
  expect(journal.writes).toBe(0)
  expect(new Set(calls.runs.map((a) => a.join(' '))).size).toBe(1)
})

test('the first poll reads the second-mate list and draws', async ($, on) => {
  const { clock, calls, journal } = world(on)
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  const before = journal.invalidations
  expect(before).toBeGreaterThan(0)
  expect(calls.reads.some((p) => p.endsWith('secondmates.md'))).toBe(true)
})

test('a pane closed without the ui.close hook stops the timer', async ($, on) => {
  const { clock, calls, journal, escape } = world(on)
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  await clock.advance(2000)
  expect(calls.runs.length).toBeGreaterThan(1)
  escape()
  await clock.advance(2000) // the next tick sees the pane gone
  const stopped = calls.runs.length
  const asks = journal.panesCalls
  await clock.advance(10_000)
  expect(calls.runs.length).toBe(stopped)
  expect(journal.panesCalls).toBe(asks)
  await $.command.run(COMMAND) // reopens at once: the engine says the pane is not up
  expect(journal.opened).toBe(2)
})

test('a hung read does not keep a closed pane polling', async ($, on) => {
  const { clock, journal, escape } = world(on, { hangRead: new Set([`${ROOT}/state/alpha-mate.status`]) })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  await clock.advance(4000)
  escape()
  await clock.advance(2000)
  const asks = journal.panesCalls
  await clock.advance(20_000)
  expect(journal.panesCalls).toBe(asks)
})

test('an unreadable home keeps the refresh running and draws an error line', async ($, on) => {
  // a home (the marker and the data directory) whose record list is not readable
  const fs = new Map([[`${ROOT}/bin/fm-session-start.sh`, ''], [`${ROOT}/AGENTS.md`, ''], [`${ROOT}/data/CLAUDE.md`, '']])
  const { clock, calls } = world(on, { fs })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  const first = calls.exists.length
  expect(first).toBeGreaterThan(0)
  await clock.advance(20_000)
  expect(calls.exists.length).toBeGreaterThan(first + 5)
  const ui = await $.ui.mount({ ...RENDER, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'cannot read the firstmate records' })).toBeDefined()
  await ui.unmount()
})

test('a relative working directory is not a home: the hint shows and nothing is read', async ($, on) => {
  const { clock, calls } = world(on, { cwd: 'fm/h' })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(10_000)
  expect(calls.reads.length + calls.lists.length + calls.runs.length).toBe(0)
  const ui = await $.ui.mount({ ...RENDER, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'quarterdeck is off: fm/h is not a firstmate home' })).toBeDefined()
  await ui.unmount()
})

test('with the last crew shown, a vanished record list keeps the crew on screen', async ($, on) => {
  const { clock, fs, journal } = world(on)
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  fs.delete(`${ROOT}/data/secondmates.md`)
  await clock.advance(4000)
  const ui = await $.ui.mount({ ...RENDER, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'alpha-mate' })).toBeDefined()
  expect(journal.invalidations).toBeGreaterThan(1)
  await ui.unmount()
})

test('a hung tmux gives one run, not one per tick', async ($, on) => {
  const { clock, calls } = world(on, { tmux: () => new Promise(() => {}) })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  await clock.advance(6000)
  expect(calls.runs.length).toBe(1)
})

test('the file data source reads the same files as the reader and keeps the last good text in its cache', async () => {
  const fs = tree()
  const cache = createCache()
  const source = fileSource(fake(fs).$ as never, ROOT, cache)
  expect(Object.keys(source)).toEqual(['read']) // the seam is one method
  const files = await source.read()
  expect(files).toEqual(await readFiles(fake(fs).$ as never, createCache(), ROOT))
  fs.delete(`${ROOT}/state/alpha-mate.status`)
  const again = await fileSource(fake(fs).$ as never, ROOT, cache).read()
  expect(again!.homes.firstmate!.status['alpha-mate']).toContain('hello')
})
