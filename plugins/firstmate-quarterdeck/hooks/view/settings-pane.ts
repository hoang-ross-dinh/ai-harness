// quarterdeck settings pane: a pure drawing from the saved settings and the highlighted ones to an element tree.
// It takes the element table `ui` and never `$`. The sample is 4 lines of the real quarterdeck drawing of an invented crew
// (the firstmate, one second mate, one worker and one log line), painted in the highlighted preset: the lanes with a flight
// of each colour, and the name of the second mate that blinks.
import type { BlinkStyle, Reversed, SettingsUi, Ui } from '../types.js'
import { COLUMNS, WRAP } from './text.js'
import { fit, fitSegments, width } from './width.js'
import { sampleLines } from './sample.js'
import { BLINK_NAMES, DEFAULT_BLINK, DEFAULT_SPEED, DEFAULT_STYLE, SPEED_NAMES, STYLE_LABELS, STYLE_NAMES } from './blink.js'
import { DEFAULT_REFRESH, REFRESH_NAMES } from '../model/refresh.js'
import { DEFAULT_TIME, TIME_NAMES } from '../model/time.js'
import { BOX_NAMES, DEFAULT_BOX } from '../model/box.js'
import { PRESETS, PRESET_NAMES, themeOf } from './theme.js'

export const SETTINGS_PANE = 'quarterdeck-settings'
export const PRESET_KEY = 'preset:'
export const BLINK_KEY = 'blink:'
export const REFRESH_KEY = 'refresh:'
export const SPEED_KEY = 'speed:'
export const STYLE_KEY = 'style:'
export const TIME_KEY = 'time:'
export const BOX_KEY = 'box:'
export const LEGEND_KEY = 'legend' // the Legend… button
export const LEGEND_PANE = 'quarterdeck-legend' // the pane of its own that the button opens
export const LEGEND_ROWS = 15 // the rows of the legend pane: title and hint (2), the 12 legend rows and the Back button
export const PICKER_ROWS = 16 // the rows the pane draws at 50 columns (and at every wider width): title and hint (2), the Preset, Time and Box rows (3), Motion (header, Blink, Speed, Style and Refresh: 5), the sample (divider and 4 lines: 5), the Legend… button (1). A test counts the drawn rows.

export interface SettingsOpts {
  saved: string
  picked: string
  blink?: string
  pickedBlink?: string
  speed?: string
  pickedSpeed?: string
  style?: string
  pickedStyle?: string
  refresh?: string
  time?: string
  pickedTime?: string
  box?: string
  reversed?: (id: string) => Reversed
  focused?: string
  cols?: number
  bodyRows?: number
  press: (name: string) => void
  pressBlink?: (name: string) => void
  pressSpeed?: (name: string) => void
  pressStyle?: (name: string) => void
  pressRefresh?: (name: string) => void
  pressTime?: (name: string) => void
  pressBox?: (name: string) => void
  pressLegend?: () => void
}

// The short text of a preset in its row of choices (the full label is in the sample title and in the command answer). Every
// row text is also a name or alias that presetName accepts, and a new preset needs an entry here: a test reads this table.
export const PRESET_ROW: Record<string, string> = { default: 'default', 'high-contrast': 'contrast', 'colour-blind': 'colour-blind', monochrome: 'mono' }

// The hint under the title. The ring walks the choices with Up, Down and Tab (Shift+Tab back): the engine gives the mod no key
// name, and in the real pane Right does nothing and Left is the host's own, so the hint names neither. A narrow pane takes two lines.
// Tab always walks the ring. The arrows walk it only while the whole pane is in view: a pane taller than its window scrolls
// with them (checked live), so then the hint says `↑↓ scroll`.
const hintKeys = (scrolls: boolean): [string, string, string] => [scrolls ? 'Tab move · ↑↓ scroll' : '↑↓ Tab move', 'Enter save', 'Esc close']
function hint(ui: Ui, cols: number, scrolls: boolean) {
  const { Text } = ui
  const [keys, ...rest] = hintKeys(scrolls)
  const one = [keys, ...rest].join(' · ')
  const lines = width(one) <= cols ? [one] : [keys, rest.join(' · ')]
  return lines.map((l, i) => Text({ key: 'hint-' + i, dimColor: true, wrap: WRAP, children: [fit(l, cols)] }))
}
// A section header: a dim rule with the title in it, as wide as the pane.
const rule = (title: string, cols: number) => '── ' + title + ' ' + '─'.repeat(Math.max(0, cols - title.length - 4))

