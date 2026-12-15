## Decisions

### One page list
A single typed list is the only place that names pages. The shell reads it for the menu, the route lookup and the tabs of the Settings panel. The list lives outside the shell module, and the shell takes it as a prop. A page entry therefore needs no change to the shell. A test adds a second page to the list and checks that the menu entry and the tab appear.

### Demo is a mode of a page
An entry may name a second route that draws the same page in demo mode. The page component receives a flag for it. The demo route is not a second entry, so the menu keeps one entry for the page. The Live/Demo control moves between the two routes and does nothing else.

### Page items live in the page
The toolbar sits in the card header of the page, because the connection, the update time and the pause state belong to the data source of that page. The card header has two rows. Row 1 holds the title on the left and one action group on the right: the Live/Demo control, the pause button and the legend button, all 32 px high. Row 2 holds the status group (connection state and update time), the state counters as one group and the Collapse idle/done switch on the right. Whole groups wrap on a narrow window, so no item stands alone. The header stays global. The shell lays out the scrolling page and the fixed dock, and the page fills both.

### Settings tabs come from the list
The panel gets the tab of the open page and appends General. The panel remounts its tabs when the open page changes, so the page tab is the open one. The shell stays mounted across routes, so a later `#/settings` must open the panel again.

### Host badge
The badge shows the label from the local config on the live route and a fixed demo label on the demo route, as before.

### Crew rows as boxes
Each second mate and each worker is a rounded box (10 px radius, 1 px border, panel background). The mate box has its deck colour as border and an 8 percent tint of it. The worker box stays neutral. The worker list sits 28 px inside its mate. One 1 px lane runs down each list. A straight branch joins the lane to every box, and the last box of a list ends the lane with a rounded corner. The lane is grey under the firstmate and in the deck colour under a mate. The lane has no end dot and no light-up. The flight paths read the lane elements, so the dots still follow the lane.

### State change wash
A changed state washes the whole rounded box with an inset shadow that follows the radius, and the plain firstmate row with its background. The mark pops once. Reduced motion shows neither.

## Risks

- The click and keyboard paths of the segmented control are checked in a browser by hand. The unit tests check the markup and the handler.
