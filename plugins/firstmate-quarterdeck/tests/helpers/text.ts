// One-string forms of a station line and a log row, for the tests that check their text and width.
import { COLUMNS, logParts, stationParts } from '../../hooks/view/layout.js'

export const stationString = (a: any, isFirstmate = false, cols = COLUMNS) => {
  const p = stationParts(a, isFirstmate, cols)
  return p.mark + p.name + p.tail
}
export const logString = (m: any, cols = COLUMNS) => {
  const p = logParts(m, cols)
  return p.time + p.from + p.mark + p.to + p.text
}
