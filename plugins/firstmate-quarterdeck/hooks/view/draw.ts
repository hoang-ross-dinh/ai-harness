// quarterdeck drawing: classes that each draw themselves into an element tree. They take the element table `ui`
// ({ Box, Text, Raster }) and never `$`, so the tests draw them with a plain table.
// Pane holds the whole view. Deck draws the text lines of one second mate, Station one line, LogRow one message.
// The lanes beside the decks are the LaneGraph of the plan (view/lanes.ts).
import type { LogMessage, Plan, PlanDeck, Reversed, Rgb, Station as StationData, Theme, Ui, View } from '../types.js'
import { DEFAULT_THEME, identityOf } from './theme.js'
import { cardRows, COLUMNS, DIR, hasReport, logParts, MATE_REPORT_INDENT, NO_MESSAGES, REPORT_INDENT, reportLine, stationParts, STATE, WRAP } from './text.js'
import { clean, fit, fitSegments, width } from './width.js'
import { packCells } from './anim.js'
import { blinkProps } from './blink.js'
import { HEAD_ROWS, plan } from './plan.js'
import { BOX_RULE } from './dock.js'
import { timeText } from '../model/time.js'

// A cut line that gets a card: where its line is, which side the card prefers and the column where it starts.
interface Cut { scope: string; key: string; text: string; left: number; line: number; prefer: 'below' | 'above' }
const stKey = (deck: number, line: number) => `st-${deck}-${line}`
// The hover group of a worker whose report the line cuts: its report row and its card are the members.
const tipScope = (key: string) => 'tip-' + key

// Backstop: lines are already cut by display width, and the host cuts any overflow instead of wrapping it.

// One station line: mark, short name, age, start of the last report. `indent` is the blank column in front of a
// worker line; it comes out of the budget.
export class Station {
  a: Pick<StationData, 'name' | 'state' | 'age' | 'last'>
  firstmate: boolean
  theme?: Theme
  identity?: Rgb | null
  reversed: Reversed

  constructor(a: Station['a'], { firstmate = false, theme, identity, reversed = false }: { firstmate?: boolean; theme?: Theme; identity?: Rgb | null; reversed?: Reversed } = {}) {
    this.a = a
    this.firstmate = firstmate
    this.theme = theme
    this.identity = identity // the name colour of a second mate: its identity colour
    this.reversed = reversed // the name blinks: a message has just arrived here (view/blink.ts). false or { style, dir }
  }

  draw(ui: Ui, key: string, cols = COLUMNS, indent = '') {
    const { Text } = ui
    const p = stationParts(this.a, this.firstmate, cols - indent.length, this.theme)
    return Text({
      key,
      wrap: WRAP,
      children: [indent, Text({ color: p.color, children: [p.mark] }), Text({ bold: true, color: this.identity?.text, ...blinkProps(this.reversed, this.theme), children: [p.name] }), Text({ dimColor: true, children: [p.tail] })],
    })
  }
}

// A `+N more` line: dim, one column in like the cap line, and its `◆` in the waiting colour when a hidden agent waits.
export function moreText(ui: Ui, key: string, line: string, waiting: boolean, cols: number, theme: Theme = DEFAULT_THEME) {
  const { Text } = ui
  cols -= 1 // the indent
  // A line too wide for the column loses its count first and its words next, never its `◆`.
  const bare = line.replace(/, \d+ ◆$/, '')
  const text = !waiting || width(line) <= cols ? fit(line, cols) : width(bare + ' ◆') <= cols ? bare + ' ◆' : fit(bare, cols - 2) + ' ◆'
  const at = waiting ? text.lastIndexOf('◆') : -1
  if (at < 0) return Text({ key, wrap: WRAP, dimColor: true, children: [' ' + text] })
  return Text({ key, wrap: WRAP, children: [Text({ dimColor: true, children: [' ' + text.slice(0, at)] }), Text({ color: theme.waiting.text, children: [STATE.waiting.mark] })] })
}

