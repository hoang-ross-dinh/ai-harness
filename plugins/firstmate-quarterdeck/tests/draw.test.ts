// The live quarterdeck drawing: layout plan, marks, station and log rows, and the pane through the mod.
import { expect, test } from 'claude-code/testing'
import { quarterdeck } from '../hooks/view/draw.js'
import { PRESETS } from '../hooks/view/theme.js'
import { DIR, FIRSTMATE_MARK, logParts, NO_MESSAGES, NO_READ, noHome, READING, STATE, stationParts } from '../hooks/view/text.js'
import { gutterCols } from '../hooks/view/lanes.js'
import { timeText } from '../hooks/model/time.js'
import { buildCrew } from '../hooks/model/crew.js'
import { fit, width } from '../hooks/view/width.js'
import { plan } from '../hooks/view/plan.js'
import { logString, stationString } from './helpers/text.ts'
import { COMMAND, NOW, RENDER, START, world as realWorld } from './helpers/host.ts'
import { walk } from './helpers/tree.ts'
import { textOf as text } from './helpers/tree.ts'
import { drawTable as table } from './helpers/ui.ts'

const crew = (workerCounts: number[]) => ({
  firstmate: { id: 'firstmate', name: 'firstmate', state: 'working', age: 'now', last: '' },
  decks: workerCounts.map((n, i) => ({
    lastAt: 0,
    mate: { id: `m${i}`, name: `mate-${i}`, state: 'idle', age: '1m', last: '' }, // no report: one line per mate
    workers: Array.from({ length: n }, (_, j) => ({ id: `w${i}${j}`, name: `w-${i}-${j}`, state: 'working', age: '2m', last: '' })), // no report: one line per worker
  })),
  messages: [],
})

// Known wide characters, written by hand and independent of view/width.ts: a terminal draws each in 2 columns.
const KNOWN_WIDE = new Set(['✅', '❌', '⚡', '⏳', '⭐', '➕', '⌚', '❓', '漢', '字', '日', '한', 'ア', '😀', '👍', '🚀'])
const wide = (cp: number) => KNOWN_WIDE.has(String.fromCodePoint(cp))

test('every mark is one code point and one column wide', () => {
  const marks = [FIRSTMATE_MARK, ...Object.values(STATE).map((s: { mark: string }) => s.mark), DIR.down.mark, DIR.up.mark]
  expect(marks).toEqual(['⎈', '●', '○', '◆', '✖', '✓', '▼', '▲'])
  for (const m of [...marks, ...'│╰─┬├└']) {
    expect([...m]).toHaveLength(1)
    expect(wide(m.codePointAt(0)!)).toBe(false)
  }
})

test('marks and the default colours follow the spec', () => {
  expect(Object.values(STATE).map((s: { mark: string }) => s.mark)).toEqual(['●', '○', '◆', '✖', '✓'])
  const d = PRESETS.default
  expect([d!.working.text, d!.idle.text, d!.waiting.text, d!.stopped.text, d!.down.text, d!.up.text]).toEqual(['green', 'gray', 'yellow', 'red', '#87afff', '#00d75f'])
})

test('a station line has the mark, short name, age and as much of the last report as the line holds', () => {
  const st = stationParts({ state: 'working', name: 'gamma-mate', age: '1m', last: 'draft is up and a very long tail' })
  expect(st).toEqual({ mark: '● ', color: 'green', name: 'gamma-mate', tail: '  1m  draft is up and a very long tail' })
  expect(stationParts({ state: 'working', name: 'gamma-mate', age: '1m', last: 'x'.repeat(80) }).tail).toBe('  1m  ' + 'x'.repeat(31) + '…') // cut at 50
  expect(stationString({ state: 'idle', name: 'x', age: '', last: '' })).toBe('○ x')
  expect(stationParts({ state: 'working', name: 'firstmate', age: '', last: '' }, true).mark).toBe('⎈ ')
  expect(stationString({ state: 'working', name: 'gamma-mate', age: '1m', last: 'draft is up' })).toBe('● gamma-mate  1m  draft is up')
})

