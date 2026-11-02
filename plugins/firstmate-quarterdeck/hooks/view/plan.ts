// quarterdeck plan: pure function from a crew to a drawing plan (the lane rows and the lines of each deck). No `$`, no I/O.
import type { Crew, Deck, Line, Mode, Plan, PlanDeck, Station } from '../types.js'
import { DEFAULT_BOX, boxRows } from '../model/box.js'
import { dockLayout } from './dock.js'
import { LaneGraph, MATE_GAP, gutterCols } from './lanes.js'
import { COLUMNS, collapsedString, hasReport } from './text.js'

const QUIET_MS = 10 * 60 * 1000 // a deck with no message for this long is quiet
const CAP_WORKERS = 2
const MAX_ACTIVE = 3 // the active workers an open deck keeps while the pane is too short for the map
export const HEAD_ROWS = 2 // the header and the firstmate line, above the decks
const URGENCY: Record<string, number> = { waiting: 0, stopped: 1, working: 2, idle: 3, finished: 4 }

// The `n` most urgent workers, in feed order.
function pickByUrgency(workers: Station[], n: number) {
  const keep = new Set([...workers].sort((a, b) => (URGENCY[a.state] ?? 3) - (URGENCY[b.state] ?? 3)).slice(0, n))
  return workers.filter((w) => keep.has(w))
}

// A quiet deck draws as one line: no message in the last 10 minutes and nobody waiting or stopped.
// A remote deck always draws open, because its line is the only place that says it is not shown.
export function isQuiet(deck: Deck, now: number) {
  if (deck.remote) return false
  if ([deck.mate, ...deck.workers].some((a) => a.state === 'waiting' || a.state === 'stopped')) return false
  return deck.lastAt == null || now - deck.lastAt >= QUIET_MS
}


// The lane gutter for n second mates is n + 4 columns wide and one Raster row per drawn line (view/lanes.ts draws it). Row 0
// is the fan-out from the firstmate: n lanes side by side, MATE_GAP rows of them (rows 0 to MATE_GAP - 1, drawn as `│` in a
// line). Mate i (top down) owns lane c = n - 1 - i, so the lanes of the
// mates below it keep running on its left. Its mate line turns right at lane c with `╰`, runs `─` to the junction `┬` at
// column n + 1 and goes on with `─` into the station. The junction joins the lane to the workers below it
// (`─` instead when the deck draws no worker line). A worker line is `├─` or `└─` under the `┬`.
//   │││
//   ││╰─┬─ ● alpha-mate
//   ││  ├─  ● alpha-worker-1
//   ││  └─  ○ alpha-worker-2
//   │╰──┬─ ● beta-mate
//   ╰───── ○ gamma-mate
// Each second mate costs one column. The lanes are drawn only while the gutter leaves MIN_TEXT columns for a line
// (34 mates at 50 columns, 8 at 24); a longer crew draws its mate and worker lines with no lanes at all.
export const MIN_TEXT = 12

// The plan: the lane rows and, per deck, its lines.
// mode `collapse` (default) draws quiet decks as one line; mode `cap` draws every deck open with at most
// 2 workers (waiting, stopped and working first) and a `+N more` line. In mode `collapse`, when the map does not fit `rows`, an
// open deck keeps at most 3 active workers (waiting, stopped or working) and draws the idle and finished ones behind one `+N idle/done` line. `mateRow` is the lane row of a deck's mate line.
// `gap` is the blank rows of the fan-out (the sample of the settings pane draws 1). `rows` is the rows the host gives the pane and `box` the message rows of the messages box (the rule is on top of them): the box is docked to the bottom edge,
// and when the map does not fit above it the plan cuts the map (see cut below). Without `rows` nothing is cut.
export function plan(crew: Crew, { mode = 'collapse', now = 0, cols = COLUMNS, rows, box = boxRows(DEFAULT_BOX), gap = MATE_GAP }: { mode?: Mode; now?: number; cols?: number; rows?: number; box?: number; gap?: number } = {}): Plan {
  const n = crew.decks.length
  const gutter = gutterCols(n) <= cols - MIN_TEXT ? gutterCols(n) : 0
  const build = (trim: boolean) => crew.decks.map((deck): PlanDeck => {
    if (mode === 'collapse' && isQuiet(deck, now)) return { deck, collapsed: true, lines: [], text: collapsedString(deck, now, cols - gutter) }
    let workers = deck.workers
    let more = ''
    let waiting = 0
    if (mode === 'cap' && workers.length > CAP_WORKERS) {
      // The urgency picks WHICH workers are drawn (waiting, stopped and working first); they are drawn in feed order, so a
      // change of state never moves a worker.
      workers = pickByUrgency(workers, CAP_WORKERS)
      more = `+${deck.workers.length - CAP_WORKERS} more`
    } else if (mode === 'collapse' && trim) {
      // The collapse rule of a pane that is too short: the idle and finished workers go behind one line and at most MAX_ACTIVE active ones stay.
      const active = deck.workers.filter((w) => w.state !== 'idle' && w.state !== 'finished')
      workers = pickByUrgency(active, MAX_ACTIVE)
      const hidden = deck.workers.length - workers.length
      if (hidden) {
        waiting = waits(...deck.workers.filter((w) => !workers.includes(w)))
        more = active.length > MAX_ACTIVE ? `+${hidden} more` : `+${hidden} idle/done`
        if (waiting) more += `, ${waiting} ◆`
      }
    }
    const lines: Line[] = [{ kind: 'mate', a: deck.mate }, ...workers.map((a): Line => ({ kind: 'worker', a }))]
    if (more) lines.push({ kind: 'more', text: more, ...(waiting && { waiting: true }) })
    return { deck, collapsed: false, lines, workers }
  })
  const fit = gutter ? gap : 0
  let decks = build(false)
  // The rule starts when the map does not fit with no gap: the gap has given way first, and the cut is the last step.
  if (rows !== undefined && mode === 'collapse' && cutMap(decks, fit, rows, box).more) decks = build(true)
  const cut = cutMap(decks, fit, rows, box)
  const drawn = cut.bare ? 0 : gutter // a map of the header, the firstmate line and the `+N more` line has no lanes
  const fan = drawn ? cut.gap : 0
  const graph = drawn ? new LaneGraph(cut.decks, n, cut.more !== null, fan) : null
  return { lanes: graph ? graph.rows() : [], gutter: drawn, gap: fan, decks: cut.decks, graph, more: cut.more, dock: cut.dock }
}

