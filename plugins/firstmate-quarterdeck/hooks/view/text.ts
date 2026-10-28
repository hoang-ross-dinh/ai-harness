// quarterdeck line texts: the marks and fixed strings, and the text of a station line, a collapsed deck and a log row.
// Pure functions, no `$`, no I/O.
import type { Deck, Dir, LogMessage, Role, State, Station, Theme } from '../types.js'
import { ageText, shortName } from '../model/crew.js'
import { DEFAULT_THEME } from './theme.js'
import { clean, fit, fitSegments, units, width } from './width.js'

// Width budget at 50 columns: the lane gutter takes n + 4 columns for n second mates, a mate line gets the rest and a
// worker line one less (its tree branch is one column further in). The firstmate line has the whole width.

export const COLUMNS = 50
export const WRAP = 'truncate-end' // every drawn line is cut at its end, never wrapped
// The host decides the pane's width. The mod asks for 50 at open, draws to the body width the host reports
// (`bodyColumns`, never less than MIN_COLS and with no upper limit) and never draws a line wider than that. The extra
// width goes to text only: the last report of a crew line and the text of a log row grow, names stay cut at 16.
export const MIN_COLS = 24
// The one line of a directory that is not a firstmate home: the live pane is off there.
export const noHome = (dir?: string) => `quarterdeck is off: ${dir || 'the working directory'} is not a firstmate home`
export const NO_READ = 'cannot read the firstmate records'
export const READING = 'reading the firstmate records…'
export const NO_MESSAGES = 'no messages yet'

// Every mark is one terminal column wide (checked in the tests). Colours come from the preset (view/theme.ts).
export const STATE: Record<State, { mark: string }> = {
  working: { mark: '●' },
  idle: { mark: '○' },
  waiting: { mark: '◆' },
  stopped: { mark: '✖' },
  finished: { mark: '✓' },
}
// The preset has no colour of its own for finished: the mark takes the idle colour, and its shape carries the meaning.
export const stateColour = (theme: Theme, state: State) => theme[state === 'finished' ? 'idle' : state].text
export const FIRSTMATE_MARK = '⎈'
export const DIR: Record<Dir, { mark: string }> = { down: { mark: '▼' }, up: { mark: '▲' } }

// One station line: mark, short name, age since the last report, start of the last report (as much as the line holds).
export function stationParts(a: Pick<Station, 'name' | 'state' | 'age' | 'last'>, isFirstmate = false, cols = COLUMNS, theme: Theme = DEFAULT_THEME) {
  const key: State = STATE[a.state] ? a.state : 'idle'
  const s = STATE[key]
  const last = units(clean(a.last)).slice(0, cols).join('') // the cut to the line is fitSegments below
  const tail = [a.age, last].filter(Boolean).join('  ')
  const mark = (isFirstmate ? FIRSTMATE_MARK : s.mark) + ' '
  const [m, name = '', t = ''] = fitSegments([mark, clean(a.name), tail ? '  ' + tail : ''], cols)
  return { mark: m, color: stateColour(theme, key), name, tail: t }
}

// A worker has a second line when it has a report: the report, indented under the name.
export const REPORT_INDENT = '   ' // the width of ` ` and the mark of the line above
export const MATE_REPORT_INDENT = '  ' // a mate line has no leading blank: its name is one column further left
export const hasReport = (a: Pick<Station, 'last'>) => clean(a.last).trim() !== ''
// The report of a worker, the part the line shows (`cols` is the width of the line) and whether the line cuts it.
export function reportLine(a: Pick<Station, 'last'>, cols: number, indent = REPORT_INDENT) {
  const text = clean(a.last).trim()
  const shown = fit(text, cols - indent.length)
  return { text, shown, cut: shown !== text }
}

// The card of a cut line: the whole text, wrapped to `cols` columns, in at most CARD_ROWS rows (or `limit`, when the place has fewer) (the last one cut with an
// ellipsis). Each row is padded to `cols` and has one blank column at each end, so the card covers the rows under it.
export const CARD_ROWS = 6
export function cardRows(text: string, cols: number, limit = CARD_ROWS) {
  const most = Math.max(1, Math.min(limit, CARD_ROWS))
  const room = Math.max(1, cols - 2)
  const rows = ['']
  let used = 0
  const all = units(text)
  for (const [k, u] of all.entries()) {
    if (used + width(u) > room) {
      if (rows.length === most) {
        rows[rows.length - 1] = fit(rows.at(-1)! + all.slice(k).join(''), room)
        break
      }
      const row = rows.at(-1)!
      const at = u === ' ' ? -1 : row.lastIndexOf(' ') // break at a blank when the row has one: a word is not cut in two
      const carry = at > 0 ? row.slice(at + 1) : ''
      if (at > 0) rows[rows.length - 1] = row.slice(0, at)
      rows.push(carry)
      used = width(carry)
      if (u === ' ') continue // a blank at the break is dropped
    }
    rows[rows.length - 1] += u
    used += width(u)
  }
  return rows.map((r) => fit(r, room)).map((r) => ' ' + r + ' '.repeat(Math.max(0, cols - 1 - width(r)))) // fit: a wide mark at the edge of a row
}

export function collapsedString(deck: Deck, now: number, cols = COLUMNS) {
  const n = deck.workers.length
  const quiet = deck.lastAt == null ? 'quiet' : 'quiet ' + ageText(now - deck.lastAt)
  return fit(`${clean(deck.mate.name)} ▸ ${n} worker${n === 1 ? '' : 's'} · ${quiet}`, cols)
}

// Log row: time, sender, mark, receiver, first line of the text, fitted to the pane width. `when` is the time text (the Time
// setting chooses it: see model/time.ts). Each name has its role tag in
// front when the message knows it: `[fm] firstmate ▼ [sm] alpha-mate  text` (`[fm]` firstmate, `[sm]` second mate, `[w]` worker).
const tag = (role?: Role) => (role ? `[${role}] ` : '')
export function logParts(m: LogMessage, when: string, cols = COLUMNS, theme: Theme = DEFAULT_THEME) {
  const dir: Dir = DIR[m.dir] ? m.dir : 'up'
  const d = { mark: DIR[dir].mark, color: theme[dir].text }
  const [time = '', from = '', mark = '', to = '', text = ''] = fitSegments(
    [when + ' ', tag(m.fromRole) + shortName(clean(m.from)) + ' ', d.mark, ' ' + tag(m.toRole) + shortName(clean(m.to)) + '  ', clean(m.text).trim()],
    cols,
  )
  return { time, from, dir: d, mark, to, text }
}
