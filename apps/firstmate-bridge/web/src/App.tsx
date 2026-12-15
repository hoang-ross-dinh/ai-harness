import { Alert, Layout, Space, Spin, Typography } from 'antd'
import { useEffect, useState } from 'react'
import { DemoPage } from './DemoPage'
import { useNow } from './useNow'
import { CrewMap } from './CrewMap'
import type { Crew } from '../../server/crew/types'
import { useCrew, useCrewStream } from './live'
import { Legend } from './Legend'
import { MessageBox } from './MessageBox'
import { SettingsPage } from './SettingsPage'
import { useSettings } from './settings'
import { viewOf } from './motion'
import { useMotion } from './useMotion'
import { SURFACE, boxRows, presetOf } from './theme'

// Three pages, chosen by the URL hash, so the server needs no route for them.
export const SETTINGS_HASH = '#/settings'
export const DEMO_HASH = '#/demo'
export const isDemoHash = (hash: string) => hash === DEMO_HASH || hash === '#demo' // `#demo` is the short form to type
export type Page = 'live' | 'demo' | 'settings'
export const pageOf = (hash: string): Page => (hash === SETTINGS_HASH ? 'settings' : isDemoHash(hash) ? 'demo' : 'live')
const useHash = () => {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const on = () => setHash(window.location.hash)
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return hash
}

export const App = () => <AppPage hash={useHash()} />

// Pure on the hash, so a test can render any page.
export function AppPage({ hash }: { hash: string }) {
  const page = pageOf(hash)
  // The demo page brings its own header, theme and drawer. The live and Settings pages keep the plain layout.
  if (page === 'demo') return <DemoPage />
  return (
    <Layout style={{ minHeight: '100vh', padding: 24 }}>
      <Space align="baseline" size="large" style={{ justifyContent: 'space-between' }}>
        <Typography.Title level={3}>Bridge</Typography.Title>
        <Space size="middle">
          <Typography.Link href={DEMO_HASH}>Demo crew</Typography.Link>
          <Typography.Link href={page === 'settings' ? '#/' : SETTINGS_HASH}>{page === 'settings' ? 'Back to the crew' : 'Settings'}</Typography.Link>
        </Space>
      </Space>
      {page === 'settings' ? <SettingsPage /> : <LiveCrewPage />}
    </Layout>
  )
}

function LiveCrewPage() {
  useCrewStream()
  const { payload, error, status } = useCrew()
  return (
    <>
      <Typography.Text type="secondary">{status === 'live' ? 'live' : status}</Typography.Text>
      {error && !payload && <Alert type="error" message="The crew could not be loaded." />}
      {!payload && !error && <Spin />}
      <CrewView crew={payload?.crew ?? undefined} />
      {payload && !payload.crew && <Typography.Text type="secondary">No record has been read yet.</Typography.Text>}
    </>
  )
}

// The crew map, the messages box and the legend on the preset surface.
function CrewView({ crew }: { crew: Crew | undefined }) {
  const now = useNow()
  const { time: format, mode, preset: presetName, box, blink, speed, style } = useSettings()
  const preset = presetOf(presetName)
  const collapse = mode === 'collapse'
  const animator = useMotion(crew, collapse, { blink, speed })
  return (
    <div data-preset={presetName} style={SURFACE}>
      {crew && <CrewMap crew={crew} now={now} collapse={collapse} preset={preset} motion={viewOf(animator, preset, style)} />}
      {crew && <MessageBox messages={crew.messages} now={now} format={format} rows={boxRows(box)} preset={preset} />}
      <Legend preset={preset} />
    </div>
  )
}
