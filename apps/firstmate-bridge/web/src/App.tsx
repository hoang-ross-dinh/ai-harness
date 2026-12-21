import { ConfigProvider } from 'antd'
import { useEffect, useState } from 'react'
import { HOST_LABEL } from './DemoPage'
import { useHostLabel } from './live'
import { PAGES } from './pages'
import { SETTINGS_HASH } from './routes'
import { Shell, type PageDef } from './Shell'
import { themeFor } from './theme'
import { useMode } from './useMode'

const useHash = () => {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const on = () => setHash(window.location.hash)
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return hash
}

// `#demo` is the short form of `#/demo`, to type by hand. `#/settings` and any unknown hash draw the first page live,
// and `#/settings` also opens the panel.
const short = (hash?: string) => hash?.replace('#/', '#')
// A hash below a page route, such as `#/tasks/<key>`, draws that page. The prefix match comes second, because `#/` is the start
// of every hash.
export function routeOf(pages: readonly PageDef[], hash: string) {
  const page = pages.find((p) => p.hash === hash || p.demoHash === hash || short(p.demoHash) === hash) ?? pages.find((p) => p.hash !== '#/' && hash.startsWith(p.hash + '/')) ?? pages[0]!
  return { page, demo: page.demoHash !== undefined && (page.demoHash === hash || short(page.demoHash) === hash) }
}

export const App = () => <AppPage hash={useHash()} />

// Pure on the hash and the page list, so a test can render any page and a list with a second page.
export function AppPage({ hash, pages = PAGES }: { hash: string; pages?: readonly PageDef[] }) {
  const [mode, setMode] = useMode()
  const host = useHostLabel()
  const { page, demo } = routeOf(pages, hash)
  return (
    <ConfigProvider theme={themeFor(mode)}>
      <Shell pages={pages} pageKey={page.key} host={demo ? HOST_LABEL : host} mode={mode} onMode={setMode} settingsOpen={hash === SETTINGS_HASH}>
        <page.Page demo={demo} mode={mode} hash={hash} />
      </Shell>
    </ConfigProvider>
  )
}
