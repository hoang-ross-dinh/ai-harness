// quarterdeck refresh: pure, the choices of the record read interval. No `$`, no timers, no I/O.
// The live pane reads the firstmate records on this interval. The 83 ms flight frames and the blink steps do not use it.
export const REFRESH_CHOICES = { '1s': 1000, '2s': 2000, '5s': 5000, '10s': 10000 } // name -> interval in ms
export const REFRESH_NAMES = Object.keys(REFRESH_CHOICES)
export const DEFAULT_REFRESH = '2s'

// A refresh name from user text or the store, or null when it names none.
export function refreshName(text) {
  const t = String(text ?? '').trim().toLowerCase()
  return Object.hasOwn(REFRESH_CHOICES, t) ? t : null
}
export const refreshMs = (text) => REFRESH_CHOICES[refreshName(text) ?? DEFAULT_REFRESH]
// The longest a change in the records waits before the pane shows it, in whole seconds.
export const longestWait = (text) => refreshMs(text) / 1000
