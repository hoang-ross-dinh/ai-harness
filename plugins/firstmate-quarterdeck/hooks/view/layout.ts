// quarterdeck layout: pure functions from a crew to a drawing plan. No `$`, no I/O.
import type { Crew, Deck, Dir, Line, Message, Mode, Plan, PlanDeck, Role, State, Station, Theme } from '../types.js'
import { ageText, shortName } from '../model/feed.js'
import { DEFAULT_THEME } from './theme.js'
import { LaneGraph, gutterCols } from './lanes.js'

// Width budget at 50 columns: the lane gutter takes n + 4 columns for n second mates, a mate line gets the rest and a
// worker line one less (its tree branch is one column further in). The firstmate line has the whole width.

export const COLUMNS = 50
// The host decides the pane's width. The mod asks for 50 at open, draws to the body width the host reports
// (`bodyColumns`, never less than MIN_COLS and with no upper limit) and never draws a line wider than that. The extra
// width goes to text only: the last report of a crew line and the text of a log row grow, names stay cut at 16.
export const MIN_COLS = 24
// The one line of a directory that is not a firstmate home: the live pane is off there.
export const noHome = (dir?: string) => `quarterdeck is off: ${dir || 'the working directory'} is not a firstmate home`
export const NO_READ = 'cannot read the firstmate records'
export const READING = 'reading the firstmate records…'
export const NO_MESSAGES = 'no messages yet'

// Every mark is one terminal column wide (checked in the tests). Colours come from the preset (theme.js).
export const STATE: Record<State, { mark: string }> = {
  working: { mark: '●' },
  idle: { mark: '○' },
  waiting: { mark: '◆' },
  stopped: { mark: '✖' },
}
export const FIRSTMATE_MARK = '⎈'
export const DIR: Record<Dir, { mark: string }> = { down: { mark: '▼' }, up: { mark: '▲' } }
export { LINE_COLOR } from './theme.js'

// --- display width: the 50-column guarantee does not depend on the host's truncation ---

type Range = [number, number]

