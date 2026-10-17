// The live quarterdeck drawing: layout plan, marks, station and log rows, and the pane through the mod.
import { expect, test } from 'claude-code/testing'
import { quarterdeck } from '../hooks/draw.js'
import { BAD_HOME, BRANCH_COLS, DIR, FIRSTMATE_MARK, NO_HOME, NO_MESSAGES, NO_READ, READING, SPINE_COLS, STATE, branchRows, clock, logParts, logString, plan, stationParts, stationString, width } from '../hooks/layout.js'
import { COMMAND, RENDER, START, world as realWorld } from './support.ts'

const crew = (workerCounts: number[]) => ({
  firstmate: { id: 'firstmate', name: 'firstmate', state: 'working', age: 'now', last: '' },
  decks: workerCounts.map((n, i) => ({
    lastAt: 0,
    mate: { id: `m${i}`, name: `mate-${i}`, state: 'idle', age: '1m', last: 'ok' },
    workers: Array.from({ length: n }, (_, j) => ({ id: `w${i}${j}`, name: `w-${i}-${j}`, state: 'working', age: '2m', last: 'x' })),
  })),
  messages: [],
})

// Known wide characters, written by hand and independent of layout.js: a terminal draws each in 2 columns.
const KNOWN_WIDE = new Set(['✅', '❌', '⚡', '⏳', '⭐', '➕', '⌚', '❓', '漢', '字', '日', '한', 'ア', '😀', '👍', '🚀'])
const wide = (cp: number) => KNOWN_WIDE.has(String.fromCodePoint(cp))

test('every mark is one code point and one column wide', () => {
  const marks = [FIRSTMATE_MARK, ...Object.values(STATE).map((s: { mark: string }) => s.mark), DIR.down.mark, DIR.up.mark]
  expect(marks).toEqual(['⎈', '●', '○', '◆', '✖', '▼', '▲'])
  for (const m of marks) {
    expect([...m]).toHaveLength(1)
    expect(wide(m.codePointAt(0)!)).toBe(false)
  }
})

test('marks and colors follow the spec', () => {
  expect(STATE).toMatchObject({ working: { color: 'green' }, idle: { color: 'gray' }, waiting: { color: 'yellow' }, stopped: { color: 'red' } })
  expect(DIR).toMatchObject({ down: { color: 'cyan' }, up: { color: 'green' } })
})

test('a station line has the mark, short name, age and the first 20 characters of the last report', () => {
  const st = stationParts({ state: 'working', name: 'gamma-mate', age: '1m', last: 'draft is up and a very long tail' })
  expect(st).toEqual({ mark: '● ', color: 'green', name: 'gamma-mate', tail: '  1m  draft is up and a ve' })
  expect(stationString({ state: 'idle', name: 'x', age: '', last: '' })).toBe('○ x')
  expect(stationParts({ state: 'working', name: 'firstmate', age: '', last: '' }, true).mark).toBe('⎈ ')
  expect(stationString({ state: 'working', name: 'gamma-mate', age: '1m', last: 'draft is up' })).toBe('● gamma-mate  1m  draft is up')
})

test('branch rows draw a tree: a mate line, then one line per worker', () => {
  expect(branchRows(0)).toEqual(['  '])
  expect(branchRows(1)).toEqual(['│ ', '└─'])
  expect(branchRows(3)).toEqual(['│ ', '├─', '├─', '└─'])
  expect(branchRows(2, 1)).toEqual(['│ ', '├─', '├─', '└─'])
})

test('the spine has one row per drawn row and a connector on each mate line', () => {
  const p = plan(crew([1, 2, 0]) as never, { now: 0 })
  const heights = [1, 2, 0].map((w) => 1 + w + 2)
  expect(p.spine).toHaveLength(1 + heights.reduce((a, b) => a + b, 0))
  expect(p.spine.every((r: string) => [...r].length === SPINE_COLS)).toBe(true)
  expect(p.decks.map((d: { row: number }) => d.row)).toEqual([1, 5, 10])
  expect(p.spine[0]).toBe('┌──')
  expect(p.decks.map((d: { row: number }) => p.spine[d.row + 1])).toEqual(['├──', '├──', '└──'])
  expect(p.decks[0].branch.every((r: string) => [...r].length === BRANCH_COLS)).toBe(true)
})

test('a log row reads time, sender, mark, receiver and text', () => {
  const at = new Date(2026, 0, 2, 23, 20).getTime()
  expect(clock(at)).toBe('23:20')
  const m = { at, from: 'firstmate', to: 'cod-alpha-sample', dir: 'down', text: 'backoff option A' }
  expect(logParts(m)).toEqual({ time: '23:20 ', from: 'firstmate ', dir: DIR.down, mark: '▼', to: ' alpha-sample  ', text: 'backoff option A' })
  expect(logString({ ...m, to: 'gamma-mate' })).toBe('23:20 firstmate ▼ gamma-mate  backoff option A')
})

