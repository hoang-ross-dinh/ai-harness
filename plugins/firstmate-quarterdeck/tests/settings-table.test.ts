// The pure step that follows the ring of the settings pane, and the table behind it. No host: plain records in, a record out.
import { expect, test } from 'claude-code/testing'
import { moveRing, pickedOf, SETTINGS } from '../hooks/app/settings-table.js'
import type { Picked, Saved } from '../hooks/app/session.js'

const saved: Saved = { preset: 'monochrome', blink: '3s', speed: '500', style: 'bold', refresh: '5s', time: 'clock', box: '8' }
const picked: Picked = { preset: 'default', blink: '1s', speed: '250', style: 'dim', time: 'relative' }

test('the ring on a choice highlights it and sends every other row back to its saved value', () => {
  expect(moveRing(saved, picked, 'blink:5s')).toEqual({ preset: 'monochrome', blink: '5s', speed: '500', style: 'bold', time: 'clock' })
  expect(moveRing(saved, picked, 'time:relative').time).toBe('relative') // the Time row follows the ring like the others
  expect(moveRing(saved, picked, 'preset:high-contrast')).toEqual({ preset: 'high-contrast', blink: '3s', speed: '500', style: 'bold', time: 'clock' })
})

test('the ring on a button or on the refresh row sends every row back to its saved value', () => {
  const back = { preset: 'monochrome', blink: '3s', speed: '500', style: 'bold', time: 'clock' }
  expect(moveRing(saved, picked, 'legend')).toEqual(back)
  expect(moveRing(saved, picked, 'refresh:10s')).toEqual(back)
  expect(moveRing(saved, picked, '')).toEqual(back)
})

test('a choice that names nothing keeps the value picked before', () => {
  expect(moveRing(saved, picked, 'blink:nonsense').blink).toBe('1s')
  expect(moveRing(saved, picked, 'style:nonsense').style).toBe('dim')
  expect(moveRing(saved, picked, 'time:nonsense').time).toBe('relative')
})

test('the pane opens with the saved value of each row highlighted', () => {
  expect(pickedOf(saved)).toEqual({ preset: 'monochrome', blink: '3s', speed: '500', style: 'bold', time: 'clock' })
})

test('the table gives each setting a store key, a key prefix and a parser that agrees with its fallback', () => {
  expect(Object.keys(SETTINGS)).toEqual(['preset', 'blink', 'speed', 'style', 'refresh', 'time', 'box'])
  expect(Object.values(SETTINGS).map((s) => s.store)).toEqual(['colours', 'blink', 'blinkSpeed', 'blinkStyle', 'refresh', 'timeFormat', 'boxRows'])
  for (const s of Object.values(SETTINGS)) {
    expect(s.parse(s.fallback)).toBe(s.fallback)
    expect(s.parse('no such choice')).toBeNull()
    expect(s.prefix.endsWith(':')).toBe(true)
  }
})
