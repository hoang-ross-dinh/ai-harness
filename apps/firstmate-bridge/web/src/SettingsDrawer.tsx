// The Settings drawer of the demo page: every setting of the Quarterdeck settings pane, in the same groups, each with a line of help.
// A change is saved at once and the server pushes it to every tab. After the groups come a live sample and the legend of every symbol.
// `mode` (the layout) is also the "Collapse idle/done" switch on the crew card: both write the same stored value.
import { useQueryClient } from '@tanstack/react-query'
import { Alert, Drawer, Flex, Radio, Segmented, Typography, theme } from 'antd'
import { useState, type ReactNode } from 'react'
import { CHOICES, type SettingKey, type Settings } from '../../server/settings/choices'
import { Legend } from './Legend'
import { saveSettings, useSettings } from './settings'
import { SettingsSample } from './SettingsSample'
import { MONO, PRESETS, presetFor, presetOf, type Mode } from './theme'

interface Row {
  label: string
  hint: string
  // The text of one choice. The stored value never changes: `5` stays `5` and `pulse` stays `pulse`.
  show?: (v: string) => string
}
export const DRAWER_ROWS: Record<SettingKey, Row> = {
  preset: { label: 'Colour preset', hint: 'Only recolours the marks. Shapes never change, so every state reads without colour.', show: (v) => (v === 'colour-blind' ? 'colour-blind safe' : v) },
  time: { label: 'Time format', hint: 'Message time. Relative (5m), clock (10:42) or dynamic: relative under 3 hours, then the clock.' },
  box: { label: 'Message rows', hint: 'Rows of the messages box, 3 to 15. It shrinks toward 3 rows on a short window.' },
  blink: { label: 'Blink time', hint: "How long a receiver's name blinks when a message arrives. off turns the blink off." },
  speed: { label: 'Blink speed', hint: 'Length of one blink step, on then off. It does not change the blink time.', show: (v) => `${v} ms` },
  style: { label: 'Blink style', hint: 'Colour pulse takes the colour of the arriving arrow. Monochrome falls back to underline.', show: (v) => ({ reverse: 'reverse', pulse: 'colour pulse', bold: 'underline', dim: 'dim' })[v] ?? v },
  refresh: { label: 'Refresh interval', hint: 'How often the server reads the firstmate records while a tab is open.' },
  mode: { label: 'Idle and done workers', hint: 'Collapse puts idle and done workers behind one +N idle/done line. Show all lists every worker. The switch on the crew card sets the same value.', show: (v) => (v === 'collapse' ? 'collapse' : 'show all') },
}

// The groups, in the order of the drawer. Each setting is in exactly one group.
export const DRAWER_GROUPS: { id: string; title: string; keys: SettingKey[] }[] = [
  { id: 'appearance', title: 'Appearance', keys: ['preset', 'time'] },
  { id: 'messages', title: 'Messages', keys: ['box'] },
  { id: 'motion', title: 'Motion', keys: ['blink', 'speed', 'style'] },
  { id: 'refresh', title: 'Refresh', keys: ['refresh'] },
  { id: 'layout', title: 'Layout', keys: ['mode'] },
]
export const DRAWER_KEYS = DRAWER_GROUPS.flatMap((g) => g.keys)
// The sections after the groups. They show no setting of their own.
export const DRAWER_VIEWS = [
  { id: 'sample', title: 'Sample' },
  { id: 'legend', title: 'Legend' },
] as const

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
  const set = (key: SettingKey) => (v: unknown) => onChange({ [key]: v } as Partial<Settings>)
  const preset = presetFor(presetOf(settings.preset), mode)
  const section = (id: string, title: string, children: ReactNode) => (
    <section key={id} data-group={id} aria-labelledby={`group-${id}`}>
      <Typography.Title level={5} id={`group-${id}`} style={{ margin: '0 0 16px', paddingBottom: 8, borderBottom: `1px solid ${token.colorBorderSecondary}` }}>
        {title}
      </Typography.Title>
      {children}
    </section>
  )
  const control = (key: SettingKey) => {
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
  }
  return (
    <Flex vertical gap={32}>
      {DRAWER_GROUPS.map((g) =>
        section(
          g.id,
          g.title,
          <Flex vertical gap={24}>
            {g.keys.map(control)}
          </Flex>,
        ),
      )}
      {section('sample', 'Sample', <SettingsSample preset={preset} settings={settings} />)}
      {section('legend', 'Legend', <Legend preset={preset} heading={false} />)}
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