// The text lines of one deck, one per lane row: the mate line, its workers, an optional `+N more`.
export class Deck {
  d: PlanDeck
  i: number
  theme?: Theme
  reversed: (id: string) => Reversed

  constructor(d: PlanDeck, i: number, theme?: Theme, reversed: (id: string) => Reversed = () => false) {
    this.d = d
    this.i = i
    this.theme = theme
    this.reversed = reversed // id -> whether that receiver's name is in reverse video
  }

  // A quiet deck is one dim line. Its name keeps the identity colour, so the name and the junction still agree.
  collapsedLine(ui: Ui, d: PlanDeck, i: number) {
    const { Text } = ui
    const id = identityOf(this.theme ?? DEFAULT_THEME, i)
    const name = clean(d.deck.mate.name)
    const key = 'deck-' + i
    if (!id || !d.text!.startsWith(name)) return Text({ key, wrap: WRAP, dimColor: true, children: [d.text] }) // no colour, or a cut inside the name
    return Text({ key, wrap: WRAP, children: [Text({ bold: true, color: id.text, children: [name] }), Text({ dimColor: true, children: [d.text!.slice(name.length)] })] })
  }

  draw(ui: Ui, cols: number, gutter: number) {
    const { Text } = ui
    const { d, i, theme, reversed } = this
    if (d.collapsed) return [this.collapsedLine(ui, d, i)]
    return d.lines.map((l, j) => {
      const key = stKey(i, j)
      if (l.kind === 'mate') return this.mate(ui, key, l.a, cols - gutter)
      if (l.kind === 'worker') return this.worker(ui, key, l.a, cols - gutter)
      return Text({ key, wrap: WRAP, dimColor: true, children: [' ' + fit(l.text, cols - gutter - 1)] })
    }).flat()
  }

  // A second mate: the line with the mark, the name and the age, and the report under it like a worker, one column further left.
  mate(ui: Ui, key: string, a: StationData, cols: number) {
    const line = new Station({ ...a, last: '' }, { theme: this.theme, identity: identityOf(this.theme ?? DEFAULT_THEME, this.i), reversed: this.reversed(a.id) }).draw(ui, key, cols)
    return this.reported(ui, key, a, cols, line, MATE_REPORT_INDENT)
  }

  // A worker: the line with the mark, the name and the age, and under it, when it has a report, the report indented under the
  // name and cut to the width with an ellipsis.
  worker(ui: Ui, key: string, a: StationData, cols: number) {
    const line = new Station({ ...a, last: '' }, { theme: this.theme, reversed: this.reversed(a.id) }).draw(ui, key, cols, ' ')
    return this.reported(ui, key, a, cols, line, REPORT_INDENT)
  }

  // A station line and, when the agent has a report, the report row under it. A report that the row cuts has its row in the hover
  // group of its card (Pane.cards).
  reported(ui: Ui, key: string, a: StationData, cols: number, line: unknown, indent: string) {
    if (!hasReport(a)) return [line]
    const { Box, Text } = ui
    const { shown, cut } = reportLine(a, cols, indent)
    const row = Text({ key: key + '-report', wrap: WRAP, dimColor: true, children: [indent + shown] })
    return [line, cut ? Box({ hover: { scope: tipScope(key) }, children: [row] }) : row]
  }
}

// One message row of the log. `when` is its time text.
export class LogRow {
  m: LogMessage
  i: number
  theme?: Theme
  when: string

  constructor(m: LogMessage, i: number, theme: Theme | undefined, when: string) {
    this.m = m
    this.i = i
    this.theme = theme
    this.when = when
  }

  draw(ui: Ui, cols: number) {
    const { Text } = ui
    const r = logParts(this.m, this.when, cols, this.theme)
    const row = Text({
      key: 'log-' + this.i,
      wrap: WRAP,
      children: [
        Text({ dimColor: true, children: [r.time] }),
        r.from,
        Text({ color: r.dir.color, bold: true, children: [r.mark] }),
        r.to,
        Text({ dimColor: true, children: [r.text] }),
      ],
    })
    return r.text === clean(this.m.text).trim() ? row : ui.Box({ hover: { scope: tipScope('log-' + this.i) }, children: [row] }) // the card of a cut line shows on hover (Pane.cards)
  }
}

