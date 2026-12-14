// The Settings page: one row for each setting, each with its choices. A change is saved at once and the server pushes it to every tab.
import { useQueryClient } from '@tanstack/react-query'
import { Alert, Segmented, Space, Typography } from 'antd'
import { useState } from 'react'
import { CHOICES, KEYS, type SettingKey, type Settings } from '../../server/settings/choices'
import { saveSettings, useSettings } from './settings'

export const ROWS: Record<SettingKey, { label: string; hint: string; show?: (v: string) => string }> = {
  preset: { label: 'Colour preset', hint: 'Colours of the marks, flights and lanes. monochrome uses grays only.' },
  time: { label: 'Time', hint: 'The time text of a message. dynamic is relative under 3 hours, then the clock.' },
  box: { label: 'Message rows', hint: 'How many messages the box shows.' },
  blink: { label: 'Blink time', hint: 'How long a receiver blinks when a message arrives. off turns it off.' },
  speed: { label: 'Blink speed', hint: 'The length of one blink step.', show: (v) => v + ' ms' },
  style: { label: 'Blink style', hint: 'How the name looks while the blink is on.' },
  refresh: { label: 'Refresh', hint: 'How often the server reads the firstmate records while a tab is open.' },
  mode: { label: 'Layout', hint: 'collapse shows quiet decks on one line. cap shows two workers for each deck.' },
}

export interface SettingsFormProps {
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
}

// Pure on its props, so a test can render it with fixed settings.
export function SettingsForm({ settings, onChange }: SettingsFormProps) {
  return (
    <div>
      {KEYS.map((key) => (
        <div key={key} data-setting={key} style={{ marginBottom: 16 }}>
          <Typography.Text strong>{ROWS[key].label}</Typography.Text>
          <div>
            <Segmented
              options={CHOICES[key].map((v) => ({ value: v, label: ROWS[key].show?.(v) ?? v }))}
              value={settings[key]}
              onChange={(v) => onChange({ [key]: v } as Partial<Settings>)}
            />
          </div>
          <Typography.Text type="secondary">{ROWS[key].hint}</Typography.Text>
        </div>
      ))}
    </div>
  )
}

export function SettingsPage() {
  const qc = useQueryClient()
  const settings = useSettings()
  const [error, setError] = useState<string>()
  const change = (patch: Partial<Settings>) => {
    setError(undefined)
    saveSettings(qc, patch).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }
  return (
    <Space orientation="vertical" style={{ width: '100%' }}>
      <Typography.Title level={4}>Settings</Typography.Title>
      {error && <Alert type="error" message={error} />}
      <SettingsForm settings={settings} onChange={change} />
    </Space>
  )
}
