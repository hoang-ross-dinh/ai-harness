import { describe, expect, it } from 'vitest'
import { BLINK_MS } from '../web/src/motion'
import { SAMPLE_PAUSE_MS, sampleBlinkOn } from '../web/src/SettingsSample'

describe('sample blink', () => {
  const step = 500
  const ms = BLINK_MS['2s']

  it('is on in even steps of the blink time, off in odd ones, and rests for the pause, then starts again', () => {
    expect([0, 499, 500, 999, 1000, 1999].map((t) => sampleBlinkOn(t, ms, step))).toEqual([true, true, false, false, true, false])
    expect(sampleBlinkOn(ms + 1, ms, step)).toBe(false)
    expect(sampleBlinkOn(ms + SAMPLE_PAUSE_MS, ms, step)).toBe(true)
  })

  it('never blinks when the blink time is off', () => expect([0, 100, 5000].some((t) => sampleBlinkOn(t, BLINK_MS.off, step))).toBe(false))
})
