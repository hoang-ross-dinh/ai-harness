import { Alert, Layout, Space, Spin, Typography } from 'antd'
import { useEffect, useState } from 'react'
import { CrewMap } from './CrewMap'
import { useCrew } from './live'
import { Legend } from './Legend'
import { MessageBox } from './MessageBox'
import { SettingsPage } from './SettingsPage'
import { useSettings } from './settings'
import { viewOf } from './motion'
import { useMotion } from './useMotion'
import { SURFACE, boxRows, presetOf } from './theme'

// The age text advances on this tick, like the Quarterdeck pane does at each refresh.
const TICK_MS = 2000
export const useNow = () => {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(t)
  }, [])
  return now
}

// Two pages, chosen by the URL hash, so the server needs no route for the Settings page.
export const SETTINGS_HASH = '#/settings'
const useHash = () => {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const on = () => setHash(window.location.hash)
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return hash
}

export function App() {
  const onSettings = useHash() === SETTINGS_HASH
  return (
    <Layout style={{ minHeight: '100vh', padding: 24 }}>
      <Space align="baseline" style={{ justifyContent: 'space-between' }}>
        <Typography.Title level={3}>Bridge</Typography.Title>
        <Typography.Link href={onSettings ? '#/' : SETTINGS_HASH}>{onSettings ? 'Back to the crew' : 'Settings'}</Typography.Link>
      </Space>
      {onSettings ? <SettingsPage /> : <CrewPage />}
    </Layout>
  )
}

function CrewPage() {
  const { payload, error, status } = useCrew()
  const now = useNow()
  const { time: format, mode, preset: presetName, box, blink, speed, style } = useSettings()
  const preset = presetOf(presetName)
  const collapse = mode === 'collapse'
  const animator = useMotion(payload?.crew ?? undefined, collapse, { blink, speed })
  return (
    <>
      <Typography.Text type="secondary">{status === 'live' ? 'live' : status}</Typography.Text>
      {error && !payload && <Alert type="error" message="The crew could not be loaded." />}
      {!payload && !error && <Spin />}
      <div data-preset={presetName} style={SURFACE}>
        {payload?.crew && <CrewMap crew={payload.crew} now={now} collapse={collapse} preset={preset} motion={viewOf(animator, preset, style)} />}
        {payload?.crew && <MessageBox messages={payload.crew.messages} now={now} format={format} rows={boxRows(box)} preset={preset} />}
        <Legend preset={preset} />
      </div>
      {payload && !payload.crew && <Typography.Text type="secondary">No record has been read yet.</Typography.Text>}
    </>
  )
}
