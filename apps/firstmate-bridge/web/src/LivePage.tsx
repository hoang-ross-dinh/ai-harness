// The live Crew Map page: the crew stream feeds the same screen as the demo page.
import { Alert, Spin, Typography } from 'antd'
import { CrewScreen } from './CrewScreen'
import type { StreamStatus } from './live'
import { useCrew, useCrewStream } from './live'
import type { Connection } from './PageToolbar'
import type { Mode } from './theme'
import { quietDecks } from './view'

export const CONNECTIONS: Record<StreamStatus, Connection> = {
  live: { status: 'success', text: 'Connected' },
  connecting: { status: 'processing', text: 'Connecting' },
  reconnecting: { status: 'warning', text: 'Reconnecting' },
}

export function LiveCrewPage({ mode }: { mode: Mode }) {
  useCrewStream()
  const { payload, error, status } = useCrew()
  const empty = error && !payload ? <Alert type="error" title="The crew could not be loaded." /> : !payload ? <Spin /> : <Typography.Text type="secondary">No record has been read yet.</Typography.Text>
  return <CrewScreen crew={payload?.crew ?? undefined} demo={false} connection={CONNECTIONS[status]} seedFold={quietDecks} empty={empty} mode={mode} />
}
