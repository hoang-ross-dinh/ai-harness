// quarterdeck lane graph: one graph for the whole pane. Pure classes, no `$`, no I/O.
// A Lane is a run of cells, a Junction is a cell where lanes meet, and the LaneGraph owns both and draws them as the
// rows of the lanes Raster. A flight walks the cells that LaneGraph.route returns, so a dot crosses every lane and
// junction on the same cell grid, one cell per frame.

import type { Cell, LaneRoutes, Message, PlanDeck, Theme } from '../types.js'
import { identityOf } from './theme.js'
import { hasReport } from './text.js'

type Step = 'u' | 'd' | 'l' | 'r'
const STEP: Record<Step, Cell> = { u: [-1, 0], d: [1, 0], l: [0, -1], r: [0, 1] }
const dirOf = (a: Cell, b: Cell) => (Object.keys(STEP) as Step[]).find((k) => STEP[k][0] === b[0] - a[0] && STEP[k][1] === b[1] - a[1])
const key = (dirs: (string | undefined)[]) => [...dirs].sort().join('')

// Glyph by the directions a cell joins. A lane turns with a rounded corner, a junction is square.
const LANE_GLYPH: Record<string, string> = { du: '│', lr: '─', ru: '╰', dr: '╭', dl: '╮', lu: '╯' }
const JOINT_GLYPH: Record<string, string> = { dlr: '┬', dru: '├', ru: '└', dlu: '┤', lru: '┴', dlru: '┼', lr: '─' }

// Cells in order. `enter` is the direction the lane joins before its first cell, `exit` the cell after its last.
export class Lane {
  cells: Cell[]
  enter: Step
  exit: Cell

  constructor(cells: Cell[], enter: Step, exit: Cell) {
    this.cells = cells
    this.enter = enter
    this.exit = exit
  }

  draw(grid: string[][]) {
    this.cells.forEach(([r, c], i) => {
      const dirs = [i ? dirOf(this.cells[i]!, this.cells[i - 1]!) : this.enter, dirOf(this.cells[i]!, this.cells[i + 1] ?? this.exit)]
      grid[r]![c] = LANE_GLYPH[key(dirs)] ?? '│'
    })
  }
}

// A junction joins the dirs it is given, and always a stub `─` to the station on its right (`stub` is that cell).
export class Junction {
  row: number
  col: number
  joins: string

  constructor(row: number, col: number, joins: string) {
    this.row = row
    this.col = col
    this.joins = joins
  }

  get cell(): Cell {
    return [this.row, this.col]
  }

  get stub(): Cell {
    return [this.row, this.col + 1]
  }

  draw(grid: string[][]) {
    grid[this.row]![this.col] = JOINT_GLYPH[key([...this.joins, 'r'])] ?? '─'
    grid[this.row]![this.col + 1] = '─'
  }
}

// The blank rows between the firstmate line and the first second mate line, where the lanes fan out: the lanes run through them.
export const MATE_GAP = 3

// Width of the lane gutter: n lanes, the corner and run, the junction, its stub and one blank column.
export const gutterCols = (n: number) => (n ? n + 4 : 0)

// A branch is a worker line (or a `+N more` line): its junction, and the cells of the report row under it, where the branch goes on.
interface Branch { id: string | undefined; junction: Junction; under: Cell[] }
// `under` is the cell of the report row under the mate line (empty when the mate has no report): the junction goes on through it.
interface Hop { index: number; top: Lane; joint: Junction; under: Cell[]; branches: Branch[] }

export class LaneGraph implements LaneRoutes {
  width: number
  lanes: Lane[]
  junctions: Junction[]
  hops: Map<string, Hop>
  rowCount: number

