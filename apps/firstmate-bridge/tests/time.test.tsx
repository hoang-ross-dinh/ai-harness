import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Legend } from '../web/src/Legend'
import { MessagePanel } from '../web/src/MessagePanel'
import { PRESETS } from '../web/src/theme'
import { clockText, DEFAULT_TIME_FORMAT, TIME_FORMATS, timeText } from '../web/src/time'
import { STATE_MARKS } from '../web/src/view'
import { fixtureCrew } from './helpers'

// Local-time dates, so the test does not depend on the time zone of the machine.
const at = (d: number, h: number, m: number) => new Date(2026, 9, d, h, m).getTime()

describe('time formats', () => {
  it('offers relative, clock and dynamic, with dynamic as the default', () => {
    expect([...TIME_FORMATS]).toEqual(['relative', 'clock', 'dynamic'])
    expect(DEFAULT_TIME_FORMAT).toBe('dynamic')
  })

  it('clock: the time today, the date and time for another day', () => {
    expect(clockText(at(17, 10, 42), at(17, 15, 0))).toBe('10:42')
    expect(clockText(at(17, 9, 5), at(17, 15, 0))).toBe('09:05')
    expect(clockText(at(16, 10, 42), at(17, 15, 0))).toBe('16 Oct 10:42')
  })

  it('relative never shows the clock', () => {
    expect(timeText(at(17, 10, 0), at(17, 12, 40), 'relative')).toBe('2h40m')
    expect(timeText(at(15, 10, 0), at(17, 10, 0), 'relative')).toBe('2d')
  })

  it('clock always shows the clock', () => {
    expect(timeText(at(17, 10, 42), at(17, 10, 43), 'clock')).toBe('10:42')
  })

  it('dynamic: relative under 3 hours, the clock from 3 hours', () => {
    expect(timeText(at(17, 10, 0), at(17, 12, 59), 'dynamic')).toBe('2h59m')
    expect(timeText(at(17, 10, 0), at(17, 13, 0), 'dynamic')).toBe('10:00')
    expect(timeText(at(17, 10, 0), at(17, 10, 0))).toBe('now') // the default is dynamic
  })

  it('reads --:-- for a missing or invalid time', () => {
    expect(timeText(null, 1, 'clock')).toBe('--:--')
    expect(timeText(1e20, 1, 'clock')).toBe('--:--')
  })

  it('applies the chosen format to the messages box', async () => {
    const { messages } = await fixtureCrew()
    const m = messages[0]!
    const now = m.at + 5 * 3600_000
    const box = (format: 'relative' | 'clock' | 'dynamic') => renderToStaticMarkup(<MessagePanel messages={[m]} now={now} format={format} rows={5} preset={PRESETS.default} />)
    expect(box('relative')).toContain('>5h<')
    expect(box('clock')).toContain(`>${clockText(m.at, now)}<`)
    expect(box('dynamic')).toContain(`>${clockText(m.at, now)}<`)
  })
})

describe('legend', () => {
  it('explains every symbol of the map and the box', () => {
    const h = renderToStaticMarkup(<Legend />)
    for (const g of ['⎈', '●', '○', '◆', '✖', '✓', '▼', '▲']) expect(h, g).toContain(`data-legend="${g}"`)
    for (const m of Object.values(STATE_MARKS)) expect(h).toContain(m.label)
  })
})
