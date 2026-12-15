// The colour presets of the page. Same names, roles and colours as the Quarterdeck pane, so one fleet reads the same in both views.
// A hue is a mark (the four states), a message arrow (down, up) or the lane. A preset can only recolour them: the glyphs never change.
// The presets assume a dark background (the pane is a terminal), so the page draws the crew on SURFACE and not on the antd light theme.
import type { CSSProperties } from 'react'
import { CHOICES, type Settings } from '../../server/settings/choices'

export const HUES = ['working', 'idle', 'waiting', 'stopped', 'down', 'up', 'lane'] as const
export type Hue = (typeof HUES)[number]

export interface Preset {
  hues: Record<Hue, string>
  // A second mate's identity colour goes on its name and on the branch line of its workers, in deck order and then again.
  // Empty (monochrome): the mate keeps the plain colours.
  identity: string[]
  // The arrow colours of this preset are grays, so a colour pulse would hardly show and draws as bold and underline.
  noPulse?: boolean
}

const LANE = '#808080'
export const PRESETS: Record<Settings['preset'], Preset> = {
  default: {
    hues: { working: '#00d75f', idle: '#808080', waiting: '#d7af00', stopped: '#d70000', down: '#87afff', up: '#00d75f', lane: LANE },
    identity: ['#d75fd7', '#ff8700', '#af87ff', '#ff5f87', '#d7af87'],
  },
  'high-contrast': {
    hues: { working: '#00ff00', idle: '#ffffff', waiting: '#ffff00', stopped: '#ff0000', down: '#87d7ff', up: '#ff00ff', lane: '#c0c0c0' },
    identity: ['#ffaf00', '#af5fff', '#ff5faf', '#5fffd7', '#d7af5f'],
  },
  // Okabe-Ito: blue, orange, reddish purple, yellow and sky blue stay apart for red-green and blue-yellow colour blindness.
  'colour-blind': {
    hues: { working: '#56b4e9', idle: '#999999', waiting: '#e69f00', stopped: '#cc79a7', down: '#f0e442', up: '#009e73', lane: LANE },
    identity: ['#3070f0', '#c06000', '#70e0a0', '#a0f070', '#00f0f0'],
  },
  monochrome: {
    hues: { working: '#ffffff', idle: '#808080', waiting: '#d0d0d0', stopped: '#a8a8a8', down: '#ffffff', up: '#a0a0a0', lane: LANE },
    identity: [],
    noPulse: true,
  },
}
export const DEFAULT_PRESET: Settings['preset'] = 'default'

// A stored value outside the choices falls back to the default, so a bad value never leaves the page without colours.
export const presetOf = (name: unknown): Preset => PRESETS[(CHOICES.preset as readonly unknown[]).includes(name) ? (name as Settings['preset']) : DEFAULT_PRESET]

export const identityOf = (p: Preset, i: number): string | undefined => (p.identity.length ? p.identity[i % p.identity.length] : undefined)

export const SURFACE_COLOURS = { background: '#1c1c1c', color: '#d4d4d4' }
export const SURFACE: CSSProperties = { ...SURFACE_COLOURS, padding: 16, borderRadius: 6, marginTop: 8 }

// The message rows of the Box setting.
export const boxRows = (box: Settings['box']): number => Number(box)