// The lane gutter, drawn as the captain's example: one lane per second mate, side by side, each turning right at its mate.
test('each second mate has its own lane: the lanes run side by side and turn right at their mate with a ┬ junction', () => {
  const p = plan(crew([2, 1, 0]) as never, { now: 0 })
  expect(p.lanes).toEqual([
    '│││    ',
    '│││    ',
    '│││    ', // the 3 rows of the fan-out: the lanes run through them
    '││╰─┬─ ',
    '││  ├─ ',
    '││  └─ ',
    '│╰──┬─ ',
    '│   └─ ',
    '╰───── ', // no worker line: no branch, so the junction is a plain ─
  ])
  expect(p.gutter).toBe(7)
  expect(p.decks.map((d) => d.mateRow)).toEqual([3, 6, 8])
  const drawn = p.lanes.map((r: string) => r.replace(/ +$/, '')).join('\n')
  expect(drawn).toContain('││╰─┬─')
  expect(drawn).not.toContain('││││') // the mate's own glyph is ┬ (left, right and down), not │
})

test('the gutter has one row per drawn line and n + 4 columns, and none for an empty crew', () => {
  for (const counts of [[1], [3, 0], [1, 2, 2], [0, 0, 0, 5]]) {
    const p = plan(crew(counts) as never, { now: 0 })
    expect(p.lanes).toHaveLength(3 + counts.reduce((a, w) => a + 1 + w, 0))
    expect(p.lanes.every((r: string) => [...r].length === counts.length + 4)).toBe(true)
    expect(p.gutter).toBe(gutterCols(counts.length))
  }
  expect(plan(crew([]) as never, { now: 0 })).toMatchObject({ lanes: [], gutter: 0 })
})

test('a lane ends at its mate: │ above the corner, ╰ at it, never │ below', () => {
  const p = plan(crew([1, 1, 1]) as never, { now: 0 })
  p.decks.forEach((d, i) => {
    const c = 2 - i
    for (let r = 0; r < p.lanes.length; r++) {
      const ch = [...p.lanes[r]!][c]
      if (r < d.mateRow!) expect(ch).toBe('│')
      else if (r === d.mateRow!) expect(ch).toBe('╰')
      else expect(ch).not.toBe('│')
    }
  })
})

test('a log row reads time, sender, mark, receiver and text', () => {
  const at = new Date(2026, 0, 2, 23, 20).getTime()
  expect(timeText(at, at, 'clock')).toBe('23:20')
  const m = { at, from: 'firstmate', to: 'alpha-sample', dir: 'down', text: 'backoff option A' }
  expect(logParts(m as never, '23:20')).toEqual({ time: '23:20 ', from: 'firstmate ', dir: { mark: '▼', color: '#87afff' }, mark: '▼', to: ' alpha-sample  ', text: 'backoff option A' })
  expect(logString({ ...m, to: 'gamma-mate' })).toBe('23:20 firstmate ▼ gamma-mate  backoff option A')
})

