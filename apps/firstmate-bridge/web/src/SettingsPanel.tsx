// The Settings panel: a slide-in panel on the right with tabs by feature: the tab of the open page first, General last.
// It is not modal: no mask, the page stays live behind it, and the real crew map shows each choice at once. A change is saved at once and the server pushes it to every tab.
// `mode` (the stored layout value) is the "Collapse idle/done" switch here and on the crew card: both write the same value.
// The page theme is a choice of this browser, so it sits on its own General tab and is not one of the stored settings.
import { useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Flex, Radio, Segmented, Switch, Tabs, Typography, theme } from 'antd'
import { useState, type ComponentType, type ReactNode } from 'react'
import { CHOICES, type SettingKey, type Settings } from '../../server/settings/choices'
import { CloseIcon } from './icons'
import { saveSettings, useSettings } from './settings'
import { MONO, PRESETS, presetFor, type Mode } from './theme'
import { useReducedMotion } from './useMotion'

interface Row {
  label: string
  hint: string
  // The text of one choice. The stored value never changes: `5` stays `5` and `pulse` stays `pulse`.
  show?: (v: string) => string
}
export const SETTING_ROWS: Record<SettingKey, Row> = {
  preset: { label: 'Colour preset', hint: 'Only recolours the marks. Shapes never change, so every state reads without colour.', show: (v) => (v === 'colour-blind' ? 'colour-blind safe' : v) },
  time: { label: 'Time format', hint: 'Message time. Dynamic: relative under 3 hours, then the clock.' },
  box: { label: 'Message rows', hint: 'Height of the messages box. It shrinks toward 3 rows on a short window.' },
  blink: { label: 'Blink time', hint: "How long a receiver's name blinks when a message arrives." },
  speed: { label: 'Blink speed', hint: 'One step on, one step off.', show: (v) => `${v} ms` },
  style: { label: 'Blink style', hint: 'Colour pulse takes the colour of the arriving arrow. Monochrome falls back to underline.', show: (v) => ({ reverse: 'reverse', pulse: 'colour pulse', bold: 'underline', dim: 'dim' })[v] ?? v },
  refresh: { label: 'Refresh interval', hint: 'How often the server reads the firstmate records while a tab is open.' },
  mode: { label: 'Collapse idle/done', hint: 'On: idle and done workers sit behind one +N idle/done line. Off: every worker is listed. The switch on the crew card sets the same value.' },
}

// The groups of the Crew Map tab, in the order of the panel. Each setting is in exactly one group.
export const CREW_GROUPS: { id: string; title: string; keys: SettingKey[] }[] = [
  { id: 'appearance', title: 'Appearance', keys: ['preset', 'time'] },
  { id: 'messages', title: 'Messages', keys: ['box'] },
  { id: 'motion', title: 'Motion', keys: ['blink', 'speed', 'style'] },
  { id: 'refresh', title: 'Refresh', keys: ['refresh'] },
  { id: 'layout', title: 'Layout', keys: ['mode'] },
]
export const SETTING_KEYS = CREW_GROUPS.flatMap((g) => g.keys)

const MARKS = [
  ['working', '●'],
  ['waiting', '◆'],
  ['stopped', '✖'],
  ['down', '▼'],
  ['up', '▲'],
] as const

export interface CrewTabProps {
  settings: Settings
  mode: Mode
  onChange: (patch: Partial<Settings>) => void
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const { token } = theme.useToken()
  return (
    <section data-group={id} aria-labelledby={`group-${id}`}>
      <Typography.Title level={5} id={`group-${id}`} style={{ margin: '0 0 16px', paddingBottom: 8, borderBottom: `1px solid ${token.colorBorderSecondary}` }}>
        {title}
      </Typography.Title>
      {children}
    </section>
  )
}

// Pure on its props, so a test can render it with fixed settings.
export function CrewMapTab({ settings, mode, onChange }: CrewTabProps) {
  const { token } = theme.useToken()
  const set = (key: SettingKey) => (v: unknown) => onChange({ [key]: v } as Partial<Settings>)
  return (
    <Flex vertical gap={28}>
      {CREW_GROUPS.map((g) => (
        <Section key={g.id} id={g.id} title={g.title}>
          <Flex vertical gap={24}>
            {g.keys.map((key) => {
              const { label, hint, show } = SETTING_ROWS[key]
              const id = `setting-${key}`
              return (
                <div key={key} data-setting={key}>
                  {key === 'mode' ? (
                    <Flex align="center" justify="space-between" gap={12}>
                      <Typography.Text strong id={id}>
                        {label}
                      </Typography.Text>
                      <Switch aria-labelledby={id} checked={settings.mode === 'collapse'} onChange={(on) => set('mode')(on ? 'collapse' : 'cap')} />
                    </Flex>
                  ) : (
                    <Typography.Text strong id={id}>
                      {label}
                    </Typography.Text>
                  )}
                  {key === 'mode' ? null : (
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
                  )}
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {hint}
                  </Typography.Text>
                </div>
              )
            })}
          </Flex>
        </Section>
      ))}
    </Flex>
  )
}

