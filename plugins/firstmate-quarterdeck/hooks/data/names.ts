// quarterdeck names: the file suffixes of firstmate's `state/` directory and the timeout of the window list. The reader reads
// by them and the mock writes the records they name.
export const META = '.meta' // the files of `state/`, one per agent id
export const STATUS = '.status'
export const BUSY = '.busy-state'
export const ATTENTION = '.inbox.attention'
export const MSG = '.msg' // an inbox message
export const TMUX_TIMEOUT_MS = 1500
