// quarterdeck drawing: pure functions from a view to an element tree. They take the element
// table `ui` ({ Box, Text, Raster }) and never `$`, so the tests draw them with a plain table.
import { BRANCH_COLS, COLUMNS, DIR, NO_MESSAGES, SPINE_COLS, STATION_COLS, fit, fitSegments, logParts, packCells, plan, stationParts } from './layout.js'

// Backstop: lines are already cut by display width, and the host cuts any overflow instead of wrapping it.
const WRAP = 'truncate-end'

function stationText(ui, a, key, isFirstmate, cols = STATION_COLS) {
  const { Text } = ui
  const p = stationParts(a, isFirstmate, cols)
  return Text({
    key,
    wrap: WRAP,
    children: [Text({ color: p.color, children: [p.mark] }), Text({ bold: true, children: [p.name] }), Text({ dimColor: true, children: [p.tail] })],
  })
}

// view.paint(key, rows) paints a Raster's rows with the flights and bold paths; plain rows when absent.
function cellsOf(view, key, rows) {
  return view.paint ? view.paint(key, rows) : packCells(rows)
}

function deckBox(ui, view, d, i, cols) {
  const { Box, Raster, Text } = ui
  if (d.collapsed) return Text({ key: 'deck-' + i, wrap: WRAP, dimColor: true, children: [d.text] })
  return Box({
    key: 'deck-' + i,
    flexDirection: 'row',
    borderStyle: 'round',
    borderColor: 'gray',
    children: [
      Raster({ key: 'branch-' + i, columns: BRANCH_COLS, rows: d.branch.length, cells: cellsOf(view, 'branch-' + i, d.branch) }),
      Box({
        flexDirection: 'column',
        flexGrow: 1,
        children: d.lines.map((l, j) =>
          l.kind === 'more' ? ui.Text({ key: `st-${i}-${j}`, wrap: WRAP, dimColor: true, children: [fit(l.text, cols - 7)] }) : stationText(ui, l.a, `st-${i}-${j}`, false, cols - 7),
        ),
      }),
    ],
  })
}

function logText(ui, m, i, cols) {
  const { Text } = ui
  const r = logParts(m, cols)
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

// view: { crew, log, now, mode, paint?, cols? } where cols is the body width, 50 by default
export function quarterdeck(ui, view) {
  const { Box, Text, Raster } = ui
  const cols = view.cols ?? COLUMNS
  const p = plan(view.crew, { mode: view.mode, now: view.now, cols })
  const head = fitSegments(['⎈ QUARTERDECK  ', DIR.down.mark + ' instruction ' + DIR.up.mark + ' report'], cols)
  return Box({
    flexDirection: 'column',
    children: [
      Text({ bold: true, wrap: WRAP, children: [head[0], Text({ dimColor: true, children: [head[1] ?? ''] })] }),
      Box({
        flexDirection: 'row',
        children: [
          Raster({ key: 'spine', columns: SPINE_COLS, rows: p.spine.length, cells: cellsOf(view, 'spine', p.spine) }),
          Box({
            flexDirection: 'column',
            flexGrow: 1,
            children: [stationText(ui, view.crew.firstmate, 'fm', true, cols - SPINE_COLS), ...p.decks.map((d, i) => deckBox(ui, view, d, i, cols))],
          }),
        ],
      }),
      Text({ dimColor: true, wrap: WRAP, children: ['── messages ' + '─'.repeat(Math.max(0, cols - 12))] }),
      ...(view.log.length ? view.log.slice(0, 5).map((m, i) => logText(ui, m, i, cols)) : [Text({ dimColor: true, wrap: WRAP, children: [NO_MESSAGES] })]),
    ],
  })
}
