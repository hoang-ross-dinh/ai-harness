// quarterdeck legend: the rows that explain every symbol, and the pane of its own that draws them. Pure, takes the element table `ui`.
import type { Dir, SettingsUi, State, Theme, Ui } from '../types.js'
import { DOT_MARKS, trailColours } from './anim.js'
import { COLUMNS, DIR, FIRSTMATE_MARK, STATE, WRAP, stateColour } from './text.js'
import { fit, fitSegments } from './width.js'
import { identityOf } from './theme.js'

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
const BACK_KEY = 'back' // the ← Back button of the legend pane

// The legend of every symbol, in the colours of the saved preset (the pane draws it so): one row per symbol, mark then meaning.
// A row is a list of segments { text, color?, dim? }. It is cut to the pane width like every other line.
// Synthetic text only.
interface Seg { text: string; color?: string; bold?: boolean; dim?: boolean }

export class Legend {
  theme: Theme

  constructor(theme: Theme) {
    this.theme = theme
  }

  rows(): Seg[][] {
    const t = this.theme
    const id = identityOf(t, 0)
    const dots = (dir: Dir) => trailColours(t[dir].rgb, t.lane.rgb).map((rgb, i) => ({ text: DOT_MARKS[i]!, color: hex(rgb) }))
    const row = (marks: Seg[], meaning: string): Seg[] => [...marks, { text: '  ' + meaning, dim: true }]
    return [
      row([{ text: FIRSTMATE_MARK, color: t.working.text }], 'firstmate'),
      ...Object.entries({ working: 'working', idle: 'idle', waiting: 'waiting for your answer', stopped: 'stopped', finished: 'finished (done, window closed)' }).map(([k, m]) => row([{ text: STATE[k as State].mark, color: stateColour(t, k as State) }], m)),
      row([{ text: DIR.down.mark, color: t.down.text }], 'instruction (messages)'),
      row([{ text: DIR.up.mark, color: t.up.text }], 'report (messages)'),
      row(dots('down'), 'instruction, moving down'),
      row(dots('up'), 'report, moving up'),
      row([{ text: '┬─', color: id?.text ?? t.lane.text }], 'second mate junction'),
      row([{ text: '│', color: t.lane.text }], 'lane'),
      [{ text: 'alpha-mate', color: id?.text, bold: true }, { text: id ? '  name colour = its deck' : '  no colour of its own here', dim: true }],
    ]
  }

  draw(ui: Ui, cols: number, { rule = true }: { rule?: boolean } = {}) {
    const { Text } = ui
    return [
      ...(rule ? [Text({ dimColor: true, wrap: WRAP, key: 'legend-rule', children: ['── legend ' + '─'.repeat(Math.max(0, cols - 10))] })] : []),
      ...this.rows().map((segs, i) => {
        const cut = fitSegments(segs.map((s) => s.text), cols)
        return Text({ key: 'legend-' + i, wrap: WRAP, children: cut.map((text, j) => Text({ color: segs[j]!.color, bold: segs[j]!.bold, dimColor: segs[j]!.dim, children: [text] })) })
      }),
    ]
  }
}

// The legend in a pane of its own, in the colours of `theme`: a title, a hint, one row per symbol and a Back button. Esc and
// Enter on Back close it and the settings pane comes back (see the ui.close hook and `backFromLegend` in app/settings.ts). The
// button works at any width: the host places an open that answers a press, but not one that answers Esc below 110 columns.
export function legendPane(ui: SettingsUi, { theme, cols = COLUMNS, pressBack = () => {} }: { theme: Theme; cols?: number; pressBack?: () => void }) {
  const { Box, Text, Button } = ui
  return Box({
    flexDirection: 'column',
    children: [
      Text({ bold: true, wrap: WRAP, children: [fit('⎈ QUARTERDECK LEGEND', cols)] }),
      Text({ dimColor: true, wrap: WRAP, key: 'legend-hint', children: [fit('Enter or Esc: back to the settings', cols)] }),
      ...new Legend(theme).draw(ui, cols, { rule: false }),
      Button({ key: BACK_KEY, label: '← Back', plain: true, autoFocus: true, onPress: pressBack }),
    ],
  })
}
