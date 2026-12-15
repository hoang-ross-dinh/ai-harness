import { Alert, Spin, Typography } from 'antd'
import { useEffect, useState } from 'react'
import { CrewScreen } from './CrewScreen'
import { DemoPage } from './DemoPage'
import type { StreamStatus } from './live'
import { useCrew, useCrewStream, useHostLabel } from './live'
import type { Connection } from './Shell'
import { quietDecks } from './view'

// Two pages, chosen by the URL hash, so the server needs no route for them. `#/settings` opens the Settings panel over the live page.
export const SETTINGS_HASH = '#/settings'
export const DEMO_HASH = '#/demo'
export const isDemoHash = (hash: string) => hash === DEMO_HASH || hash === '#demo' // `#demo` is the short form to type
export type Page = 'live' | 'demo'
export const pageOf = (hash: string): Page => (isDemoHash(hash) ? 'demo' : 'live')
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

// Pure on the hash, so a test can render any page. Both pages draw the same shell, panel, legend and fold.
export function AppPage({ hash }: { hash: string }) {
  const settingsOpen = hash === SETTINGS_HASH
  return pageOf(hash) === 'demo' ? <DemoPage settingsOpen={settingsOpen} /> : <LiveCrewPage settingsOpen={settingsOpen} />
}

export const CONNECTIONS: Record<StreamStatus, Connection> = {
  live: { status: 'success', text: 'Connected' },
  connecting: { status: 'processing', text: 'Connecting' },
  reconnecting: { status: 'warning', text: 'Reconnecting' },
}

function LiveCrewPage({ settingsOpen }: { settingsOpen: boolean }) {
  useCrewStream()
  const { payload, error, status } = useCrew()
  const host = useHostLabel()
  const empty = error && !payload ? <Alert type="error" title="The crew could not be loaded." /> : !payload ? <Spin /> : <Typography.Text type="secondary">No record has been read yet.</Typography.Text>
  return <CrewScreen crew={payload?.crew ?? undefined} host={host} connection={CONNECTIONS[status]} other={{ href: '#/demo', label: 'Demo crew' }} seedFold={quietDecks} empty={empty} settingsOpen={settingsOpen} />
}
