## ADDED Requirements

### Requirement: Page list
The web part SHALL hold one list of pages. Each entry SHALL have a key, a label, an icon, a route, a page component and a settings tab. The shell SHALL build the left menu, the open page and the Settings tabs from this list. An entry MAY name a second route that draws the same page in demo mode.

#### Scenario: A page is added
- **WHEN** an entry is added to the list
- **THEN** the shell shows its menu entry, its route and its settings tab with no change to the shell code

#### Scenario: Unknown route
- **WHEN** the hash matches no entry
- **THEN** the first page opens in live mode

#### Scenario: Demo route
- **WHEN** the hash is the demo route of an entry
- **THEN** the shell draws that page in demo mode and marks the same menu entry as selected

### Requirement: Page toolbar
The card header of the Crew Map page SHALL have two rows. Row 1 SHALL show the title and one action group with a Live/Demo segmented control, a pause button and the legend button, all of the same height. Row 2 SHALL show the status group (connection state and time of the last update), the state counters as one group and the Collapse idle/done switch aligned to the right. Each control SHALL have an accessible name and SHALL work from the keyboard. The segmented control SHALL move with the arrow keys. On a narrow window whole groups SHALL wrap to the next line and no item SHALL stand alone.

#### Scenario: Switch to demo
- **WHEN** the person selects Demo
- **THEN** the route becomes the demo route and the page shows the demo crew with invented data

#### Scenario: Switch to live
- **WHEN** the person selects Live on the demo route
- **THEN** the route becomes the live route and the page shows the live crew

#### Scenario: Pause freezes the view
- **WHEN** the person presses the pause button
- **THEN** the crew, the ages and the update time stop changing until the person resumes, and the connection state reads Paused

#### Scenario: Narrow window
- **WHEN** the card is too narrow for row 2 on one line
- **THEN** the status group, the counters and the switch wrap as whole groups

#### Scenario: Demo state
- **WHEN** the demo route is open
- **THEN** the toolbar shows the demo state and the live route shows the real connection state

### Requirement: Crew rows
Each second mate and each worker SHALL be a rounded box with a 1 px border and the panel background. The mate box SHALL take its deck colour as border and an 8 percent tint of it as background. The worker list SHALL sit 28 px inside its mate. Each list SHALL have one 1 px lane, and every box SHALL join the lane with a straight branch. The last box of a list SHALL join it with a rounded corner. The lane SHALL be grey under the firstmate and in the deck colour under a mate. The lane SHALL have no end dot.

#### Scenario: Flight on the lane
- **WHEN** a message flies between a mate and its worker
- **THEN** the dot runs along the lane of that list

#### Scenario: State change
- **WHEN** the state of a mate or worker changes and reduced motion is off
- **THEN** the wash fills the whole rounded box and fades, and the mark pops once

## MODIFIED Requirements

### Requirement: Shell
Every page SHALL draw a left menu of pages and a header. The menu SHALL come from the page list and SHALL mark the open page as selected. The header SHALL show the name, a host badge, a theme control and a Settings button. The header SHALL NOT show the connection state, the update time, a pause button or a Live/Demo link.

#### Scenario: Both routes share the shell
- **WHEN** the demo route or the live route is drawn
- **THEN** both show the same menu, header, Settings panel, legend button and Collapse idle/done switch

### Requirement: Header
The header SHALL show the app name and icon, a host badge, a theme button and a Settings button that opens the Settings panel. Each button SHALL have an accessible name and SHALL work from the keyboard.

#### Scenario: Theme toggle
- **WHEN** the person presses the theme button
- **THEN** the page switches between the light and the dark theme and the browser keeps the choice

#### Scenario: First visit
- **WHEN** the browser has no stored choice
- **THEN** the page follows the system colour preference

### Requirement: Settings panel
The Settings button SHALL open a non-modal panel on the right. The panel SHALL have no mask and SHALL NOT make the page inert. The panel SHALL show the settings tab of the open page first and a General tab last, and SHALL hide the tabs of other pages. The Crew Map tab SHALL have the groups Appearance, Messages, Motion and Refresh. The General tab SHALL hold the page theme. The panel SHALL hold no sample, no legend, no Live/Demo control and no Collapse idle/done control. The Collapse idle/done switch of the crew card header SHALL stay the only control of the stored `mode` setting. Each choice SHALL apply at once and SHALL use the existing stored settings keys.

#### Scenario: Tab order
- **WHEN** a page is open and the panel is open
- **THEN** the tab of that page is first and selected and General is last

#### Scenario: No collapse control
- **WHEN** the panel is open
- **THEN** it shows no Collapse idle/done switch and no Layout group, and the switch on the card header still sets the stored value

#### Scenario: Wide window
- **WHEN** the panel opens on a window wider than 900 px
- **THEN** the main column narrows by the width of the panel and nothing is covered

#### Scenario: Narrow window
- **WHEN** the panel opens on a window 900 px wide or narrower
- **THEN** the panel covers the page

#### Scenario: Close
- **WHEN** the person presses Esc or the close button
- **THEN** the panel closes and the focus returns to the Settings button

#### Scenario: A choice
- **WHEN** the person picks a colour preset
- **THEN** the crew map beside the panel changes at once and the stored value changes
