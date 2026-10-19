// quarterdeck blink: pure, the state of the receiver blinks. No `$`, no timers, no I/O.
// When a message arrives, the NAME of its receiver switches between its look on and its normal look every step for the blink
// time, then stays normal. The step is the blink speed (250, 500 or 1000 ms) and the look is the blink style: reverse video,
// a colour pulse (the name takes the colour of the arriving arrow), bold and underline, or dim. The mod draws the blink
// itself: no terminal blink attribute.
import type { BlinkLook, BlinkStyle, Dir, Props, Reversed, Theme } from '../types.js'
import { DEFAULT_THEME } from './theme.js'

export const BLINK_CHOICES: Record<string, number> = { off: 0, '1s': 1000, '2s': 2000, '3s': 3000, '5s': 5000 } // name -> blink time in ms
export const BLINK_NAMES = Object.keys(BLINK_CHOICES)
export const DEFAULT_BLINK = '2s'

// A blink name from user text or the store, or null when it names none.
export function blinkName(text: unknown): string | null {
  const t = String(text ?? '').trim().toLowerCase()
  return Object.hasOwn(BLINK_CHOICES, t) ? t : null
}
export const blinkMs = (text: unknown): number => BLINK_CHOICES[blinkName(text) ?? DEFAULT_BLINK]!

// The speed: the milliseconds of one step (on, then off). The blink time does not change with it.
const SPEED_CHOICES: Record<string, number> = { 250: 250, 500: 500, 1000: 1000 } // name -> step in ms
export const SPEED_NAMES = Object.keys(SPEED_CHOICES)
export const DEFAULT_SPEED = '500'
export function speedName(text: unknown): string | null {
  const t = String(text ?? '').trim()
  return Object.hasOwn(SPEED_CHOICES, t) ? t : null
}
export const speedMs = (text: unknown): number => SPEED_CHOICES[speedName(text) ?? DEFAULT_SPEED]!

// The style: how the name looks while the blink is on.
export const STYLE_LABELS: Record<BlinkStyle, string> = { reverse: 'reverse', pulse: 'colour pulse', bold: 'underline', dim: 'dim' }
export const STYLE_NAMES = Object.keys(STYLE_LABELS) as BlinkStyle[]
export const DEFAULT_STYLE = 'pulse'
export function styleName(text: unknown): BlinkStyle | null {
  const t = String(text ?? '').trim().toLowerCase()
  return Object.hasOwn(STYLE_LABELS, t) ? (t as BlinkStyle) : null
}
// A preset whose arrow colours are no colours (monochrome: shades of gray, and no identity colour on the name) has `noPulse`:
// a colour pulse there would hardly show, so it draws as bold and underline.
export const effectiveStyle = (style: BlinkStyle, theme?: Theme): BlinkStyle => (style === 'pulse' && theme?.noPulse ? 'bold' : style)

// The blinking receivers by id, each with the time and the direction of its last arrival. The phase follows the elapsed
// time, so a late or skipped timer call cannot shift it: a receiver is on while the elapsed time is below the blink time
// and its step is even, and normal otherwise. The blink time is a multiple of every step, so every blink ends at a step edge
// and then stays normal. A new arrival at the same receiver sets its start time again.
export class Blinks {
  ms: number
  step: number
  starts: Map<string, { t: number; dir: Dir }>

  constructor(ms: number, step = SPEED_CHOICES[DEFAULT_SPEED]!) {
    this.ms = ms
    this.step = step
    this.starts = new Map()
  }

  start(id: string, now: number, dir: Dir = 'down') {
    if (this.ms > 0) this.starts.set(id, { t: now, dir })
  }

  // The direction of the arrival while the receiver is on, else null.
  phase(id: string, now: number): Dir | null {
    const s = this.starts.get(id)
    if (!s) return null
    const elapsed = now - s.t
    return elapsed >= 0 && elapsed < this.ms && Math.floor(elapsed / this.step) % 2 === 0 ? s.dir : null
  }

  reversed(id: string, now: number) {
    return this.phase(id, now) !== null
  }

  // Forgets the blinks that have run their time. Returns true while one is left.
  prune(now: number) {
    for (const [id, s] of this.starts) if (now - s.t >= this.ms) this.starts.delete(id)
    return this.starts.size > 0
  }

  // Milliseconds from `now` to the next change of any receiver (its next step or its end), or null when none blinks.
  untilNext(now: number): number | null {
    let next: number | null = null
    for (const { t } of this.starts.values()) {
      const e = Math.max(0, now - t)
      const d = this.step - (e % this.step)
      next = next === null ? d : Math.min(next, d)
    }
    return next
  }

  clear() {
    this.starts.clear()
  }
}

// What the drawing gets for one name: false while it is normal, else { style, dir } (the style already resolved for the preset).
export function blinkLook(blinks: Blinks, id: string, now: number, style: BlinkStyle, theme?: Theme): BlinkLook {
  const dir = blinks.phase(id, now)
  return dir === null ? false : { style: effectiveStyle(style, theme), dir }
}

// The props of a name that blinks, over its normal ones: `true` is the reverse style of rounds 1 to 3. A colour pulse takes the
// colour of the arrow that arrived (down is the instruction colour, up the report colour).
export function blinkProps(look: Reversed, theme?: Theme): Props {
  if (!look) return {}
  const { style, dir }: { style: BlinkStyle; dir?: Dir } = look === true ? { style: 'reverse' } : look
  if (style === 'pulse') return { color: (theme ?? DEFAULT_THEME)[dir === 'up' ? 'up' : 'down'].text }
  if (style === 'bold') return { bold: true, underline: true }
  if (style === 'dim') return { dimColor: true }
  return { inverse: true }
}
