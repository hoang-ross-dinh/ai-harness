// quarterdeck drawing: pure functions from a view to an element tree. They take the element
// table `ui` ({ Box, Text, Raster }) and never `$`, so the tests draw them with a plain table.
import { COLUMNS, DIR, NO_MESSAGES, fit, fitSegments, logParts, packCells, plan, stationParts } from './layout.js'

// Backstop: lines are already cut by display width, and the host cuts any overflow instead of wrapping it.
const WRAP = 'truncate-end'

// `indent` is the blank column in front of a worker line; it comes out of the budget.
function stationText(ui, a, key, isFirstmate, cols = COLUMNS, indent = '', theme) {
  const { Text } = ui
  const p = stationParts(a, isFirstmate, cols - indent.length, theme)
  return Text({
    key,
    wrap: WRAP,
    children: [indent, Text({ color: p.color, children: [p.mark] }), Text({ bold: true, children: [p.name] }), Text({ dimColor: true, children: [p.tail] })],
  })
}

// view.paint(key, rows) paints a Raster's rows with the flights; plain rows when absent.
function cellsOf(view, key, rows) {
  return view.paint ? view.paint(key, rows) : packCells(rows)
}

// The text lines of one deck, one per lane row: the mate line, its workers, an optional `+N more`.
function deckLines(ui, d, i, cols, gutter, theme) {
  const { Text } = ui
  if (d.collapsed) return [Text({ key: 'deck-' + i, wrap: WRAP, dimColor: true, children: [d.text] })]
  return d.lines.map((l, j) => {
    const key = `st-${i}-${j}`
    if (l.kind === 'mate') return stationText(ui, l.a, key, false, cols - gutter, '', theme)
    if (l.kind === 'worker') return stationText(ui, l.a, key, false, cols - gutter, ' ', theme)
    return Text({ key, wrap: WRAP, dimColor: true, children: [' ' + fit(l.text, cols - gutter - 1)] })
  })
}

function logText(ui, m, i, cols, theme) {
  const { Text } = ui
  const r = logParts(m, cols, theme)
  return Text({
    key: 'log-' + i,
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

// view: { crew, log, now, mode, theme?, paint?, cols? } where cols is the body width, 50 by default and theme a preset
export function quarterdeck(ui, view) {
  const { Box, Text, Raster } = ui
  const cols = view.cols ?? COLUMNS
  const p = plan(view.crew, { mode: view.mode, now: view.now, cols })
  const head = fitSegments(['⎈ QUARTERDECK  ', DIR.down.mark + ' instruction ' + DIR.up.mark + ' report'], cols)
  return Box({
    flexDirection: 'column',
    children: [
      Text({ bold: true, wrap: WRAP, children: [head[0], Text({ dimColor: true, children: [head[1] ?? ''] })] }),
      stationText(ui, view.crew.firstmate, 'fm', true, cols, '', view.theme),
      ...(p.decks.length
        ? [
            Box({
              flexDirection: 'row',
              children: [
                ...(p.gutter ? [Raster({ key: 'lanes', columns: p.gutter, rows: p.lanes.length, cells: cellsOf(view, 'lanes', p.lanes) })] : []),
                Box({
                  flexDirection: 'column',
                  flexGrow: 1,
                  children: [...(p.gutter ? [Text({ key: 'fan', wrap: WRAP, children: [' '] })] : []), ...p.decks.flatMap((d, i) => deckLines(ui, d, i, cols, p.gutter, view.theme))],
                }),
              ],
            }),
          ]
        : []),
      Text({ dimColor: true, wrap: WRAP, children: ['── messages ' + '─'.repeat(Math.max(0, cols - 12))] }),
      ...(view.log.length ? view.log.slice(0, 5).map((m, i) => logText(ui, m, i, cols, view.theme)) : [Text({ dimColor: true, wrap: WRAP, children: [NO_MESSAGES] })]),
    ],
  })
}