// view: { crew, log, now, mode, theme?, time?, paint?, reversed?, cols? } where cols is the body width, 50 by default, theme a preset
// and time a Time setting name (see model/time.ts).
// view.paint(key, rows) paints a Raster's rows with the flights; plain rows when absent.
// view.reversed(id) says whether the name of that receiver is in reverse video (a blink); never when absent.
export class Pane {
  view: View
  cols: number
  plan: Plan

  constructor(view: View) {
    this.view = view
    this.cols = view.cols ?? COLUMNS
    this.plan = plan(view.crew, { mode: view.mode, now: view.now, cols: this.cols, rows: view.rows, box: view.box })
  }

  lanes(ui: Ui) {
    const { Raster } = ui
    const { gutter, lanes } = this.plan
    const theme = this.view.theme ?? DEFAULT_THEME
    const colours = this.plan.graph!.colours(theme)
    const cells = this.view.paint ? this.view.paint('lanes', lanes, colours) : packCells(lanes, theme.lane.rgb, colours)
    return Raster({ key: 'lanes', columns: gutter, rows: lanes.length, cells })
  }

  // The `+N more` line of the cut map.
  moreLine(ui: Ui, cols: number) {
    const { more } = this.plan
    return more ? [moreText(ui, 'more', more.text, more.waiting, cols, this.view.theme)] : []
  }

  // The cards of the cut lines: a worker report line and a log line whose text the line cuts. A card shows the whole text in a box
  // over the rows next to the line, while the pointer is on the line (a hover group, so no hook runs). The cards are the last
  // children of the pane, which paints them over the rows that come after the line. A report card goes under its line, a log
  // card above its line (the box is at the bottom edge). A card that does not fit on its side goes to the other side, or is
  // cut to the rows that the pane has there: it never leaves the pane and never covers the header or the firstmate line.
  cards(ui: Ui) {
    const { decks, gutter, gap, more, dock } = this.plan
    const cuts: Cut[] = []
    let row = decks.length || more ? HEAD_ROWS + gap : HEAD_ROWS // the rows above the next line: the header, the firstmate line and the fan-out rows
    for (const [i, d] of decks.entries()) {
      if (d.collapsed) row += 1
      else
        for (const [j, l] of d.lines.entries()) {
          row += 1
          if (l.kind === 'more' || !hasReport(l.a)) continue
          row += 1 // the report row
          const indent = l.kind === 'mate' ? MATE_REPORT_INDENT : REPORT_INDENT
          const { text, cut } = reportLine(l.a, this.cols - gutter, indent)
          if (cut) cuts.push({ scope: tipScope(stKey(i, j)), key: `${i}-${j}`, text, left: gutter + indent.length - 1, line: row - 1, prefer: 'below' })
        }
    }
    const rule = row + (more ? 1 : 0) + dock.blanks // the row of the messages rule
    const whens = this.whens()
    for (const [i, m] of this.view.log.slice(0, whens.length).entries()) {
      const text = clean(m.text).trim()
      if (logParts(m, whens[i]!, this.cols, this.view.theme).text !== text) cuts.push({ scope: tipScope('log-' + i), key: 'log-' + i, text, left: 0, line: rule + 1 + i, prefer: 'above' })
    }
    return cuts.map((c) => this.card(ui, c, rule + dock.box))
  }