// The rows of choices: a label, then one Button per choice, the saved one marked with ✓. Enter on a choice calls `press(name)`.
// A row that is wider than the pane goes on in a second row under the first choice, so no row is wider than `cols`.
// `shown(name)` is the text of a choice when it is not its name. `autoFocus` is the name of the choice that holds the ring at
// the opening. WHERE the pane is narrower than NARROW, the label has a
// line of its own and the choices have the whole width.
const LABEL = 10 // a marker column (`▸ ` or two blanks), the label and a blank
const MARKER = '▸'
const NARROW = 40
interface ChoiceOpts { label: string; prefix: string; names: string[]; saved: string; press: (name: string) => void; cols: number; focused?: string; shown?: (name: string) => string; autoFocus?: string }
function choiceRows(ui: SettingsUi, { label, prefix, names, saved, press, cols, focused = '', shown = (n) => n, autoFocus }: ChoiceOpts) {
  const { Box, Text, Button } = ui
  const text = (name: string) => shown(name) + (name === saved ? ' ✓' : '')
  const gutter = cols >= NARROW ? LABEL : 0
  const tag = (focused.startsWith(prefix) ? MARKER : ' ') + ' ' + label // the row that holds the focus ring is marked
  const lines: string[][] = [[]]
  let used = gutter
  for (const name of names) {
    const w = width(text(name)) + (lines.at(-1)!.length ? 2 : 0)
    if (lines.at(-1)!.length && used + w > cols) {
      lines.push([])
      used = gutter
    }
    used += width(text(name)) + (lines.at(-1)!.length ? 2 : 0)
    lines.at(-1)!.push(name)
  }
  const rows = lines.map((line, n) =>
    Box({
      key: prefix + (n ? 'row-' + n : 'row'),
      flexDirection: 'row',
      children: [
        ...(gutter ? [Text({ dimColor: true, children: [(n ? '' : tag).padEnd(gutter)] })] : []),
        ...line.flatMap((name, i) => [
          ...(i ? [Text({ key: prefix + 'gap-' + name, children: ['  '] })] : []),
          Button({ key: prefix + name, label: text(name), plain: true, ...(name === autoFocus ? { autoFocus: true } : {}), onPress: () => press(name) }),
        ]),
      ],
    }),
  )
  return gutter ? rows : [Text({ key: prefix + 'label', dimColor: true, children: [tag] }), ...rows]
}

// The settings pane: the Preset, Time and Box rows, the Motion section (the blink time, speed and style, and the refresh interval), then the sample and the legend.
// state: { saved, picked } are preset names, { blink, pickedBlink } blink names and { refresh } a refresh name. `press(name)` is what Enter on a
// preset does and `pressBlink(name)` what Enter on a blink time does. `reversed(id)` tells the sample which name is in
// reverse video (the sample blinks its receiver for the highlighted blink time).
// The rows a drawn tree takes: a Text or Button is 1 row, a Raster its `rows`, a row Box its tallest child, a column Box the sum.
export interface Tree { type: string; props: { rows?: number; flexDirection?: string; position?: string }; children?: (Tree | string)[] }
export function treeRows(n: Tree | string): number {
  if (typeof n === 'string') return 0
  if (n.type === 'Raster') return n.props.rows!
  if (n.type === 'Box') {
    if (n.props?.position === 'absolute') return 0 // a card over the rows takes no room of its own
    const hs = (n.children ?? []).map(treeRows)
    return n.props?.flexDirection === 'row' ? Math.max(1, ...hs) : hs.reduce((a, b) => a + b, 0)
  }
  return 1
}

