// The page list: the one place that says which pages Bridge has. The shell builds the menu, the routes and the settings tabs from it,
// so a new page is one entry here and no change to the shell.
import { CrewIcon, TasksIcon } from './icons'
import { DemoPage } from './DemoPage'
import { LiveCrewPage } from './LivePage'
import { CREW_HASH, DEMO_HASH, TASKS_HASH } from './routes'
import { CrewSettingsTab } from './SettingsPanel'
import type { PageDef, PageProps } from './Shell'
import { TasksPage } from './TasksPage'
import { TasksSettingsTab } from './TasksSettingsTab'

// The demo route is this same page in demo mode, not a second page.
const CrewMapPage = ({ demo, mode }: PageProps) => (demo ? <DemoPage mode={mode} /> : <LiveCrewPage mode={mode} />)

export const PAGES: readonly PageDef[] = [
  { key: 'crew', label: 'Crew Map', icon: <CrewIcon />, hash: CREW_HASH, demoHash: DEMO_HASH, Page: CrewMapPage, SettingsTab: CrewSettingsTab },
  { key: 'tasks', label: 'Tasks', icon: <TasksIcon />, hash: TASKS_HASH, Page: ({ hash }) => <TasksPage hash={hash} />, SettingsTab: TasksSettingsTab },
]
