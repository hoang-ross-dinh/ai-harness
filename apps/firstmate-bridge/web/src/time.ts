// Time text for the page. Pure, so a test can fix the clock.
export const MISSING_TIME = '--:--'

const NOW_MS = 10 * 1000 // under this age the relative text is `now`
const MAX_DAYS = 99 // a corrupt time far in the past does not widen the time column

// `now`, `45s`, `12m`, `2h40m`, `2d`. A future time counts as age 0.
export function relativeText(at: number | null | undefined, now: number): string {
  if (typeof at !== 'number' || !Number.isFinite(at) || !Number.isFinite(now)) return MISSING_TIME
  const age = Math.max(0, now - at)
  if (age < NOW_MS) return 'now'
  const s = Math.floor(age / 1000)
  if (s < 60) return s + 's'
  const m = Math.floor(s / 60)
  if (m < 60) return m + 'm'
  const h = Math.floor(m / 60)
  if (h < 24) return h + 'h' + (m % 60 ? (m % 60) + 'm' : '')
  return Math.min(Math.floor(h / 24), MAX_DAYS) + 'd'
}

export const TIME_FORMATS = ['relative', 'clock', 'dynamic'] as const
export type TimeFormat = (typeof TIME_FORMATS)[number]
export const DEFAULT_TIME_FORMAT: TimeFormat = 'dynamic'

const DYNAMIC_MS = 3 * 3600 * 1000 // from this age the dynamic text is the clock
// A fixed table: the text must not depend on the browser locale.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const two = (n: number) => String(n).padStart(2, '0')

// `10:42`, and `17 Oct 10:42` for another day. The local time of the browser.
export function clockText(at: number, now: number): string {
  const [a, n] = [new Date(at), new Date(now)]
  const time = two(a.getHours()) + ':' + two(a.getMinutes())
  const sameDay = a.getFullYear() === n.getFullYear() && a.getMonth() === n.getMonth() && a.getDate() === n.getDate()
  return sameDay ? time : `${a.getDate()} ${MONTHS[a.getMonth()]} ${time}`
}

// dynamic: relative under 3 hours, then the clock.
export function timeText(at: number | null | undefined, now: number, format: TimeFormat = DEFAULT_TIME_FORMAT): string {
  if (typeof at !== 'number' || !Number.isFinite(at) || !Number.isFinite(now) || Number.isNaN(new Date(at).getTime())) return MISSING_TIME
  if (format === 'relative' || (format === 'dynamic' && Math.max(0, now - at) < DYNAMIC_MS)) return relativeText(at, now)
  return clockText(at, now)
}

// `14:06:37`, the local time of the browser, for the "Updated" text of the header.
export const clockSeconds = (at: number): string => {
  const d = new Date(at)
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`
}
