// The colour presets of the page. Same names, roles and colours as the Quarterdeck pane, so one fleet reads the same in both views.
// A hue is a mark (the four states), a message arrow (down, up) or the lane. A preset can only recolour them: the glyphs never change.
// The presets assume a dark background (the pane is a terminal), so the page draws the crew on SURFACE and not on the antd light theme.
import { theme, type ThemeConfig } from 'antd'
import type { CSSProperties } from 'react'
import { CHOICES, type Settings } from '../../server/settings/choices'
import { mixHex } from './motion'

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

// ---- light and dark ----
// The presets above are drawn for a dark surface. For the light theme every colour is darkened toward black until it reads on white,
// so one table serves both themes and a gray preset stays gray.
export type Mode = 'light' | 'dark'
export const MODES: readonly Mode[] = ['light', 'dark']
export const LIGHT_SURFACE = '#ffffff'
export const MIN_CONTRAST = 4.5 // WCAG AA for text

const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((c) => {
    const x = c / 255
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
export const contrastRatio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x! + 0.05) / (y! + 0.05)
}
export const readableOn = (hex: string, surface = LIGHT_SURFACE): string => {
  for (let keep = 1; keep > 0; keep -= 0.05) {
    const c = mixHex(hex, '#000000', keep)
    if (contrastRatio(c, surface) >= MIN_CONTRAST) return c
  }
  return '#000000'
}
export const presetFor = (p: Preset, mode: Mode): Preset =>
  mode === 'dark' ? p : { ...p, hues: Object.fromEntries(HUES.map((h) => [h, readableOn(p.hues[h])])) as Record<Hue, string>, identity: p.identity.map((c) => readableOn(c)) }

// The one antd theme of the demo page: the token set follows the mode, and the page reads every surface colour from the tokens.
export const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
export const themeFor = (mode: Mode): ThemeConfig => ({ algorithm: mode === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm, token: { borderRadius: 6 } })