// --- widths: every drawn line fits its budget, for hostile input too ---

// An independent width count: known wide characters 2, combining marks 0, a base followed by U+FE0F 2.
const cols = (str: string) => {
  const chars = [...str]
  let n = 0
  for (let i = 0; i < chars.length; i++) {
    const cp = chars[i].codePointAt(0)!
    if ((cp >= 0x300 && cp <= 0x36f) || cp === 0x200b || cp === 0xfe0f) continue
    n += wide(cp) || chars[i + 1] === '\uFE0F' ? 2 : 1
  }
  return n
}

type Node = { type: string; props: Record<string, any>; children?: any[] }
const table = {
  Box: (p: any) => ({ type: 'Box', props: p, children: p.children }),
  Text: (p: any) => ({ type: 'Text', props: p, children: p.children }),
  Raster: (p: any) => ({ type: 'Raster', props: p }),
}
const text = (n: any): string => (typeof n === 'string' ? n : (n.children ?? []).map(text).join(''))
// Outermost Text lines, in order, with the deck or spine they belong to.
const lines = (n: any, out: string[] = []): string[] => {
  if (typeof n === 'string') return out
  if (n.type === 'Text') out.push(text(n))
  else (n.children ?? []).forEach((c: any) => lines(c, out))
  return out
}
const find = (n: any, pred: (n: Node) => boolean, out: Node[] = []): Node[] => {
  if (typeof n === 'string') return out
  if (pred(n)) out.push(n)
  ;(n.children ?? []).forEach((c: any) => find(c, pred, out))
  return out
}
const view = (c: any, log: any[] = [], extra: Record<string, unknown> = {}) => ({ crew: c, log, now: 0, ...extra })
const msg = (i: number) => ({ at: Date.UTC(2026, 0, 2, 10, 0, 0) + i * 60000, from: 'firstmate', to: 'alpha-mate', dir: 'down', text: 'steer ' + i })
const NASTY = '漢字漢字漢字漢字漢字漢字漢字漢字漢字漢字'
const EMOJI = '✅❌⚡⏳⭐➕⌚❓'.repeat(4)

test('station lines fit 43 columns for wide characters, long ids and an unknown state', () => {
  const cases = [
    { state: 'working', name: 'a'.repeat(17), age: '12m', last: NASTY },
    { state: 'working', name: 'b'.repeat(40), age: '59m', last: 'x'.repeat(40) },
    { state: 'working', name: NASTY, age: '3h', last: NASTY },
    { state: 'nonsense', name: 'alpha-mate', age: '5d', last: 'ok' },
    { state: 'idle', name: 'x', age: '', last: '😀'.repeat(30) },
  ]
  for (const a of cases) {
    expect(cols(stationString(a))).toBeLessThanOrEqual(43)
    expect(width(stationString(a))).toBe(cols(stationString(a)))
  }
  expect(stationString(cases[3]).startsWith('○ ')).toBe(true) // unknown state draws as idle
  expect(stationString({ state: 'working', name: 'a', age: '1m' } as never)).toBe('● a  1m') // no last text
})

test('record text is cut by code point and cleaned of control characters', () => {
  const emoji = stationString({ state: 'idle', name: 'n', age: '', last: 'a'.repeat(19) + '😀' + 'tail' })
  expect(emoji).toContain('😀')
  expect(emoji).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/)
  const dirty = stationString({ state: 'idle', name: 'n', age: '', last: 'a\tb\x1b[31mc\nd' })
  expect(dirty).not.toMatch(/[\u0000-\u001f]/)
  expect(logString({ ...msg(1), text: 'a\x1b[2Jb\tc' })).not.toMatch(/[\u0000-\u001f]/)
})

test('log lines fit 50 columns', () => {
  for (const text of [NASTY.repeat(3), 'x'.repeat(200), '😀'.repeat(60)]) {
    expect(cols(logString({ ...msg(1), from: 'c'.repeat(40), to: 'd'.repeat(40), text }))).toBeLessThanOrEqual(50)
  }
})

test('the hint lines fit 50 columns', () => {
  for (const h of [NO_HOME, BAD_HOME, NO_READ, READING, NO_MESSAGES]) expect(cols(h)).toBeLessThanOrEqual(50)
})