// What the panel gives the settings tab of a page. `onError` shows a failed save above the tabs.
export interface SettingsTabProps {
  mode: Mode
  onError: (message: string | undefined) => void
}
export interface SettingsTabDef {
  key: string
  label: string
  Tab: ComponentType<SettingsTabProps>
}

// The stored settings of the Crew Map page. They come from the shared settings cache, and each change is saved at once.
export function CrewSettingsTab({ mode, onError }: SettingsTabProps) {
  const qc = useQueryClient()
  const settings = useSettings()
  const change = (patch: Partial<Settings>) => {
    onError(undefined)
    saveSettings(qc, patch).catch((e: unknown) => onError(e instanceof Error ? e.message : String(e)))
  }
  return <CrewMapTab settings={settings} mode={mode} onChange={change} />
}

// The page theme is kept in this browser. It is not a stored setting, so it has no server round trip.
export function GeneralTab({ mode, onMode }: { mode: Mode; onMode: (mode: Mode) => void }) {
  return (
    <Section id="theme" title="Theme">
      <div data-setting="theme">
        <Typography.Text strong id="setting-theme">
          Page theme
        </Typography.Text>
        <div style={{ margin: '8px 0' }}>
          <Segmented block aria-labelledby="setting-theme" options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} value={mode} onChange={(v) => onMode(v as Mode)} />
        </div>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          Kept in this browser only. The header button switches it too.
        </Typography.Text>
      </div>
    </Section>
  )
}

export const PANEL_WIDTH = 400
export const PANEL_ID = 'settings-panel'

export interface SettingsPanelProps {
  open: boolean
  onClose: () => void
  mode: Mode
  onMode: (mode: Mode) => void
  top: number // the height of the header, which the panel sits under
  tabs: readonly SettingsTabDef[] // the tabs of the open page, before General
}

export function SettingsPanel({ open, onClose, mode, onMode, top, tabs }: SettingsPanelProps) {
  const { token } = theme.useToken()
  const reduced = useReducedMotion()
  const [error, setError] = useState<string>()
  return (
    <aside
      id={PANEL_ID}
      aria-label="Settings"
      aria-hidden={!open}
      data-open={open}
      // Hidden when closed, so the keyboard never reaches a control that is off screen. No mask and no `inert` on the page.
      style={{ position: 'fixed', top, right: 0, bottom: 0, width: `min(${PANEL_WIDTH}px, 100vw)`, display: 'flex', flexDirection: 'column', zIndex: 30, background: token.colorBgElevated, borderInlineStart: `1px solid ${token.colorBorderSecondary}`, boxShadow: token.boxShadowSecondary, transform: open ? 'none' : 'translateX(100%)', visibility: open ? 'visible' : 'hidden', transition: reduced ? 'none' : `transform .25s cubic-bezier(.4,0,.2,1), visibility 0s ${open ? '0s' : '.25s'}` }}
    >
      <Flex align="center" justify="space-between" style={{ padding: '8px 8px 0 20px' }}>
        <Typography.Title level={4} style={{ margin: 0 }}>
          Settings
        </Typography.Title>
        <Button type="text" aria-label="Close settings" icon={<CloseIcon />} onClick={onClose} />
      </Flex>
      {/* The panel scrolls as a whole and the tab bar sticks to its top, so the tabs stay in reach on a long tab. */}
      <div style={{ flex: 1, overflow: 'auto', padding: '0 20px 20px' }}>
        {error && <Alert type="error" title={error} style={{ marginBottom: 16 }} />}
        <Tabs
          key={tabs.map((t) => t.key).join()} // a new page remounts the tabs, so the page tab is the open one
          defaultActiveKey={tabs[0]?.key ?? 'general'}
          aria-label="Settings by feature"
          tabBarStyle={{ position: 'sticky', top: 0, zIndex: 1, margin: '0 0 20px', background: token.colorBgElevated }}
          items={[...tabs.map(({ key, label, Tab }) => ({ key, label, children: <Tab mode={mode} onError={setError} /> })), { key: 'general', label: 'General', children: <GeneralTab mode={mode} onMode={onMode} /> }]}
        />
      </div>
    </aside>
  )
}
