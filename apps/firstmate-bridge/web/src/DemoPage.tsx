// The demo page: an invented crew on the Crew Map page. It reads no record and opens no crew stream.
// Settings are the real ones, so a change here reaches every tab.
import { COLLAPSED_BY_DEFAULT } from './demo'
import { CrewScreen } from './CrewScreen'
import type { Mode } from './theme'
import { useDemoCrew } from './useDemo'

export const HOST_LABEL = 'box-demo'

export function DemoPage({ mode }: { mode: Mode }) {
  const crew = useDemoCrew()
  return <CrewScreen crew={crew} demo connection={{ status: 'success', text: 'Demo crew' }} seedFold={() => COLLAPSED_BY_DEFAULT} mode={mode} />
}