// One unit of the map: what the cut drops or keeps whole. A mate line, a worker with its report line, a collapsed deck and
// the cap-mode `+k more` line are one unit each. `count` is the agents it holds and `waiting` how many of them wait.
interface Unit { deck: number; line: number; rows: number; count: number; waiting: number }
const waits = (...a: Station[]) => a.filter((s) => s.state === 'waiting').length

function unitsOf(decks: PlanDeck[]): Unit[] {
  return decks.flatMap((d, deck): Unit[] => {
    if (d.collapsed) return [{ deck, line: 0, rows: 1, count: 1 + d.deck.workers.length, waiting: waits(d.deck.mate, ...d.deck.workers) }]
    return d.lines.map((l, line): Unit => {
      if (l.kind === 'more') {
        const hidden = d.deck.workers.filter((w) => !d.workers!.includes(w)) // the workers that the cap leaves out
        return { deck, line, rows: 1, count: hidden.length, waiting: waits(...hidden) }
      }
      return { deck, line, rows: hasReport(l.a) ? 2 : 1, count: 1, waiting: waits(l.a) }
    })
  })
}

// The dock: the box takes its rows at the bottom edge and the map keeps the rest. When the map is too tall, it keeps the units
// that fit above a `+N more` line, in order, and drops the rest whole. N counts the agents of the dropped units, and the line
// ends in `, W ◆` when W of them wait for the captain, so a waiting agent is never out of sight. The lanes of a second mate below
// the cut run down to that line (LaneGraph).
// The gap of the fan-out gives way first: it shrinks (3, 2, 1, 0) by the rows that the map is too tall, and the cut drops a unit
// only when the map is too tall with no gap at all.
function cutMap(decks: PlanDeck[], gap: number, rows: number | undefined, want: number) {
  const units = unitsOf(decks)
  const body = units.reduce((sum, u) => sum + u.rows, 0)
  const dock0 = dockLayout(rows, want, HEAD_ROWS + (decks.length ? gap + body : 0))
  const fan = decks.length ? Math.max(0, gap - Math.max(0, HEAD_ROWS + gap + body - dock0.budget)) : 0 // the rows that the budget leaves over the units, up to the gap
  const dock = dockLayout(rows, want, HEAD_ROWS + (decks.length ? fan + body : 0))
  if (!dock.cut || !units.length) return { decks, more: null, hidden: 0, bare: false, gap: fan, dock: { box: dock.box, blanks: dock.blanks } }
  const bare = dock.budget < HEAD_ROWS + (gap ? 1 : 0) + 1 // no room for a row of the fan-out and the `+N more` line: draw the line alone
  const room = Math.max(0, dock.budget - HEAD_ROWS - 1) // the rows for units: a cut map has no gap, and the `+N more` line takes one
  let used = 0
  let kept = 0
  while (kept < units.length && used + units[kept]!.rows <= room) used += units[kept++]!.rows
  const dropped = units.slice(kept)
  const [count, waiting] = [dropped.reduce((s, u) => s + u.count, 0), dropped.reduce((s, u) => s + u.waiting, 0)]
  const keptDecks = decks.flatMap((d, i): PlanDeck[] => {
    const mine = units.filter((u, k) => k < kept && u.deck === i).length
    if (!mine) return []
    if (d.collapsed || mine === d.lines.length) return [d]
    const lines = d.lines.slice(0, mine)
    return [{ ...d, lines, workers: d.workers!.slice(0, lines.filter((l) => l.kind === 'worker').length) }]
  })
  const more = { text: `+${count} more` + (waiting ? `, ${waiting} ◆` : ''), waiting: waiting > 0 }
  return { decks: keptDecks, more, hidden: decks.length - keptDecks.length, bare, gap: 0, dock: { box: dock.box, blanks: Math.max(0, dock.budget - HEAD_ROWS - used - 1) } }
}
