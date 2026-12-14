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
