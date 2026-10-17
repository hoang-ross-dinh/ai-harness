// quarterdeck blink: pure, the state of the receiver blinks. No `$`, no timers, no I/O.
// When a message arrives, the NAME of its receiver switches between reverse video and normal every 250 ms for the blink
// time, then stays normal. The mod draws the blink itself (the `inverse` Text prop): no terminal blink attribute.
export const BLINK_STEP_MS = 250
export const BLINK_CHOICES = { off: 0, '1s': 1000, '2s': 2000, '3s': 3000, '5s': 5000 } // name -> blink time in ms
export const BLINK_NAMES = Object.keys(BLINK_CHOICES)
export const DEFAULT_BLINK = '2s'

// A blink name from user text or the store, or null when it names none.
export function blinkName(text) {
  const t = String(text ?? '').trim().toLowerCase()
  return Object.hasOwn(BLINK_CHOICES, t) ? t : null
}
export const blinkMs = (text) => BLINK_CHOICES[blinkName(text) ?? DEFAULT_BLINK]

// The blinking receivers by id. A receiver at tick n has been blinking for n steps: it is in reverse video on an even
// tick below the blink time, and normal on an odd tick. The tick that reaches the blink time ends the blink, so every
// blink time (a multiple of 250 ms) ends on normal. A new arrival at the same receiver starts the count again.
export class Blinks {
  constructor(ms) {
    this.ms = ms
    this.ticks = new Map()
  }

  start(id) {
    if (this.ms > 0) this.ticks.set(id, 0)
  }

  reversed(id) {
    const n = this.ticks.get(id)
    return n !== undefined && n % 2 === 0
  }

  // One step of 250 ms for `id`. Returns true while the blink goes on.
  step(id) {
    if (!this.ticks.has(id)) return false
    const n = this.ticks.get(id) + 1
    if (n * BLINK_STEP_MS >= this.ms) {
      this.ticks.delete(id)
      return false
    }
    this.ticks.set(id, n)
    return true
  }

  clear() {
    this.ticks.clear()
  }
}
