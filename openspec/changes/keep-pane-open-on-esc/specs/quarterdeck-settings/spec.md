## ADDED Requirements

### Requirement: Esc on the settings and legend panes
The settings pane and the legend pane SHALL open with the focus and SHALL close on Esc, because they hold the keyboard and the Esc is meant for them. WHEN the captain presses Esc in the settings pane, the mod SHALL close it and change nothing. WHEN the captain presses Esc in the legend pane, the mod SHALL close the legend and open the settings pane again, as the legend requirement says. The live pane and the demo pane SHALL NOT close on Esc.

#### Scenario: Esc in the settings pane
- **WHEN** the settings pane is open and the captain presses Esc
- **THEN** the settings pane closes and the store is unchanged

#### Scenario: Esc in the legend pane
- **WHEN** the legend pane is open and the captain presses Esc
- **THEN** the legend closes and the settings pane is open again with the ring on `Legend…`