test('a log row tags both names with their role: [fm] firstmate, [sm] second mate, [w] worker', () => {
  const at = new Date(2026, 0, 2, 10, 42).getTime()
  const m = { at, dir: 'down', text: 'fix the lane' }
  expect(logString({ ...m, from: 'firstmate', to: 'alpha-mate', fromRole: 'fm', toRole: 'sm' }, 80)).toBe('10:42 [fm] firstmate ▼ [sm] alpha-mate  fix the lane')
  expect(logString({ ...m, from: 'alpha-mate', to: 'alpha-worker', fromRole: 'sm', toRole: 'w' }, 80)).toBe('10:42 [sm] alpha-mate ▼ [w] alpha-worker  fix the lane')
  expect(logString({ ...m, dir: 'up', from: 'alpha-worker', to: 'alpha-mate', fromRole: 'w', toRole: 'sm' }, 80)).toBe('10:42 [w] alpha-worker ▲ [sm] alpha-mate  fix the lane')
  expect(logString({ ...m, from: 'x', to: 'y' }, 80)).toBe('10:42 x ▼ y  fix the lane') // no role known: no tag
  expect(logParts({ ...m, from: 'firstmate', to: 'alpha-mate', fromRole: 'fm', toRole: 'sm' } as never, '10:42').from).toBe('[fm] firstmate ')
  // a name is still cut at 16 characters, the tag is not part of that cut
  expect(logString({ ...m, from: 'a'.repeat(30), to: 'b', fromRole: 'sm', toRole: 'w' }, 80)).toBe('10:42 [sm] aaaaaaaaaaaaaaa… ▼ [w] b  fix the lane')
  // crew lines get no tag
  expect(stationString({ name: 'alpha-mate', state: 'idle', age: '1m', last: 'ok' })).toBe('○ alpha-mate  1m  ok')
})

// --- widths: every drawn line fits its budget, for hostile input too ---

// An independent width count: known wide characters 2, combining marks 0, a base followed by U+FE0F 2.
const cols = (str: string) => {
  const chars = [...str]
  let n = 0
  for (let i = 0; i < chars.length; i++) {
    const cp = chars[i]!.codePointAt(0)!
    if ((cp >= 0x300 && cp <= 0x36f) || cp === 0x200b || cp === 0xfe0f) continue
    n += wide(cp) || chars[i + 1] === '\uFE0F' ? 2 : 1
  }
  return n
}

type Node = { type: string; props: Record<string, any>; children?: any[] }
// Outermost Text lines, in order.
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
    expect(cols(stationString(a, false, 43))).toBeLessThanOrEqual(43)
    expect(width(stationString(a, false, 43))).toBe(cols(stationString(a, false, 43)))
  }
  expect(stationString(cases[3]!).startsWith('○ ')).toBe(true) // unknown state draws as idle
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
  for (const h of [fit(noHome('/a/firstmate/home'), 50), NO_READ, READING, NO_MESSAGES]) expect(cols(h)).toBeLessThanOrEqual(50)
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

// The text lines of each deck, from the keys `st-<deck>-<line>` and `deck-<deck>` (a collapsed deck), in drawn order.
function drawn(c: any, log: any[] = [], extra: Record<string, unknown> = {}) {
  const tree = quarterdeck(table, view(c, log, extra))
  const lanes = find(tree, (n) => n.type === 'Raster' && n.props.key === 'lanes')[0]
  const keyed = find(tree, (n) => n.type === 'Text' && /^(st|deck)-\d+/.test(String(n.props.key)))
  const decks = c.decks.map((_: unknown, i: number) => keyed.filter((n) => new RegExp(`^(st|deck)-${i}(-|$)`).test(String(n.props.key))))
  return { tree, lanes, decks }
}
const deckLinesOf = (d: Node[]) => d.map(text)

test('3 second mates with 1, 2 and 2 workers draw 3 decks with 4, 6 and 6 lines (a mate and a worker have a report line) on one lane gutter', () => {
  const { lanes, decks, tree } = drawn(crewOf([1, 2, 2]))
  expect(decks.map((d: Node[]) => d.length)).toEqual([4, 6, 6])
  expect(lanes!.props).toMatchObject({ columns: 7, rows: 3 + 4 + 6 + 6 })
  expect(find(tree, (n) => n.type === 'Raster')).toHaveLength(1) // one gutter Raster: no shared spine, no per-deck branch
  expect(find(tree, (n) => n.type === 'Box' && n.props.borderStyle)).toHaveLength(0) // no deck border
  const firstmate = find(tree, (n) => n.type === 'Text' && n.props.key === 'fm')[0]
  expect(text(firstmate)).toMatch(/^⎈ firstmate/) // the firstmate line is above the lanes, full width
})

