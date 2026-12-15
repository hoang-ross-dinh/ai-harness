// The Settings drawer of the demo page: one control for each setting, each with a line of help. A change is saved at once and the
// server pushes it to every tab. The eighth setting, `mode`, is the "Collapse idle/done" switch on the crew card.
import { useQueryClient } from '@tanstack/react-query'
import { Alert, Drawer, Flex, Radio, Segmented, Typography, theme } from 'antd'
import { useState } from 'react'
import { CHOICES, type SettingKey, type Settings } from '../../server/settings/choices'
import { saveSettings, useSettings } from './settings'
import { MONO, PRESETS, presetFor, type Mode } from './theme'

type Shown = Exclude<SettingKey, 'mode'>
interface Row {
  label: string
  hint: string
  // The text of one choice. The stored value never changes: `5` stays `5` and `pulse` stays `pulse`.
  show?: (v: string) => string
}
export const DRAWER_ROWS: Record<Shown, Row> = {
  preset: { label: 'Colour preset', hint: 'Only recolours the marks. Shapes never change, so every state reads without colour.', show: (v) => (v === 'colour-blind' ? 'colour-blind safe' : v) },
  time: { label: 'Time format', hint: 'Message time. Dynamic: relative under 3 hours, then the clock.' },
  box: { label: 'Message rows', hint: 'Height of the messages box. It shrinks toward 3 rows on a short window.' },
  blink: { label: 'Blink time', hint: "How long a receiver's name blinks when a message arrives." },
  speed: { label: 'Blink speed', hint: 'One step on, one step off.', show: (v) => `${v} ms` },
  style: { label: 'Blink style', hint: 'Colour pulse takes the colour of the arriving arrow. Monochrome falls back to underline.', show: (v) => ({ reverse: 'reverse', pulse: 'colour pulse', bold: 'underline', dim: 'dim' })[v] ?? v },
  refresh: { label: 'Refresh interval', hint: 'How often the server reads the firstmate records while a tab is open.' },
}
export const DRAWER_KEYS = Object.keys(DRAWER_ROWS) as Shown[]
const MARKS = [
  ['working', '●'],
  ['waiting', '◆'],
  ['stopped', '✖'],
  ['down', '▼'],
  ['up', '▲'],
] as const

export interface DrawerFormProps {
  settings: Settings
  mode: Mode
  onChange: (patch: Partial<Settings>) => void
}

// Pure on its props, so a test can render it with fixed settings.
export function DrawerForm({ settings, mode, onChange }: DrawerFormProps) {
  const { token } = theme.useToken()
  const set = (key: Shown) => (v: unknown) => onChange({ [key]: v } as Partial<Settings>)
  return (
    <Flex vertical gap={24}>
      {DRAWER_KEYS.map((key) => {
        const { label, hint, show } = DRAWER_ROWS[key]
        const id = `setting-${key}`
        return (
          <div key={key} data-setting={key}>
            <Typography.Text strong id={id}>
              {label}
            </Typography.Text>
            <div style={{ margin: '8px 0' }}>
              {key === 'preset' ? (
                <Radio.Group aria-labelledby={id} value={settings.preset} onChange={(e) => set('preset')(e.target.value)} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {CHOICES.preset.map((name) => {
                    const hues = presetFor(PRESETS[name], mode).hues
                    const on = settings.preset === name
                    return (
                      <Radio.Button key={name} value={name} style={{ height: 'auto', lineHeight: '38px', borderRadius: token.borderRadius, borderInlineStartWidth: 1, borderColor: on ? token.colorPrimary : token.colorBorder }}>
                        <span aria-hidden style={{ fontFamily: MONO, letterSpacing: 4, marginInlineEnd: 12 }}>
                          {MARKS.map(([hue, glyph]) => (
                            <span key={hue} style={{ color: hues[hue] }}>
                              {glyph}
                            </span>
                          ))}
                        </span>
                        {show!(name)}
                        {on && (
                          <span aria-hidden style={{ float: 'right', color: token.colorPrimary }}>
                            ✓
                          </span>
                        )}
                      </Radio.Button>
                    )
                  })}
                </Radio.Group>
              ) : (
                <Segmented block aria-labelledby={id} options={CHOICES[key].map((v) => ({ value: v, label: show?.(v) ?? v }))} value={settings[key]} onChange={set(key)} />
              )}
            </div>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {hint}
            </Typography.Text>
          </div>
        )
      })}
    </Flex>
  )
}

export function SettingsDrawer({ open, onClose, mode }: { open: boolean; onClose: () => void; mode: Mode }) {
  const qc = useQueryClient()
  const settings = useSettings()
  const [error, setError] = useState<string>()
  const change = (patch: Partial<Settings>) => {
    setError(undefined)
    saveSettings(qc, patch).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }
  return (
    <Drawer title="Settings" open={open} onClose={onClose} size="min(460px, 100vw)" closable={{ placement: 'end' }} destroyOnHidden>
      {error && <Alert type="error" title={error} style={{ marginBottom: 16 }} />}
      <DrawerForm settings={settings} mode={mode} onChange={change} />
    </Drawer>
  )
}
