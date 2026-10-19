// quarterdeck box: pure, the height of the messages box, the Box setting. No `$`, no timers, no I/O.
// N is the number of message rows of the box, and the rule over them is extra: 5 is five message rows and the rule. The pane offers a few values (all 13 do
// not fit one row of 49 columns), and a whole number from 3 to 15 in the store is used even when the pane does not offer it.
export const BOX_MIN = 3
export const BOX_MAX = 15
export const BOX_NAMES = ['3', '4', '5', '6', '8', '10', '12', '15']
export const DEFAULT_BOX = '5'

// A box name from user text or the store, or null when it is no whole number from 3 to 15.
export function boxName(text: unknown): string | null {
  const t = String(text ?? '').trim()
  if (!/^\d{1,2}$/.test(t)) return null
  const n = Number(t)
  return n >= BOX_MIN && n <= BOX_MAX ? String(n) : null
}
export const boxRows = (text: unknown): number => Number(boxName(text) ?? DEFAULT_BOX)