test('a worker line sits one column right of its mate line', () => {
  const { decks } = drawn(crewOf([2]))
  const [mate, mateReport, worker] = deckLinesOf(decks[0])
  expect(mate!.startsWith('● ')).toBe(true)
  expect(mateReport!.startsWith('  ') && !mateReport!.startsWith('   ')).toBe(true) // the report of a mate is under its name, one column left of a worker report
  expect(worker!.startsWith(' ● ')).toBe(true)
})

test('10 workers in one deck, an empty crew, a deck with no workers and a remote deck all fit', () => {
  const big = drawn(crewOf([10]))
  expect(big.decks[0]).toHaveLength(22) // the mate and 10 workers of 2 lines each
  expect(big.lanes!.props.rows).toBe(3 + 22)
  const empty = drawn(crewOf([]))
  expect(empty.decks).toEqual([])
  expect(empty.lanes).toBeUndefined() // no second mate: no lanes
  const none = drawn(crewOf([0]))
  expect(none.decks[0]).toHaveLength(2) // the mate and its report line
  const remote = crewOf([0])
  remote.decks[0]!.mate = station('far-mate', { kind: 'secondmate', last: 'remote, not shown' }) as never
  expect(deckLinesOf(drawn(remote).decks[0])).toEqual(['● far-mate  1m', '  remote, not shown']) // the text of a remote deck is its report line
})

// The gutter and a text row together never pass the pane width, and each text line has a lane row beside it.
function expectFits(c: any, width: number, log: any[] = [], extra: Record<string, unknown> = {}) {
  const { tree, lanes, decks } = drawn(c, log, { cols: width, ...extra })
  const gutter = lanes ? lanes.props.columns : 0
  const rows = decks.flat()
  for (const l of rows) expect(gutter + cols(text(l))).toBeLessThanOrEqual(width)
  if (lanes) expect(lanes.props.rows).toBe(3 + rows.length) // the 3 fan-out rows, then one lane row per text line
  for (const l of lines(tree)) expect(cols(l)).toBeLessThanOrEqual(width)
  return { gutter, rows }
}

test('every drawn row fits 50 columns for 1, 3, 5 and 12 second mates', () => {
  const log = Array.from({ length: 6 }, (_, i) => ({ ...msg(i), text: NASTY.repeat(2) }))
  for (const counts of [[1], [1, 2, 2], [1, 2, 0, 3, 10], Array.from({ length: 12 }, (_, i) => i % 4)]) {
    const { gutter } = expectFits(crewOf(counts), 50, log)
    expect(gutter).toBeGreaterThan(0) // up to 12 mates the lanes are drawn
  }
  const firstmate = find(drawn(crewOf([1])).tree, (n) => n.type === 'Text' && n.props.key === 'fm')[0]
  expect(cols(text(firstmate))).toBeLessThanOrEqual(50) // the firstmate line has the whole width
})

test('the lanes are dropped past the cap and every row still fits', () => {
  for (const n of [34, 35, 47, 60]) {
    const { gutter } = expectFits(crewOf(Array.from({ length: n }, () => 1)), 50)
    expect(gutter).toBe(n === 34 ? 38 : 0)
  }
  expect(drawn(crewOf(Array(60).fill(1))).lanes).toBeUndefined() // no Raster at all, and no undefined child in a line
  for (const l of lines(drawn(crewOf(Array(60).fill(1))).tree)) expect(l).not.toContain('undefined')
  expectFits(crewOf(Array(9).fill(1)), 24) // past the cap at the narrowest pane
  expectFits(crewOf(Array(8).fill(1)), 24)
})

