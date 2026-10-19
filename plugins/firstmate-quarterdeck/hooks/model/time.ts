// quarterdeck time: pure, the text of the time of a log row and the choices of the Time setting. No `$`, no timers, no I/O.
// relative: `now`, `45s`, `12m`, `2h40m`, `2d`. clock: `10:42`, and `17 Oct 10:42` for a message of another day. dynamic:
// relative under 3 hours, then the clock form. The clock form is the local time of the machine.
export const TIME_NAMES = ['relative', 'clock', 'dynamic']
export const DEFAULT_TIME = 'dynamic'
export const MISSING_TIME = '--:--'

// A time name from user text or the store, or null when it names none.
export function timeName(text: unknown): string | null {
  const t = String(text ?? '').trim().toLowerCase()
  return TIME_NAMES.includes(t) ? t : null
}

const NOW_MS = 10 * 1000 // under this age the relative text is `now`
const DYNAMIC_MS = 3 * 3600 * 1000 // from this age the dynamic text is the clock form
const MAX_DAYS = 99 // a corrupt time far in the past does not widen the time column
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] // a fixed table: the text does not depend on the locale
const two = (n: number) => String(n).padStart(2, '0')

function relative(age: number) {
  if (age < NOW_MS) return 'now'
  const s = Math.floor(age / 1000)
  if (s < 60) return s + 's'
  const m = Math.floor(s / 60)
  if (m < 60) return m + 'm'
  const h = Math.floor(m / 60)
  if (h < 24) return h + 'h' + (m % 60 ? (m % 60) + 'm' : '')
  return Math.min(Math.floor(h / 24), MAX_DAYS) + 'd'
}

function clock(at: number, now: number) {
  const [a, n] = [new Date(at), new Date(now)]
  const time = two(a.getHours()) + ':' + two(a.getMinutes())
  const sameDay = a.getFullYear() === n.getFullYear() && a.getMonth() === n.getMonth() && a.getDate() === n.getDate()
  return sameDay ? time : `${a.getDate()} ${MONTHS[a.getMonth()]} ${time}`
}

// The text of a message time `at` (epoch ms) at the time `now`, for the choice `choice` (every other value is the default). A
// future time is an age of 0. A time that is no number, or no Date, reads `--:--`. Days stop at 99d.
export function timeText(at: unknown, now: number, choice: unknown): string {
  if (typeof at !== 'number' || !Number.isFinite(at) || !Number.isFinite(now)) return MISSING_TIME
  if (Number.isNaN(new Date(at).getTime()) || Number.isNaN(new Date(now).getTime())) return MISSING_TIME // a finite number outside the range of a Date
  const age = Math.max(0, now - at)
  const pick = timeName(choice) ?? DEFAULT_TIME
  if (pick === 'relative' || (pick === 'dynamic' && age < DYNAMIC_MS)) return relative(age)
  return clock(at, now)
}
