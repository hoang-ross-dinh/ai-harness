// What the crew map shows for a station. Pure: the same marks and groups as the Quarterdeck pane.
import type { Station, State } from '../../server/crew/types'
import type { Hue } from './theme'

export interface Mark {
  glyph: string
  label: string
  // The hue of the colour preset that colours the mark. `text` keeps the plain text colour.
  tone: Hue | 'text'
}
export const FIRSTMATE_MARK: Mark = { glyph: '⎈', label: 'firstmate', tone: 'text' }
export const STATE_MARKS: Record<State, Mark> = {
  working: { glyph: '●', label: 'working', tone: 'working' },
  idle: { glyph: '○', label: 'idle', tone: 'idle' },
  waiting: { glyph: '◆', label: 'waiting for your answer', tone: 'waiting' },
  stopped: { glyph: '✖', label: 'stopped', tone: 'stopped' },
  finished: { glyph: '✓', label: 'finished (done, gone)', tone: 'idle' },
}
export const markOf = (s: Pick<Station, 'state'>): Mark => STATE_MARKS[s.state] ?? STATE_MARKS.idle

const QUIET: State[] = ['idle', 'finished']

// Collapse mode: idle and finished workers sit behind one `+N idle/done` line. Working, waiting and stopped workers stay,
// because the captain must see them. Without collapse every worker shows.
export function groupWorkers(workers: Station[], collapse: boolean): { shown: Station[]; hidden: number } {
  if (!collapse) return { shown: workers, hidden: 0 }
  const shown = workers.filter((w) => !QUIET.includes(w.state))
  return { shown, hidden: workers.length - shown.length }
}