// East Asian Wide and Fullwidth code points (Unicode 16 EastAsianWidth.txt, W and F) draw 2 columns.
const WIDE: Range[] = [
  [0x1100, 0x115f], [0x231a, 0x231b], [0x2329, 0x232a], [0x23e9, 0x23ec], [0x23f0, 0x23f0], [0x23f3, 0x23f3],
  [0x25fd, 0x25fe], [0x2614, 0x2615], [0x2630, 0x2637], [0x2648, 0x2653], [0x267f, 0x267f], [0x268a, 0x268f],
  [0x2693, 0x2693], [0x26a1, 0x26a1], [0x26aa, 0x26ab], [0x26bd, 0x26be], [0x26c4, 0x26c5], [0x26ce, 0x26ce],
  [0x26d4, 0x26d4], [0x26ea, 0x26ea], [0x26f2, 0x26f3], [0x26f5, 0x26f5], [0x26fa, 0x26fa], [0x26fd, 0x26fd],
  [0x2705, 0x2705], [0x270a, 0x270b], [0x2728, 0x2728], [0x274c, 0x274c], [0x274e, 0x274e], [0x2753, 0x2755],
  [0x2757, 0x2757], [0x2795, 0x2797], [0x27b0, 0x27b0], [0x27bf, 0x27bf], [0x2b1b, 0x2b1c], [0x2b50, 0x2b50],
  [0x2b55, 0x2b55], [0x2e80, 0x2e99], [0x2e9b, 0x2ef3], [0x2f00, 0x2fd5], [0x2ff0, 0x303e], [0x3041, 0x3096],
  [0x3099, 0x30ff], [0x3105, 0x312f], [0x3131, 0x318e], [0x3190, 0x31e5], [0x31ef, 0x321e], [0x3220, 0x3247],
  [0x3250, 0xa48c], [0xa490, 0xa4c6], [0xa960, 0xa97c], [0xac00, 0xd7a3], [0xf900, 0xfaff], [0xfe10, 0xfe19],
  [0xfe30, 0xfe52], [0xfe54, 0xfe66], [0xfe68, 0xfe6b], [0xff01, 0xff60], [0xffe0, 0xffe6], [0x16fe0, 0x16fe4],
  [0x16ff0, 0x16ff1], [0x17000, 0x187f7], [0x18800, 0x18cd5], [0x18cff, 0x18d08], [0x1aff0, 0x1aff3],
  [0x1aff5, 0x1affb], [0x1affd, 0x1affe], [0x1b000, 0x1b122], [0x1b132, 0x1b132], [0x1b150, 0x1b152],
  [0x1b155, 0x1b155], [0x1b164, 0x1b167], [0x1b170, 0x1b2fb], [0x1d300, 0x1d356], [0x1d360, 0x1d376],
  [0x1f004, 0x1f004], [0x1f0cf, 0x1f0cf], [0x1f18e, 0x1f18e], [0x1f191, 0x1f19a], [0x1f200, 0x1f202],
  [0x1f210, 0x1f23b], [0x1f240, 0x1f248], [0x1f250, 0x1f251], [0x1f260, 0x1f265], [0x1f300, 0x1f320],
  [0x1f32d, 0x1f335], [0x1f337, 0x1f37c], [0x1f37e, 0x1f393], [0x1f3a0, 0x1f3ca], [0x1f3cf, 0x1f3d3],
  [0x1f3e0, 0x1f3f0], [0x1f3f4, 0x1f3f4], [0x1f3f8, 0x1f43e], [0x1f440, 0x1f440], [0x1f442, 0x1f4fc],
  [0x1f4ff, 0x1f53d], [0x1f54b, 0x1f54e], [0x1f550, 0x1f567], [0x1f57a, 0x1f57a], [0x1f595, 0x1f596],
  [0x1f5a4, 0x1f5a4], [0x1f5fb, 0x1f64f], [0x1f680, 0x1f6c5], [0x1f6cc, 0x1f6cc], [0x1f6d0, 0x1f6d2],
  [0x1f6d5, 0x1f6d7], [0x1f6dc, 0x1f6df], [0x1f6eb, 0x1f6ec], [0x1f6f4, 0x1f6fc], [0x1f7e0, 0x1f7eb],
  [0x1f7f0, 0x1f7f0], [0x1f90c, 0x1f93a], [0x1f93c, 0x1f945], [0x1f947, 0x1f9ff], [0x1fa70, 0x1fa7c],
  [0x1fa80, 0x1fa89], [0x1fa8f, 0x1fac6], [0x1face, 0x1fadc], [0x1fadf, 0x1fae9], [0x1faf0, 0x1faf8],
  [0x20000, 0x2fffd], [0x30000, 0x3fffd],
]
// Combining marks, variation selectors and zero-width characters draw nothing.
const ZERO: Range[] = [[0x0300, 0x036f], [0x1ab0, 0x1aff], [0x1dc0, 0x1dff], [0x200b, 0x200f], [0x20d0, 0x20ff], [0xfe00, 0xfe0f], [0xfe20, 0xfe2f], [0x1f3fb, 0x1f3ff]]
const inRanges = (cp: number, ranges: Range[]) => ranges.some(([a, b]) => cp >= a && cp <= b)

function charWidth(ch: string) {
  const cp = ch.codePointAt(0)!
  if (inRanges(cp, ZERO)) return 0
  return inRanges(cp, WIDE) ? 2 : 1
}

// Display units: a base character with the marks that follow it. A base followed by U+FE0F (emoji
// presentation) counts 2 columns, as a terminal draws it.
function units(str: string) {
  const out: string[] = []
  for (const ch of str) {
    const cp = ch.codePointAt(0)!
    if (out.length && inRanges(cp, ZERO)) out[out.length - 1]! += ch
    else out.push(ch)
  }
  return out
}
const unitWidth = (u: string) => (u.includes('\uFE0F') ? 2 : charWidth(u))
export const width = (str: string) => units(str).reduce((n, u) => n + unitWidth(u), 0)

