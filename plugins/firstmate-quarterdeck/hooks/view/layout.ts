// quarterdeck layout: the Raster packing of the lane rows. No `$`, no I/O.
import { DEFAULT_THEME } from './theme.js'

export { LINE_COLOR } from './theme.js'
export { gutterCols } from './lanes.js'
export * from './width.js' // until the importers name width.js, text.js and plan.js themselves
export * from './text.js'
export * from './plan.js'

// Row-major cells of a Raster from strings, one colour, default background.
export function packCells(rows: string[], fg = DEFAULT_THEME.lane.rgb, colours?: number[][]) {
  const words: number[] = []
  rows.forEach((row, i) => [...row].forEach((ch, j) => words.push(ch.codePointAt(0)!, colours?.[i]?.[j] ?? fg, 0x01000000)))
  return new Uint8Array(Uint32Array.from(words).buffer).toBase64()
}
