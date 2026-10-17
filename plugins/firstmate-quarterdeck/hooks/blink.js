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

// The blinking receivers by id, each with the time of its last arrival. The phase follows the elapsed time, so a late or
// skipped timer call cannot shift it: a receiver is in reverse video while the elapsed time is below the blink time and
// its 250 ms step is even, and normal otherwise. The blink time is a multiple of 250 ms, so every blink ends on normal.
// A new arrival at the same receiver sets its start time again.
export class Blinks {
  constructor(ms) {
    this.ms = ms
    this.starts = new Map()
  }

  start(id, now) {
    if (this.ms > 0) this.starts.set(id, now)
  }

  reversed(id, now) {
    const t = this.starts.get(id)
    if (t === undefined) return false
    const elapsed = now - t
    return elapsed >= 0 && elapsed < this.ms && Math.floor(elapsed / BLINK_STEP_MS) % 2 === 0
  }

  // Forgets the blinks that have run their time. Returns true while one is left.
  prune(now) {
    for (const [id, t] of this.starts) if (now - t >= this.ms) this.starts.delete(id)
    return this.starts.size > 0
  }

  // Milliseconds from `now` to the next change of any receiver (its next step or its end), or null when none blinks.
  untilNext(now) {
    let next = null
    for (const t of this.starts.values()) {
      const e = Math.max(0, now - t)
      const d = BLINK_STEP_MS - (e % BLINK_STEP_MS)
      next = next === null ? d : Math.min(next, d)
    }
    return next
  }

  clear() {
    this.starts.clear()
  }
}
