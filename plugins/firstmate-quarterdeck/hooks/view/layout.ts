// quarterdeck layout: pure functions from a crew to a drawing plan. No `$`, no I/O.
import type { Crew, Deck, Dir, Line, LogMessage, Mode, Plan, PlanDeck, Role, State, Station, Theme } from '../types.js'
import { ageText, shortName } from '../model/crew.js'
import { DEFAULT_THEME } from './theme.js'
import { LaneGraph, gutterCols } from './lanes.js'
import { clean, fit, fitSegments, units, width } from './width.js'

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
export * from './width.js' // until the importers name width.js themselves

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
export function logParts(m: LogMessage, cols = COLUMNS, theme: Theme = DEFAULT_THEME) {
  const dir: Dir = DIR[m.dir] ? m.dir : 'up'
  const d = { mark: DIR[dir].mark, color: theme[dir].text }
  const [time = '', from = '', mark = '', to = '', text = ''] = fitSegments(
    [clock(m.at) + ' ', tag(m.fromRole) + shortName(clean(m.from)) + ' ', d.mark, ' ' + tag(m.toRole) + shortName(clean(m.to)) + '  ', clean(m.text).trim()],
    cols,
  )
  return { time, from, dir: d, mark, to, text }
}
