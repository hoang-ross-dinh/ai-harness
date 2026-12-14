// What the crew map shows for a station. Pure: the same marks and groups as the Quarterdeck pane.
import type { Station, State } from '../../server/crew/types'

export interface Mark {
  glyph: string
  label: string
  // A name from Ant Design's colour tokens, so the page follows the theme.
  tone: 'success' | 'warning' | 'error' | 'muted' | 'text'
}
export const FIRSTMATE_MARK: Mark = { glyph: '⎈', label: 'firstmate', tone: 'text' }
export const STATE_MARKS: Record<State, Mark> = {
  working: { glyph: '●', label: 'working', tone: 'success' },
  idle: { glyph: '○', label: 'idle', tone: 'muted' },
  waiting: { glyph: '◆', label: 'waiting for your answer', tone: 'warning' },
  stopped: { glyph: '✖', label: 'stopped', tone: 'error' },
  finished: { glyph: '✓', label: 'finished (done, gone)', tone: 'muted' },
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
