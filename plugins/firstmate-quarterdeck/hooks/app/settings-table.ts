// quarterdeck settings table: the seven settings of the settings pane in one table, and the pure step that follows the ring.
// No `$`, no timers: the handlers that save and apply a setting are in settings.ts.
import { refreshName } from '../model/refresh.js'
import { DEFAULT_TIME, timeName } from '../model/time.js'
import { DEFAULT_BOX, boxName } from '../model/box.js'
import { BLINK_KEY, BOX_KEY, PRESET_KEY, REFRESH_KEY, SPEED_KEY, STYLE_KEY, TIME_KEY } from '../view/settings-pane.js'
import { DEFAULT_BLINK, DEFAULT_SPEED, DEFAULT_STYLE, blinkName, speedName, styleName } from '../view/blink.js'
import { DEFAULT_PRESET, presetName } from '../view/theme.js'
import { DEFAULT_REFRESH } from '../model/refresh.js'
import type { Picked, Saved } from './session.js'

// `store` is the key in the Claude Code plugin store, `prefix` the key prefix of the choices in the pane, `parse` turns a stored
// or focused text into a name (null when it names none) and `fallback` is the name when nothing valid is stored.
export const SETTINGS = {
  preset: { store: 'colours', prefix: PRESET_KEY, parse: presetName, fallback: DEFAULT_PRESET },
  blink: { store: 'blink', prefix: BLINK_KEY, parse: blinkName, fallback: DEFAULT_BLINK },
  speed: { store: 'blinkSpeed', prefix: SPEED_KEY, parse: speedName, fallback: DEFAULT_SPEED }, // a store of an older round has neither key
  style: { store: 'blinkStyle', prefix: STYLE_KEY, parse: styleName, fallback: DEFAULT_STYLE },
  refresh: { store: 'refresh', prefix: REFRESH_KEY, parse: refreshName, fallback: DEFAULT_REFRESH },
  time: { store: 'timeFormat', prefix: TIME_KEY, parse: timeName, fallback: DEFAULT_TIME }, // a store of an older round has no such key
  box: { store: 'boxRows', prefix: BOX_KEY, parse: boxName, fallback: DEFAULT_BOX }, // the height of the messages box; the ring and the store take any whole number from 3 to 15
}
export type SettingKey = keyof typeof SETTINGS

// The highlighted value of one row after the ring moves to `el`: the value of a choice of that row, or the saved value when
// the ring left the row (the row goes back to what is saved). An unknown choice keeps the value picked before.
function ring<K extends keyof Picked>(key: K, saved: Saved, picked: Picked, el: string): Picked[K] {
  const { prefix, parse } = SETTINGS[key]
  if (!el.startsWith(prefix)) return saved[key]
  return (parse(el.slice(prefix.length)) ?? picked[key]) as Picked[K]
}

// What the settings pane highlights when it opens: the saved value of each row.
export function pickedOf(saved: Saved): Picked {
  return { preset: saved.preset, blink: saved.blink, speed: saved.speed, style: saved.style, time: saved.time }
}

// What the settings pane has highlighted after the ring moves to the element `el`.
export function moveRing(saved: Saved, picked: Picked, el: string): Picked {
  return { preset: ring('preset', saved, picked, el), blink: ring('blink', saved, picked, el), speed: ring('speed', saved, picked, el), style: ring('style', saved, picked, el), time: ring('time', saved, picked, el) }
}
