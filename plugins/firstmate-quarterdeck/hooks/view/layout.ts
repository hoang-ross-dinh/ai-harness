// Temporary shim for the split of layout into width, text, plan and anim; the importers name those files next.
export { LINE_COLOR } from './theme.js'
export { gutterCols } from './lanes.js'
export * from './width.js' // until the importers name width.js, text.js and plan.js themselves
export * from './text.js'
export * from './plan.js'
export { packCells } from './anim.js'
