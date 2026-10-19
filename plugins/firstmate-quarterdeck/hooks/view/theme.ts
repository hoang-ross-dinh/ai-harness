// quarterdeck colour presets: pure data. A role is a mark or a line: the four states, the two message directions
// and the lane. `text` is a Text colour (a name follows the person's terminal palette, hex is exact) and `rgb` is the
// same colour for a Raster cell. The marks never change, so a preset can only recolour them.
import type { Rgb, Theme } from '../types.js'

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
const c = (rgb: number, text = hex(rgb)): Rgb => ({ text, rgb })

export const LINE_COLOR = 0x808080
// A second mate's identity colour goes on its name, its junction and its workers' branch lines, in the order of the decks
// and then again. The palette of a preset may be empty (monochrome): the mate then has no colour of its own.
const palette = (...rgb: number[]) => rgb.map((n) => c(n))
export const identityOf = (theme: Theme, i: number): Rgb | null => (theme.identity?.length ? theme.identity[i % theme.identity.length]! : null)
export const ROLES = ['working', 'idle', 'waiting', 'stopped', 'down', 'up', 'lane']

export const PRESETS: Record<string, Theme> = {
  default: {
    label: 'default',
    working: c(0x00d75f, 'green'), idle: c(0x808080, 'gray'), waiting: c(0xd7af00, 'yellow'), stopped: c(0xd70000, 'red'),
    down: c(0x87afff), up: c(0x00d75f), lane: c(LINE_COLOR),
    // magenta, orange, violet, pink, tan
    identity: palette(0xd75fd7, 0xff8700, 0xaf87ff, 0xff5f87, 0xd7af87),
  },
  'high-contrast': {
    label: 'high-contrast',
    working: c(0x00ff00), idle: c(0xffffff), waiting: c(0xffff00), stopped: c(0xff0000),
    down: c(0x87d7ff), up: c(0xff00ff), lane: c(0xc0c0c0),
    // amber, purple, pink, aqua, sand: bright, and apart from the state and direction colours for normal vision
    // (the colour-blind preset is the one that holds for colour blindness)
    identity: palette(0xffaf00, 0xaf5fff, 0xff5faf, 0x5fffd7, 0xd7af5f),
  },
  // Okabe-Ito: blue, orange, reddish purple, yellow and sky blue stay apart for red-green and blue-yellow colour blindness.
  'colour-blind': {
    label: 'colour-blind safe',
    working: c(0x56b4e9), idle: c(0x999999), waiting: c(0xe69f00), stopped: c(0xcc79a7),
    down: c(0xf0e442), up: c(0x009e73), lane: c(LINE_COLOR),
    // blue, burnt orange, mint, lime, aqua: apart from each other and from this preset's state and direction colours
    // for normal vision, protanopia and deuteranopia (a test simulates the three and checks the distances)
    identity: palette(0x3070f0, 0xc06000, 0x70e0a0, 0xa0f070, 0x00f0f0),
  },
  // Shades of gray only: the shape of each mark carries the meaning, and the ▼ ▲ of the log carry the direction.
// The presets assume a dark terminal background: the whites and yellows fade on a light one.
  monochrome: {
    label: 'monochrome',
    working: c(0xffffff), idle: c(0x808080), waiting: c(0xd0d0d0), stopped: c(0xa8a8a8),
    down: c(0xffffff), up: c(0xa0a0a0), lane: c(LINE_COLOR),
    identity: [], // shades of gray carry no identity: a second mate keeps the plain colours
    noPulse: true, // the arrow colours are grays, so the blink style colour pulse falls back to bold and underline
  },
}
export const PRESET_NAMES = Object.keys(PRESETS)
export const DEFAULT_PRESET = 'default'
export const DEFAULT_THEME = PRESETS[DEFAULT_PRESET]!

const ALIASES: Record<string, string> = { 'colour-blind-safe': 'colour-blind', 'color-blind': 'colour-blind', 'color-blind-safe': 'colour-blind', colourblind: 'colour-blind', highcontrast: 'high-contrast', contrast: 'high-contrast', mono: 'monochrome' }

// A preset name from user text or the store, or null when it names none.
export function presetName(text: unknown): string | null {
  const t = String(text ?? '').trim().toLowerCase()
  const name = ALIASES[t] ?? t
  return Object.hasOwn(PRESETS, name) ? name : null
}
export const themeOf = (text: unknown): Theme => PRESETS[presetName(text) ?? DEFAULT_PRESET]!