// Record text: control, format and bidi characters become spaces: C0 and C1, soft hyphen, Arabic letter
// mark, bidi marks and overrides, line and paragraph separators, BOM.
export const clean = (s: unknown) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, ' ')

// Cut a string to at most n columns by display unit; a cut ends with `…`.
export function fit(str: string, n: number) {
  if (n <= 0) return ''
  if (width(str) <= n) return str
  let out = ''
  let w = 0
  for (const u of units(str)) {
    const uw = unitWidth(u)
    if (w + uw > n - 1) break
    out += u
    w += uw
  }
  return out + '…'
}

// Fit consecutive segments into n columns: the first segment that does not fit is cut, the rest are dropped.
export function fitSegments(segments: string[], n: number) {
  const out: string[] = []
  let left = n
  for (const seg of segments) {
    if (left <= 0) break
    const cut = fit(seg, left)
    out.push(cut)
    left -= width(cut)
    if (cut !== seg) break
  }
  return out
}

// One station line: mark, short name, age since the last report, start of the last report (as much as the line holds).
export function stationParts(a: Pick<Station, 'name' | 'state' | 'age' | 'last'>, isFirstmate = false, cols = COLUMNS, theme: Theme = DEFAULT_THEME) {
  const key: State = STATE[a.state] ? a.state : 'idle'
  const s = STATE[key]
  const last = units(clean(a.last)).slice(0, cols).join('') // the cut to the line is fitSegments below
  const tail = [a.age, last].filter(Boolean).join('  ')
  const mark = (isFirstmate ? FIRSTMATE_MARK : s.mark) + ' '
  const [m, name = '', t = ''] = fitSegments([mark, clean(a.name), tail ? '  ' + tail : ''], cols)
  return { mark: m, color: theme[key].text, name, tail: t }
}

const QUIET_MS = 10 * 60 * 1000 // a deck with no message for this long is quiet
const CAP_WORKERS = 2
const URGENCY: Record<string, number> = { waiting: 0, stopped: 1, working: 2, idle: 3 }

// A quiet deck draws as one line: no message in the last 10 minutes and nobody waiting or stopped.
// A remote deck always draws open, because its line is the only place that says it is not shown.
export function isQuiet(deck: Deck, now: number) {
  if (deck.remote) return false
  if ([deck.mate, ...deck.workers].some((a) => a.state === 'waiting' || a.state === 'stopped')) return false
  return deck.lastAt == null || now - deck.lastAt >= QUIET_MS
}

export function collapsedString(deck: Deck, now: number, cols = COLUMNS) {
  const n = deck.workers.length
  const quiet = deck.lastAt == null ? 'quiet' : 'quiet ' + ageText(now - deck.lastAt)
  return fit(`${clean(deck.mate.name)} ▸ ${n} worker${n === 1 ? '' : 's'} · ${quiet}`, cols)
}

// The lane gutter for n second mates is n + 4 columns wide and one Raster row per drawn line (lanes.js draws it). Row 0
// is the fan-out from the firstmate: n lanes side by side. Mate i (top down) owns lane c = n - 1 - i, so the lanes of the
// mates below it keep running on its left. Its mate line turns right at lane c with `╰`, runs `─` to the junction `┬` at
// column n + 1 and goes on with `─` into the station. The junction joins the lane to the workers below it
// (`─` instead when the deck draws no worker line). A worker line is `├─` or `└─` under the `┬`.
//   │││
//   ││╰─┬─ ● alpha-mate
//   ││  ├─  ● alpha-worker-1
//   ││  └─  ○ alpha-worker-2
//   │╰──┬─ ● beta-mate
//   ╰───── ○ gamma-mate
export { gutterCols }
// Each second mate costs one column. The lanes are drawn only while the gutter leaves MIN_TEXT columns for a line
// (34 mates at 50 columns, 8 at 24); a longer crew draws its mate and worker lines with no lanes at all.
export const MIN_TEXT = 12