  // `decks` come from the plan: { collapsed, lines, workers }. The graph sets each deck's `mateRow`. `total` is the number of second
  // mates, also those below the cut of the map (their lanes keep the width and run down to the `+N more` row, which `more` says is
  // drawn). `gap` is the rows of the fan-out above the first mate line. A worker with a report takes two rows: its branch goes on through the second one.
  constructor(decks: PlanDeck[], total = decks.length, more = false, gap = MATE_GAP) {
    const n = total
    this.width = gutterCols(n)
    this.lanes = []
    this.junctions = []
    this.hops = new Map() // mate id -> { top: Lane, joint: Junction, branches: [{ id, junction }] }
    let row = gap // rows 0 to gap - 1 are the fan-out from the firstmate: the lanes run through them
    decks.forEach((d, i) => {
      const c = n - 1 - i
      const mateRow = (d.mateRow = row++)
      const under: Cell[] = !d.collapsed && hasReport(d.deck.mate) ? [[row++, n + 1]] : [] // a mate with a report takes a second row
      const tail = d.collapsed ? 0 : d.lines.length - 1 // worker lines and the optional `+N more` line
      const cells: Cell[] = []
      for (let r = 0; r <= mateRow; r++) cells.push([r, c])
      for (let col = c + 1; col <= n; col++) cells.push([mateRow, col])
      const joint = new Junction(mateRow, n + 1, 'l' + (tail ? 'd' : ''))
      const branches: Branch[] = []
      for (let k = 0; k < tail; k++) {
        const line = d.lines[k + 1]!
        const junction = new Junction(row++, n + 1, 'u' + (k < tail - 1 ? 'd' : ''))
        const under: Cell[] = line.kind === 'worker' && hasReport(line.a) ? [[row++, n + 1]] : []
        branches.push({ id: d.workers?.[k]?.id, junction, under })
      }
      const top = new Lane(cells, 'u', joint.cell)
      this.lanes.push(top)
      this.junctions.push(joint, ...branches.map((b) => b.junction))
      this.hops.set(d.deck.mate.id, { index: i, top, joint, under, branches })
    })
    for (let i = decks.length; i < n; i++) {
      const c = n - 1 - i
      this.lanes.push(new Lane(Array.from({ length: row + 1 }, (_, r): Cell => [r, c]), 'u', [row + 1, c])) // a hidden second mate: its lane runs down to the `+N more` row
    }
    this.rowCount = more ? row + 1 : row
  }

  // The lane rows as strings: row 0 and then one row per drawn line.
  rows() {
    if (!this.lanes.length) return []
    const grid = Array.from({ length: this.rowCount }, () => Array(this.width).fill(' '))
    for (const l of this.lanes) l.draw(grid)
    for (const j of this.junctions) j.draw(grid)
    for (const hop of this.hops.values()) {
      if (hop.branches.length) hop.under.forEach(([r, c]) => (grid[r]![c] = '│')) // the junction `┬` goes down through the report row of the mate
      hop.branches.slice(0, -1).forEach((b) => b.under.forEach(([r, c]) => (grid[r]![c] = '│')))
    }
    return grid.map((r) => r.join(''))
  }

  // The colour of every cell of the rows, as rgb numbers: the lane colour, and the identity colour of each second mate on
  // its junction and the junctions of its workers (the glyph and its stub). A lane keeps the lane colour.
  colours(theme: Theme): number[][] {
    const grid = Array.from({ length: this.rowCount }, () => Array(this.width).fill(theme.lane.rgb))
    for (const hop of this.hops.values()) {
      const id = identityOf(theme, hop.index)
      if (!id) continue
      for (const j of [hop.joint, ...hop.branches.map((b) => b.junction)]) grid[j.row]![j.col] = grid[j.row]![j.col + 1] = id.rgb
      if (hop.branches.length) for (const [r, c] of hop.under) grid[r]![c] = id.rgb
      for (const b of hop.branches.slice(0, -1)) for (const [r, c] of b.under) grid[r]![c] = id.rgb
    }
    return grid
  }

  // The cells a message walks, in flight order, or null when the hop is not drawn. A hop is one lane run: firstmate and
  // a second mate, or a second mate and a worker. A dot starts on the cell after its sender and ends on the cell of its
  // receiver. A second mate is its stub, the lane cell right of the junction (next to the mate mark), so the dot crosses
  // the junction and stops beside the mate. A worker is its stub, firstmate is the lane's first cell. The junction is on
  // both hops of a relay: the flight in ends on the mate's stub and the flight out starts on the same cell (scheduleRelays).
  // Returns { id, cells } where `id` names the hop whichever way it flies.
  route(msg: Pick<Message, 'dir' | 'from' | 'to'>): { id: string; cells: Cell[] } | null {
    const down = msg.dir === 'down'
    if (msg.from === 'firstmate' || msg.to === 'firstmate') {
      const mate = msg.from === 'firstmate' ? msg.to : msg.from
      const hop = this.hops.get(mate)
      if (!hop) return null
      const cells = down ? [...hop.top.cells, hop.joint.cell, hop.joint.stub] : [hop.joint.stub, hop.joint.cell, ...[...hop.top.cells].reverse()]
      return { id: 'firstmate>' + mate, cells }
    }
    const mate = down ? msg.from : msg.to
    const worker = down ? msg.to : msg.from
    const hop = this.hops.get(mate)
    const k = hop ? hop.branches.findIndex((b) => b.id === worker) : -1
    if (k < 0 || !hop) return null
    const run = [...hop.under, ...hop.branches.slice(0, k + 1).flatMap((b, i) => [...(i ? hop.branches[i - 1]!.under : []), b.junction.cell])] // the report rows (of the mate, and of a worker) are cells of the branch
    const cells = down ? [hop.joint.stub, hop.joint.cell, ...run, hop.branches[k]!.junction.stub] : [hop.branches[k]!.junction.stub, ...run.reverse(), hop.joint.cell, hop.joint.stub]
    return { id: mate + '>' + worker, cells }
  }
}