const station = (id: string, extra: Record<string, unknown> = {}) => ({ id, kind: 'ship', name: id, state: 'working', age: '1m', last: 'ok', ...extra })
const crewOf = (counts: number[], extra: Record<string, unknown> = {}) => ({
  firstmate: { id: 'firstmate', name: 'firstmate', state: 'working', age: 'now', last: 'x'.repeat(60) },
  decks: counts.map((n, i) => ({
    lastAt: 0,
    mate: station(`mate-${i}`, { kind: 'secondmate', last: NASTY, ...extra }),
    workers: Array.from({ length: n }, (_, j) => station(`w-${i}-${j}`, { last: NASTY })),
  })),
  messages: [],
})

function drawn(c: any, log: any[] = [], extra: Record<string, unknown> = {}) {
  const tree = quarterdeck(table as never, view(c, log, extra))
  const spine = find(tree, (n) => n.type === 'Raster' && n.props.key === 'spine')[0]
  const decks = find(tree, (n) => n.type === 'Box' && String(n.props.key).startsWith('deck-'))
  return { tree, spine, decks }
}

test('3 second mates with 1, 2 and 2 workers draw 3 decks with 2, 3 and 3 station lines', () => {
  const { spine, decks, tree } = drawn(crewOf([1, 2, 2]))
  expect(decks).toHaveLength(3)
  expect(decks.map((d) => lines(d).length)).toEqual([2, 3, 3])
  expect(spine.props).toMatchObject({ columns: 3, rows: 1 + (2 + 2) + (3 + 2) + (3 + 2) })
  const rasters = find(tree, (n) => n.type === 'Raster')
  expect(rasters.filter((r) => r.props.columns === 2).map((r) => r.props.rows)).toEqual([2, 3, 3])
})

test('10 workers in one deck, an empty crew, a deck with no workers and a remote deck all fit', () => {
  const big = drawn(crewOf([10]))
  expect(lines(big.decks[0])).toHaveLength(11)
  expect(big.spine.props.rows).toBe(1 + 11 + 2)
  const empty = drawn(crewOf([]))
  expect(empty.decks).toEqual([])
  expect(empty.spine.props.rows).toBe(1)
  const none = drawn(crewOf([0]))
  expect(lines(none.decks[0])).toHaveLength(1)
  const remote = crewOf([0])
  remote.decks[0].mate = station('far-mate', { kind: 'secondmate', last: 'remote, not shown' }) as never
  expect(lines(drawn(remote).decks[0])[0]).toContain('remote, not shown')
})

test('every drawn line fits its budget', () => {
  const log = Array.from({ length: 6 }, (_, i) => ({ ...msg(i), text: NASTY.repeat(2) }))
  const { tree, decks } = drawn(crewOf([1, 2, 2, 10]), log)
  for (const d of decks) for (const l of lines(d)) expect(cols(l)).toBeLessThanOrEqual(43)
  const all = lines(tree)
  expect(cols(all[0])).toBeLessThanOrEqual(50) // header
  expect(all.every((l) => cols(l) <= 50)).toBe(true)
  const firstmate = find(tree, (n) => n.type === 'Text' && n.props.key === 'fm')[0]
  expect(cols(text(firstmate))).toBeLessThanOrEqual(47)
})

test('the log shows 5 rows newest first, and a line when it is empty', () => {
  const six = Array.from({ length: 6 }, (_, i) => msg(5 - i)) // newest first
  const rows = find(drawn(crewOf([1]), six).tree, (n) => String(n.props.key).startsWith('log-'))
  expect(rows).toHaveLength(5)
  expect(text(rows[0])).toContain('steer 5')
  expect(text(rows[4])).toContain('steer 1')
  expect(lines(drawn(crewOf([1]), []).tree)).toContain(NO_MESSAGES)
})

test('/quarterdeck and /quarterdeck-demo register as immediate commands', async ($, on) => {
  const { journal } = realWorld(on)
  await $.session.start(START)
  expect(journal.registered).toEqual([{ name: 'quarterdeck', immediate: true }, { name: 'quarterdeck-demo', immediate: true }])
})

test('the pane draws the live crew, the spine, a branch and the message log', async ($, on) => {
  const { clock: c } = realWorld(on)
  await $.session.start(START)
  await $.command.run(COMMAND)
  const before = await $.ui.mount({ ...RENDER, surface: 'terminal' })
  expect(await before.find({ type: 'Text', text: /reading the firstmate records/ })).toBeDefined()
  await before.unmount()
  await c.advance(0)
  const ui = await $.ui.mount({ ...RENDER, surface: 'terminal' })
  for (const name of ['firstmate', 'alpha-mate', 'alpha-sample']) {
    expect(await ui.find({ type: 'Text', text: name })).toBeDefined()
  }
  expect(await ui.find({ type: 'Text', text: 'new steer' })).toBeDefined()
  expect(await ui.find({ type: 'Raster' })).toBeDefined()
  await ui.unmount()
})

