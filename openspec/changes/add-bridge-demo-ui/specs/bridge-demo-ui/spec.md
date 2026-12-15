## ADDED Requirements

### Requirement: Demo address
The web part SHALL show the demo crew page at the hash `#/demo` and at the short hash `#demo`. The demo page SHALL read no record and open no crew stream.

#### Scenario: Either hash opens the demo
- **WHEN** the page is opened with `#/demo` or with `#demo`
- **THEN** the demo crew page shows

#### Scenario: No crew request
- **WHEN** the demo page is open
- **THEN** it makes no crew request and opens no crew stream

### Requirement: Header
The demo page SHALL show a header with the app name and icon, a host badge, a status, the time of the last update, a pause button, a light/dark theme toggle and a Settings button. Each button SHALL have an accessible name and SHALL work from the keyboard.

#### Scenario: Pause freezes the view
- **WHEN** the person presses the pause button
- **THEN** the crew, the ages and the "Updated" time stop changing until the person resumes

#### Scenario: Theme toggle
- **WHEN** the person presses the theme toggle
- **THEN** the page switches between the light and the dark theme and the browser keeps the choice

#### Scenario: First visit
- **WHEN** the browser has no stored choice
- **THEN** the page follows the system colour preference

### Requirement: Crew map card
The demo page SHALL show a "Crew map" card with one counter for each state (working, waiting, stopped, done, idle). Each counter SHALL count every agent of the crew in that state, whatever the collapse setting hides. The card SHALL hold a "Collapse idle/done" switch that reads and writes the `mode` setting.

#### Scenario: Counters
- **WHEN** the crew holds nine working agents and one stopped agent
- **THEN** the working counter reads 9 and the stopped counter reads 1

#### Scenario: Collapse switch
- **WHEN** the person turns the switch on
- **THEN** idle and finished workers sit behind one `+N idle/done` line for their deck, and `mode` is saved as `collapse`

### Requirement: Tree rows
Each agent SHALL show as two lines: the name and the state word, then a plain-language activity line. The age SHALL show on the right. Workers SHALL hang off a connector line in the identity colour of their second mate. WHEN a state is waiting or stopped, the state word SHALL take the colour of that state.

#### Scenario: Row content
- **WHEN** a worker is stopped
- **THEN** its row shows its name, the word `stopped` in the stopped colour, its last report below, and its age on the right

#### Scenario: Stable height
- **WHEN** an agent has no report
- **THEN** its row keeps the same height as a row with a report

#### Scenario: Close a deck
- **WHEN** the person presses the toggle of a deck
- **THEN** the workers of that deck hide, the toggle reports `aria-expanded` as false, and no setting changes

### Requirement: Messages panel
The demo page SHALL dock a messages panel at the bottom of the window. Each row SHALL show the time, an arrow (down for an instruction, up for a report), the sender and the receiver, and the text. The panel SHALL keep the height of the chosen row count.

#### Scenario: Row count
- **WHEN** the Message rows setting is 3
- **THEN** the panel shows the 3 newest messages

#### Scenario: Fewer messages than rows
- **WHEN** the crew has fewer messages than the chosen rows
- **THEN** the panel keeps the same height

### Requirement: Settings drawer
The Settings button SHALL open a drawer with a control and a line of help for each of these settings: colour preset, time format, message rows, blink time, blink speed, blink style and refresh interval. The drawer SHALL save a change at once through the existing settings call. The drawer SHALL close with its close button and with the Escape key.

#### Scenario: Open and change
- **WHEN** the person opens the drawer and picks a blink speed
- **THEN** the value is saved and the choice shows as selected

#### Scenario: Preset samples
- **WHEN** the drawer lists the colour presets
- **THEN** each preset shows its working, waiting, stopped, instruction and report marks in its own colours for the current theme

### Requirement: Light and dark theme
The page SHALL draw every colour of a preset readable on its surface. In the light theme each hue SHALL have a contrast ratio of at least 4.5 against white. A preset whose hues are gray SHALL stay gray.

#### Scenario: Light theme contrast
- **WHEN** the light theme is on
- **THEN** every hue and identity colour of every preset has a contrast ratio of at least 4.5 against white

### Requirement: Synthetic demo data
The demo crew SHALL use invented names and texts only. At the end of its scenario the crew SHALL show every state at least once, and its messages SHALL include both instructions and reports. An activity line SHALL hold no raw correlation id, no bracket tag and no `key=` token.

#### Scenario: Every state shows
- **WHEN** the scenario has ended
- **THEN** the counters for working, waiting, stopped, done and idle are each above zero