test('the log shows the 5 message rows of the default box, newest first, and a line when it is empty', () => {
  const six = Array.from({ length: 6 }, (_, i) => msg(5 - i)) // newest first
  const rows = find(drawn(crewOf([1]), six).tree, (n) => String(n.props.key).startsWith('log-'))
  expect(rows).toHaveLength(5)
  expect(text(rows[0])).toContain('steer 5')
  expect(text(rows[4])).toContain('steer 1')
  expect(lines(drawn(crewOf([1]), []).tree)).toContain(NO_MESSAGES)
})

test('/quarterdeck, /quarterdeck-demo and /quarterdeck-settings register as immediate commands', async ($, on) => {
  const { journal } = realWorld(on)
  await $.session.start(START)
  expect(journal.registered).toEqual([{ name: 'quarterdeck', immediate: true }, { name: 'quarterdeck-demo', immediate: true }, { name: 'quarterdeck-settings', immediate: true }])
})

test('the pane draws the live crew, the lanes and the message log', async ($, on) => {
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
    const line = stationString({ state: 'working', name: 'alpha-mate', age: '1m', last }, false, 43)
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
  expect(cols(collapsedLine)).toBeLessThanOrEqual(45) // 50 - the 5 columns of a one-lane gutter
  const cap = drawn(crewOf([9]), [], { mode: 'cap' })
  const more = deckLinesOf(cap.decks[0]).find((l) => l.includes('more'))!
  expect(more).toContain('+7 more')
  for (const l of deckLinesOf(cap.decks[0])) expect(cols(l)).toBeLessThanOrEqual(45)
})

test('the drawing follows the body width the host gives, down to the minimum', () => {
  for (const c of [50, 45, 40, 30, 24]) {
    const log = Array.from({ length: 5 }, (_, i) => ({ ...msg(i), text: NASTY.repeat(2) }))
    expectFits(crewOf([1, 2, 10]), c, log)
    const quiet = drawn(crewOf([1]), [], { cols: c, now: 99 * 60000 })
    for (const l of lines(quiet.tree)) expect(cols(l)).toBeLessThanOrEqual(c)
  }
})

test('the pane draws to the body width its props report', async ($, on) => {
  const { clock } = realWorld(on)
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  for (const bodyColumns of [24, 45, 50, 80, 140]) {
    const tree = await $.ui.render({ ...RENDER, props: { ...RENDER.props, bodyColumns } })
    const rule = lines(tree).find((l) => l.startsWith('── messages'))!
    expect(rule.length).toBe(bodyColumns) // the body width the host reports: no upper limit
  }
})

// A worker whose window is gone: the pane draws ✓ in the idle colour after a last line of done, and still ✖ in the stopped colour after working.
test('a gone worker draws ✓ in the idle colour after done, and ✖ after working', () => {
  const drawn = (status: string) => {
    const c = buildCrew(
      {
        secondmates: '- alpha-mate - Owns alpha. (home: /homes/alpha; scope: alpha; projects: none; added 2026-01-01)\n',
        windows: ['sess:fm-alpha-mate'],
        homes: {
          firstmate: { meta: { 'alpha-mate': 'window=sess:fm-alpha-mate\nkind=secondmate\n' }, status: {}, busy: {}, inbox: {} },
          'alpha-mate': { meta: { 'alpha-sample': 'window=sess:fm-alpha-sample\nkind=ship\n' }, status: { 'alpha-sample': status }, busy: {}, inbox: {} },
        },
      },
      NOW,
    )
    const tree = quarterdeck(table, { crew: c, log: [], now: NOW, mode: 'cap', cols: 50 })
    return walk(tree).filter((n) => n.type === 'Text' && ['✓ ', '✖ '].includes(n.children?.[0])).map((n) => [n.children[0], n.props.color])
  }
  const t = PRESETS.default!
  expect(drawn('done [at=1767344400]: ready in branch x\n')).toEqual([['✓ ', t.idle.text]])
  expect(drawn('working [at=1767344400]: on it\n')).toEqual([['✖ ', t.stopped.text]])
})