test('known wide characters count 2 columns and a base with U+FE0F counts 2', () => {
  for (const ch of KNOWN_WIDE) expect(width(ch)).toBe(2)
  expect(width('a\u0301')).toBe(1)
  expect(width('❤\uFE0F')).toBe(2)
  expect(width('✔\uFE0Fx')).toBe(3)
  expect(width('abc')).toBe(3)
})

test('emoji status text keeps a station within 43 columns', () => {
  for (const last of ['✅'.repeat(20), EMOJI, '❤\uFE0F'.repeat(20), 'ok ✅ done ❌ x']) {
    const line = stationString({ state: 'working', name: 'alpha-mate', age: '1m', last })
    expect(cols(line)).toBeLessThanOrEqual(43)
    expect(width(line)).toBe(cols(line))
  }
  expect(cols(logString({ at: 0, from: 'a', to: 'b', dir: 'up', text: EMOJI.repeat(3) }))).toBeLessThanOrEqual(50)
})

test('bidi, separator, BOM and soft-hyphen characters are replaced', () => {
  const dirty = 'a\u202eb\u2028c\u2029d\ufeffe\u00adf\u2066g\u2069h\u200ei\u061cj'
  const line = stationString({ state: 'idle', name: 'n', age: '', last: dirty })
  expect(line).not.toMatch(/[\u202a-\u202e\u2066-\u2069\u2028\u2029\ufeff\u00ad\u200e\u061c]/)
  expect(line).toContain('a b c d e f g h i j')
})

const outerTexts = (n: any, out: any[] = []): any[] => {
  if (typeof n === 'string') return out
  if (n.type === 'Text') out.push(n)
  else (n.children ?? []).forEach((c: any) => outerTexts(c, out))
  return out
}

test('every line keeps wrap truncate-end as a backstop', () => {
  const log = [msg(1)]
  for (const extra of [{ now: 0 }, { now: 99 * 60000 }, { now: 0, mode: 'cap' }]) {
    const { tree } = drawn(crewOf([1, 5]), log, extra)
    const texts = outerTexts(tree)
    expect(texts.length).toBeGreaterThan(5)
    expect(texts.every((t) => t.props.wrap === 'truncate-end')).toBe(true)
  }
})

test('collapsed lines, +N more lines and long names fit in collapse and cap mode', () => {
  const longMate = { ...crewOf([3]), decks: [{ ...crewOf([3]).decks[0], mate: station('m'.repeat(40) + NASTY, { kind: 'secondmate' }) }] }
  const quiet = drawn(longMate, [], { now: 99 * 60000 }) // lastAt 0 is quiet by then
  const collapsedLine = lines(quiet.tree).find((l) => l.startsWith('mmmm'))!
  expect(collapsedLine.endsWith('…')).toBe(true) // the long name is cut, not wrapped
  expect(cols(collapsedLine)).toBeLessThanOrEqual(47)
  const cap = drawn(crewOf([9]), [], { mode: 'cap' })
  const more = lines(cap.decks[0]).find((l) => l.includes('more'))!
  expect(more).toContain('+7 more')
  for (const l of lines(cap.decks[0])) expect(cols(l)).toBeLessThanOrEqual(43)
})

test('the drawing follows the body width the host gives, down to the minimum', () => {
  for (const c of [50, 45, 40, 30, 24]) {
    const log = Array.from({ length: 5 }, (_, i) => ({ ...msg(i), text: NASTY.repeat(2) }))
    const { tree, decks } = drawn(crewOf([1, 2, 10]), log, { cols: c })
    for (const l of lines(tree)) expect(cols(l)).toBeLessThanOrEqual(c)
    for (const d of decks) for (const l of lines(d)) expect(cols(l)).toBeLessThanOrEqual(c - 7)
    const quiet = drawn(crewOf([1]), [], { cols: c, now: 99 * 60000 })
    for (const l of lines(quiet.tree)) expect(cols(l)).toBeLessThanOrEqual(c)
  }
})

test('the pane draws to the body width its props report', async ($, on) => {
  const { clock } = realWorld(on)
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  for (const bodyColumns of [45, 50, 80]) {
    const tree = await $.ui.render({ ...RENDER, props: { ...RENDER.props, bodyColumns } } as never)
    const rule = lines(tree).find((l) => l.startsWith('── messages'))!
    expect(rule.length).toBe(Math.min(50, bodyColumns)) // never wider than 50, never wider than the body
  }
})
