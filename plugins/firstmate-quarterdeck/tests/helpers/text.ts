// One-string forms of a station line and a log row, for the tests that check their text and width. The inputs are typed as
// records arrive from the files, not as the model builds them: an unknown state or direction and a missing role are allowed,
// because the tests check that the text copes with them. The one cast to the model type is here.
import type { LogMessage, Station } from '../../hooks/types.js'
import { timeText } from '../../hooks/model/time.js'
import { COLUMNS, logParts, stationParts } from '../../hooks/view/text.js'

type Loose<T, K extends keyof T> = Omit<T, K> & { [P in K]?: string }
type StationInput = Loose<Pick<Station, 'name' | 'state' | 'age' | 'last'>, 'state'> & { state: string }
type LogInput = Loose<LogMessage, 'dir' | 'fromRole' | 'toRole'> & { dir: string }

export const stationString = (a: StationInput, isFirstmate = false, cols = COLUMNS) => {
  const p = stationParts(a as Parameters<typeof stationParts>[0], isFirstmate, cols)
  return p.mark + p.name + p.tail
}
export const logString = (m: LogInput, cols = COLUMNS) => {
  const p = logParts(m as Parameters<typeof logParts>[0], timeText(m.at, m.at, 'clock'), cols)
  return p.time + p.from + p.mark + p.to + p.text
}
