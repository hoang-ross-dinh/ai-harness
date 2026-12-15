// The demo page: an invented crew on the shell of Bridge. It reads no record and opens no crew stream.
// Settings are the real ones, so a change here reaches every tab.
import { COLLAPSED_BY_DEFAULT } from './demo'
import { CrewScreen } from './CrewScreen'
import { useDemoCrew } from './useDemo'

export const HOST_LABEL = 'box-demo'

export function DemoPage({ settingsOpen }: { settingsOpen?: boolean }) {
  const crew = useDemoCrew()
  return <CrewScreen crew={crew} host={HOST_LABEL} connection={{ status: 'success', text: 'Demo crew' }} other={{ href: '#/', label: 'Live crew' }} seedFold={() => COLLAPSED_BY_DEFAULT} settingsOpen={settingsOpen} />
}
