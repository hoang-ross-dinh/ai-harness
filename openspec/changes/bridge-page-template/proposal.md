## Why

The Bridge header holds items that belong to one page: the connection state, the update time, the pause button and the Live/Demo link. A second page, such as a live board, has its own data source and its own state, so these items cannot stay global. The shell also names its only page in code, so each new page needs a change to the shell.

## What Changes

- Page list: one typed list holds every page. Each entry has a key, a label, an icon, a route, a page component and a settings tab. The shell builds the menu, the active page and the Settings tabs from it.
- Header: it keeps the name, the host badge, the theme control and the Settings button. The connection state, the update time, the pause button and the Live/Demo link leave it.
- Page toolbar: the card header of the Crew Map page holds a Live/Demo segmented control, the connection state, the update time and the pause button. On a narrow window these items wrap.
- Demo route: `#/demo` stays and draws the same page in demo mode. The Live/Demo control only changes the route.
- Settings panel: the tab of the open page comes first and General comes last. Tabs of other pages stay hidden.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `bridge-demo-ui`: the shell, header and Settings panel requirements change. The page list and the page toolbar are added.

## Impact

- Changed: the web part and its tests.
- No change to the server, the API, the settings keys, the stored values or the live data path.
- The Live Board page is out of this change.
