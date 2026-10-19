// quarterdeck drawing: classes that each draw themselves into an element tree. They take the element table `ui`
// ({ Box, Text, Raster }) and never `$`, so the tests draw them with a plain table.
// Pane holds the whole view. Deck draws the text lines of one second mate, Station one line, LogRow one message.
// The lanes beside the decks are the LaneGraph of the plan (view/lanes.ts).
import type { BlinkStyle, Dir, LogMessage, Plan, PlanDeck, Props, Reversed, Rgb, Station as StationData, Theme, Ui, View } from '../types.js'
import { DEFAULT_THEME, identityOf } from './theme.js'
import { COLUMNS, DIR, logParts, NO_MESSAGES, stationParts } from './text.js'
import { clean, fit, fitSegments } from './width.js'
import { packCells } from './anim.js'
import { plan } from './plan.js'

// Backstop: lines are already cut by display width, and the host cuts any overflow instead of wrapping it.
const WRAP = 'truncate-end'

// The props of a name that blinks, over its normal ones: `true` is the reverse style of rounds 1 to 3. A colour pulse takes the
// colour of the arrow that arrived (down is the instruction colour, up the report colour).
export function blinkProps(look: Reversed, theme?: Theme): Props {
  if (!look) return {}
  const { style, dir }: { style: BlinkStyle; dir?: Dir } = look === true ? { style: 'reverse' } : look
  if (style === 'pulse') return { color: (theme ?? DEFAULT_THEME)[dir === 'up' ? 'up' : 'down'].text }
  if (style === 'bold') return { bold: true, underline: true }
  if (style === 'dim') return { dimColor: true }
  return { inverse: true }
}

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
    this.reversed = reversed // the name blinks: a message has just arrived here (view/blink.ts). false, true (reverse) or { style, dir }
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
      const key = `st-${i}-${j}`
      if (l.kind === 'mate') return new Station(l.a, { theme, identity: identityOf(theme ?? DEFAULT_THEME, i), reversed: reversed(l.a.id) }).draw(ui, key, cols - gutter)
      if (l.kind === 'worker') return new Station(l.a, { theme, reversed: reversed(l.a.id) }).draw(ui, key, cols - gutter, ' ')
      return Text({ key, wrap: WRAP, dimColor: true, children: [' ' + fit(l.text, cols - gutter - 1)] })
    })
  }
}

// One message row of the log.
export class LogRow {
  m: LogMessage
  i: number
  theme?: Theme

  constructor(m: LogMessage, i: number, theme?: Theme) {
    this.m = m
    this.i = i
    this.theme = theme
  }

  draw(ui: Ui, cols: number) {
    const { Text } = ui
    const r = logParts(this.m, cols, this.theme)
    return Text({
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
  }
}

// view: { crew, log, now, mode, theme?, paint?, reversed?, cols? } where cols is the body width, 50 by default and theme a preset.
// view.paint(key, rows) paints a Raster's rows with the flights; plain rows when absent.
// view.reversed(id) says whether the name of that receiver is in reverse video (a blink); never when absent.
export class Pane {
  view: View
  cols: number
  plan: Plan

  constructor(view: View) {
    this.view = view
    this.cols = view.cols ?? COLUMNS
    this.plan = plan(view.crew, { mode: view.mode, now: view.now, cols: this.cols })
  }

  lanes(ui: Ui) {
    const { Raster } = ui
    const { gutter, lanes } = this.plan
    const theme = this.view.theme ?? DEFAULT_THEME
    const colours = this.plan.graph!.colours(theme)
    const cells = this.view.paint ? this.view.paint('lanes', lanes, colours) : packCells(lanes, theme.lane.rgb, colours)
    return Raster({ key: 'lanes', columns: gutter, rows: lanes.length, cells })
  }

  decks(ui: Ui) {
    const { Box, Text } = ui
    const { decks, gutter } = this.plan
    return Box({
      flexDirection: 'row',
      children: [
        ...(gutter ? [this.lanes(ui)] : []),
        Box({
          flexDirection: 'column',
          flexGrow: 1,
          children: [...(gutter ? [Text({ key: 'fan', wrap: WRAP, children: [' '] })] : []), ...decks.flatMap((d, i) => new Deck(d, i, this.view.theme, this.view.reversed).draw(ui, this.cols, gutter))],
        }),
      ],
    })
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
        ...(this.plan.decks.length ? [this.decks(ui)] : []),
        Text({ dimColor: true, wrap: WRAP, children: ['── messages ' + '─'.repeat(Math.max(0, cols - 12))] }),
        ...(view.log.length ? view.log.slice(0, 5).map((m, i) => new LogRow(m, i, view.theme).draw(ui, cols)) : [Text({ dimColor: true, wrap: WRAP, children: [NO_MESSAGES] })]),
      ],
    })
  }
}

export const quarterdeck = (ui: Ui, view: View) => new Pane(view).draw(ui)
