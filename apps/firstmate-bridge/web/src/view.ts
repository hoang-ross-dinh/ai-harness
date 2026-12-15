// What the crew map shows for a station. Pure: the same marks and groups as the Quarterdeck pane.
import type { Crew, Station, State } from '../../server/crew/types'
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

// The words and the order of the state counters above the crew map. `finished` reads `done`, as the legend of a mate's log does.
export const COUNTER_STATES: State[] = ['working', 'waiting', 'stopped', 'finished', 'idle']
export const STATE_WORDS: Record<State, string> = { working: 'working', waiting: 'waiting', stopped: 'stopped', finished: 'done', idle: 'idle' }

// Every agent on the map counts once, whatever the collapse setting hides.
export function countByState(crew: Crew): Record<State, number> {
  const n: Record<State, number> = { working: 0, waiting: 0, stopped: 0, finished: 0, idle: 0 }
  for (const s of [crew.firstmate, ...crew.decks.flatMap((d) => [d.mate, ...d.workers])]) n[s.state] += 1
  return n
}
