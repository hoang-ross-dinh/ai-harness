## ADDED Requirements

### Requirement: Shell
Every crew page SHALL draw a left menu of pages and a header. The menu SHALL list Crew Map as the selected entry. The header SHALL show the name, a host badge, the connection state, the update time, a pause button, a theme button and a Settings button.

#### Scenario: Both routes share the shell
- **WHEN** the demo route or the live route is drawn
- **THEN** both show the same menu, header, Settings panel, legend button and Collapse idle/done switch

### Requirement: Legend popover
The crew map card header SHALL have a button that opens a popover with the full legend. The button SHALL report its state with `aria-expanded`. Each state mark SHALL have a short tooltip.

#### Scenario: Open and close
- **WHEN** the person presses the button with the pointer, Enter or Space
- **THEN** the popover opens and `aria-expanded` is true

#### Scenario: Esc order
- **WHEN** the legend and the panel are open and the person presses Esc
- **THEN** the legend closes and the panel stays open

#### Scenario: Tooltip
- **WHEN** the person rests the pointer on the waiting mark
- **THEN** a tooltip reads "waits for you"

### Requirement: Second mate fold
Each second mate SHALL have a button that folds and opens its workers. The button SHALL report its state with `aria-expanded` and SHALL work with Enter and Space. A folded mate SHALL show one stats line with the count of its workers and the count of each state that has a worker.

#### Scenario: Stats line
- **WHEN** a mate with five workers is folded and three work, one is done and one is idle
- **THEN** the line reads "5 workers: working 3, done 1, idle 1" with the state marks and no zero state

#### Scenario: One worker
- **WHEN** a folded mate has one worker
- **THEN** the line reads "1 worker"

#### Scenario: Message into a folded mate
- **WHEN** a new message goes to a folded mate or one of its workers
- **THEN** the mate opens, unless the person folded it by hand

## RENAMED Requirements
- FROM: `### Requirement: Settings drawer`
- TO: `### Requirement: Settings panel`

## MODIFIED Requirements

### Requirement: Header
The header SHALL show the app name and icon, a host badge, the connection state, the time of the last update, a pause button, a theme button and a Settings button that opens the Settings panel. Each button SHALL have an accessible name and SHALL work from the keyboard.

#### Scenario: Pause freezes the view
- **WHEN** the person presses the pause button
- **THEN** the crew, the ages and the update time stop changing until the person resumes, and the connection state reads Paused

#### Scenario: Theme toggle
- **WHEN** the person presses the theme button
- **THEN** the page switches between the light and the dark theme and the browser keeps the choice

#### Scenario: First visit
- **WHEN** the browser has no stored choice
- **THEN** the page follows the system colour preference

### Requirement: Crew map card
The crew page SHALL show a "Crew map" card with one counter for each state (working, waiting, stopped, done, idle). Each counter SHALL count every agent of the crew in that state, whatever the collapse setting hides. The card header SHALL hold a "Collapse idle/done" switch that reads and writes the `mode` setting, and the legend button.

#### Scenario: Counters
- **WHEN** the collapse switch hides idle workers
- **THEN** the counters still count them

### Requirement: Settings panel
The Settings button SHALL open a non-modal panel on the right. This requirement replaces the Settings drawer. The panel SHALL have no mask and SHALL NOT make the page inert. The panel SHALL have a Crew Map tab and a General tab. The Crew Map tab SHALL have the groups Appearance, Messages, Motion, Refresh and Layout. The General tab SHALL hold the page theme. The panel SHALL hold no sample and no legend. Each choice SHALL apply at once and SHALL use the existing stored settings keys.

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