  card(ui: Ui, c: Cut, total: number) {
    const { Box } = ui
    const width = this.cols - c.left
    const first = c.line + 1
    const room = { below: total - first, above: c.line - HEAD_ROWS }
    const lines = cardRows(c.text, width)
    const other = c.prefer === 'below' ? 'above' : 'below'
    const side = room[c.prefer] >= lines.length || room[other] <= room[c.prefer] ? c.prefer : other // the preferred side, unless it cannot hold the card and the other side has more rows
    const n = Math.max(1, Math.min(lines.length, room[side]))
    const shown = n === lines.length ? lines : cardRows(c.text, width, n)
    return Box({ position: 'absolute', top: side === 'below' ? first : c.line - n, left: c.left, width, display: 'none', hover: { scope: c.scope, display: 'flex' }, flexDirection: 'column', children: shown.map((t, k) => ui.Text({ key: `tip-${c.key}-${k}`, children: [t] })) })
  }

  decks(ui: Ui) {
    const { Box, Text } = ui
    const { decks, gutter, gap } = this.plan
    return Box({
      flexDirection: 'row',
      children: [
        ...(gutter ? [this.lanes(ui)] : []),
        Box({
          flexDirection: 'column',
          flexGrow: 1,
          children: [...Array.from({ length: gap }, (_, k) => Text({ key: 'fan' + k, wrap: WRAP, children: [' '] })), ...decks.flatMap((d, i) => new Deck(d, i, this.view.theme, this.view.reversed).draw(ui, this.cols, gutter)), ...this.moreLine(ui, this.cols - gutter)],
        }),
      ],
    })
  }

  // The time texts of the message rows shown, padded to one width, so the senders line up.
  whens() {
    const { view } = this
    const texts = view.log.slice(0, this.plan.dock.box - BOX_RULE).map((m) => timeText(m.at, view.now, view.time))
    const w = Math.max(...texts.map((s) => s.length))
    return texts.map((s) => s.padEnd(w))
  }

  // The message rows of the box: the newest messages, each with its time text, then blank rows up to the height of the box.
  logRows(ui: Ui) {
    const { view, cols } = this
    const whens = this.whens()
    return [...whens.map((when, i) => new LogRow(view.log[i]!, i, view.theme, when).draw(ui, cols)), ...this.blanks(ui, 'log-blank-', this.plan.dock.box - BOX_RULE - whens.length)]
  }

  blanks(ui: Ui, key: string, n: number) {
    return Array.from({ length: Math.max(0, n) }, (_, i) => ui.Text({ key: key + i, wrap: WRAP, children: [' '] }))
  }

  draw(ui: Ui) {
    const { Box, Text } = ui
    const { view, cols } = this
    const theme = view.theme ?? DEFAULT_THEME
    // The legend is drawn in the colours of the flight dots, so it explains the log arrows and the lane dots.
    const [title, down = '', gap = '', up = ''] = fitSegments(['⎈ QUARTERDECK  ', DIR.down.mark + ' instruction', ' ', DIR.up.mark + ' report'], cols)
    return Box({
      flexDirection: 'column',
      children: [
        Text({ wrap: WRAP, children: [Text({ bold: true, children: [title] }), Text({ color: theme.down.text, children: [down] }), gap, Text({ color: theme.up.text, children: [up] })] }),
        new Station(view.crew.firstmate, { firstmate: true, theme: view.theme, reversed: view.reversed?.(view.crew.firstmate.id) }).draw(ui, 'fm', cols),
        ...(this.plan.decks.length || this.plan.more ? [this.decks(ui)] : []),
        ...this.blanks(ui, 'dock-blank-', this.plan.dock.blanks), // the box stays on the bottom rows of the pane
        Text({ dimColor: true, wrap: WRAP, children: ['── messages ' + '─'.repeat(Math.max(0, cols - 12))] }),
        ...(view.log.length ? this.logRows(ui) : [Text({ dimColor: true, wrap: WRAP, children: [NO_MESSAGES] }), ...this.blanks(ui, 'log-blank-', this.plan.dock.box - BOX_RULE - 1)]),
        ...this.cards(ui),
      ],
    })
  }
}

export const quarterdeck = (ui: Ui, view: View) => new Pane(view).draw(ui)
