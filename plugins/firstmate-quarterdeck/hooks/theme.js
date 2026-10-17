// quarterdeck colour presets: pure data. A role is a mark or a line: the four states, the two message directions
// and the lane. `text` is a Text colour (a name follows the person's terminal palette, hex is exact) and `rgb` is the
// same colour for a Raster cell. The marks never change, so a preset can only recolour them.
const hex = (n) => '#' + n.toString(16).padStart(6, '0')
const c = (rgb, text = hex(rgb)) => ({ text, rgb })

export const LINE_COLOR = 0x808080
export const ROLES = ['working', 'idle', 'waiting', 'stopped', 'down', 'up', 'lane']

export const PRESETS = {
  default: {
    label: 'default',
    working: c(0x00d75f, 'green'), idle: c(0x808080, 'gray'), waiting: c(0xd7af00, 'yellow'), stopped: c(0xd70000, 'red'),
    down: c(0x00d7ff, 'cyan'), up: c(0x00d75f, 'green'), lane: c(LINE_COLOR),
  },
  'high-contrast': {
    label: 'high-contrast',
    working: c(0x00ff00), idle: c(0xffffff), waiting: c(0xffff00), stopped: c(0xff0000),
    down: c(0x00ffff), up: c(0xff00ff), lane: c(0xc0c0c0),
  },
  // Okabe-Ito: blue, orange, reddish purple, yellow and sky blue stay apart for red-green and blue-yellow colour blindness.
  'colour-blind': {
    label: 'colour-blind safe',
    working: c(0x56b4e9), idle: c(0x999999), waiting: c(0xe69f00), stopped: c(0xcc79a7),
    down: c(0xf0e442), up: c(0x009e73), lane: c(LINE_COLOR),
  },
  // Shades of gray only: the shape of each mark carries the meaning, and the ▼ ▲ of the log carry the direction.
// The presets assume a dark terminal background: the whites and yellows fade on a light one.
  monochrome: {
    label: 'monochrome',
    working: c(0xffffff), idle: c(0x808080), waiting: c(0xd0d0d0), stopped: c(0xa8a8a8),
    down: c(0xffffff), up: c(0xa0a0a0), lane: c(LINE_COLOR),
  },
}
export const PRESET_NAMES = Object.keys(PRESETS)
export const DEFAULT_PRESET = 'default'
export const DEFAULT_THEME = PRESETS[DEFAULT_PRESET]

const ALIASES = { 'colour-blind-safe': 'colour-blind', 'color-blind': 'colour-blind', 'color-blind-safe': 'colour-blind', colourblind: 'colour-blind', highcontrast: 'high-contrast', mono: 'monochrome' }

// A preset name from user text or the store, or null when it names none.
export function presetName(text) {
  const t = String(text ?? '').trim().toLowerCase()
  const name = ALIASES[t] ?? t
  return Object.hasOwn(PRESETS, name) ? name : null
}
export const themeOf = (text) => PRESETS[presetName(text) ?? DEFAULT_PRESET]