// The plan: the lane rows and, per deck, its lines.
// mode `collapse` (default) draws quiet decks as one line; mode `cap` draws every deck open with at most
// 2 workers (waiting, stopped and working first) and a `+N more` line. `mateRow` is the lane row of a deck's mate line.
export function plan(crew: Crew, { mode = 'collapse', now = 0, cols = COLUMNS }: { mode?: Mode; now?: number; cols?: number } = {}): Plan {
  const n = crew.decks.length
  const gutter = gutterCols(n) <= cols - MIN_TEXT ? gutterCols(n) : 0
  const decks = crew.decks.map((deck): PlanDeck => {
    if (mode === 'collapse' && isQuiet(deck, now)) return { deck, collapsed: true, lines: [], text: collapsedString(deck, now, cols - gutter) }
    let workers = deck.workers
    let more = 0
    if (mode === 'cap' && workers.length > CAP_WORKERS) {
      // The urgency picks WHICH workers are drawn (waiting, stopped and working first); they are drawn in feed order, so a
      // change of state never moves a worker.
      const keep = new Set([...workers].sort((a, b) => (URGENCY[a.state] ?? 3) - (URGENCY[b.state] ?? 3)).slice(0, CAP_WORKERS))
      workers = workers.filter((w) => keep.has(w))
      more = deck.workers.length - CAP_WORKERS
    }
    const lines: Line[] = [{ kind: 'mate', a: deck.mate }, ...workers.map((a): Line => ({ kind: 'worker', a }))]
    if (more) lines.push({ kind: 'more', text: `+${more} more` })
    return { deck, collapsed: false, lines, workers }
  })
  const graph = gutter ? new LaneGraph(decks) : null
  return { lanes: graph ? graph.rows() : [], gutter, decks, graph }
}

// Row-major cells of a Raster from strings, one colour, default background.
export function packCells(rows: string[], fg = DEFAULT_THEME.lane.rgb, colours?: number[][]) {
  const words: number[] = []
  rows.forEach((row, i) => [...row].forEach((ch, j) => words.push(ch.codePointAt(0)!, colours?.[i]?.[j] ?? fg, 0x01000000)))
  return new Uint8Array(Uint32Array.from(words).buffer).toBase64()
}

const two = (n: number) => String(n).padStart(2, '0')
export const clock = (ms: number) => {
  const d = new Date(ms)
  return two(d.getHours()) + ':' + two(d.getMinutes())
}

// Log row: time, sender, mark, receiver, first line of the text, fitted to the pane width. Each name has its role tag in
// front when the message knows it: `[fm] firstmate ▼ [sm] alpha-mate  text` (`[fm]` firstmate, `[sm]` second mate, `[w]` worker).
const tag = (role?: Role) => (role ? `[${role}] ` : '')
export function logParts(m: Pick<Message, 'at' | 'dir' | 'from' | 'to' | 'fromRole' | 'toRole' | 'text'>, cols = COLUMNS, theme: Theme = DEFAULT_THEME) {
  const dir: Dir = DIR[m.dir] ? m.dir : 'up'
  const d = { mark: DIR[dir].mark, color: theme[dir].text }
  const [time = '', from = '', mark = '', to = '', text = ''] = fitSegments(
    [clock(m.at) + ' ', tag(m.fromRole) + shortName(clean(m.from)) + ' ', d.mark, ' ' + tag(m.toRole) + shortName(clean(m.to)) + '  ', clean(m.text).trim()],
    cols,
  )
  return { time, from, dir: d, mark, to, text }
}