// `bodyRows` is the rows the pane shows (absent: all of them). When the pane is taller, the arrows scroll it and the hint says so.
export function settingsPane(ui: SettingsUi, opts: SettingsOpts) {
  const whole = settingsBody(ui, opts, false)
  return opts.bodyRows !== undefined && treeRows(whole as Tree) > opts.bodyRows ? settingsBody(ui, opts, true) : whole
}

function settingsBody(ui: SettingsUi, { saved, picked, blink = DEFAULT_BLINK, pickedBlink = blink, speed = DEFAULT_SPEED, pickedSpeed = speed, style = DEFAULT_STYLE, pickedStyle = style, refresh = DEFAULT_REFRESH, time = DEFAULT_TIME, pickedTime = time, box = DEFAULT_BOX, reversed, focused = '', cols = COLUMNS, press, pressBlink = () => {}, pressSpeed = () => {}, pressStyle = () => {}, pressRefresh = () => {}, pressTime = () => {}, pressBox = () => {}, pressLegend = () => {} }: SettingsOpts, scrolls: boolean) {
  const { Box, Text, Button } = ui
  const head = (title: string) => Text({ dimColor: true, wrap: WRAP, children: [rule(title, cols)] })
  const sampleTitle = '── sample: ' + PRESETS[picked]!.label + ' · blink ' + pickedBlink + ' ' + pickedSpeed + 'ms ' + pickedStyle + ' '
  return Box({
    flexDirection: 'column',
    children: [
      Text({ bold: true, wrap: WRAP, children: [fit('⎈ QUARTERDECK SETTINGS', cols)] }),
      ...hint(ui, cols, scrolls),
      ...choiceRows(ui, { label: 'Preset', prefix: PRESET_KEY, names: PRESET_NAMES, saved, press, cols, focused, shown: (n) => PRESET_ROW[n]!, autoFocus: focused === LEGEND_KEY ? undefined : saved }), // of several autoFocus elements the first drawn wins, so back from the legend only the Legend… button has it
      ...choiceRows(ui, { label: 'Time', prefix: TIME_KEY, names: TIME_NAMES, saved: time, press: pressTime, cols, focused }),
      ...choiceRows(ui, { label: 'Box', prefix: BOX_KEY, names: BOX_NAMES, saved: box, press: pressBox, cols, focused }),
      head('Motion'),
      ...choiceRows(ui, { label: 'Blink', prefix: BLINK_KEY, names: BLINK_NAMES, saved: blink, press: pressBlink, cols, focused }),
      ...choiceRows(ui, { label: 'Speed', prefix: SPEED_KEY, names: SPEED_NAMES, saved: speed, press: pressSpeed, cols, focused, shown: (n) => n + ' ms' }),
      ...choiceRows(ui, { label: 'Style', prefix: STYLE_KEY, names: STYLE_NAMES, saved: style, press: pressStyle, cols, focused, shown: (n) => STYLE_LABELS[n as BlinkStyle] }),
      ...choiceRows(ui, { label: 'Refresh', prefix: REFRESH_KEY, names: REFRESH_NAMES, saved: refresh, press: pressRefresh, cols, focused }),
      Text({ dimColor: true, wrap: WRAP, children: [fit(sampleTitle.trimEnd() + (sampleTitle.length < cols ? ' ' + '─'.repeat(Math.max(0, cols - sampleTitle.length)) : ''), cols)] }),
      ...sampleLines(ui, themeOf(picked), cols, reversed, pickedTime),
      Button({ key: LEGEND_KEY, label: 'Legend…', plain: true, ...(focused === LEGEND_KEY ? { autoFocus: true } : {}), onPress: pressLegend }),
    ],
  })
}
