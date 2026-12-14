import { Alert, Layout, Space, Spin, Switch, Typography } from 'antd'
import { useEffect, useState } from 'react'
import { CrewMap } from './CrewMap'
import { useCrew } from './live'
import { MessageBox } from './MessageBox'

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

export function App() {
  const { payload, error, status } = useCrew()
  const now = useNow()
  // Fixed default until the settings come in a later phase.
  const [collapse, setCollapse] = useState(false)
  return (
    <Layout style={{ minHeight: '100vh', padding: 24 }}>
      <Space align="baseline" style={{ justifyContent: 'space-between' }}>
        <Typography.Title level={3}>Bridge</Typography.Title>
        <Space>
          <Typography.Text type="secondary">{status === 'live' ? 'live' : status}</Typography.Text>
          <Switch checked={collapse} onChange={setCollapse} checkedChildren="collapse" unCheckedChildren="collapse" />
        </Space>
      </Space>
      {error && !payload && <Alert type="error" message="The crew could not be loaded." />}
      {!payload && !error && <Spin />}
      {payload?.crew && <CrewMap crew={payload.crew} now={now} collapse={collapse} />}
      {payload?.crew && <MessageBox messages={payload.crew.messages} now={now} />}
      {payload && !payload.crew && <Typography.Text type="secondary">No record has been read yet.</Typography.Text>}
    </Layout>
  )
}
