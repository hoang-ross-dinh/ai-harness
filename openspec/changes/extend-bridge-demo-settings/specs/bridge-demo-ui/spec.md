## MODIFIED Requirements

### Requirement: Settings drawer
The Settings button SHALL open a drawer that scrolls and offers a control and a line of help for every stored setting: colour preset, time format, message rows, blink time, blink speed, blink style, refresh interval and layout. The controls SHALL sit in groups, each under a header: Appearance, Messages, Motion, Refresh and Layout. After the groups the drawer SHALL show a Sample section and a Legend section, each under a header. The drawer SHALL save a change at once through the existing settings call and SHALL keep the stored values unchanged. The drawer SHALL close with its close button and with the Escape key.

#### Scenario: Every group shows
- **WHEN** the person opens the drawer and scrolls to the end
- **THEN** the headers Appearance, Messages, Motion, Refresh, Layout, Sample and Legend each show, in that order, with every control under its group

#### Scenario: Open and change
- **WHEN** the person opens the drawer and picks a blink speed
- **THEN** the value is saved and the choice shows as selected

#### Scenario: Preset samples
- **WHEN** the drawer lists the colour presets
- **THEN** each preset shows its working, waiting, stopped, instruction and report marks in its own colours for the current theme

#### Scenario: Layout and the card switch
- **WHEN** the person picks a layout in the drawer
- **THEN** the stored `mode` value changes and the "Collapse idle/done" switch on the crew card shows the same state, and the other way round

#### Scenario: No new stored value
- **WHEN** the drawer saves any control
- **THEN** the saved value is one of the choices that the server already lists for that setting

## ADDED Requirements

### Requirement: Settings sample
The Settings drawer SHALL show a sample of four lines: a firstmate, a second mate, a worker and one message line, on invented names. The sample SHALL use the chosen colour preset and the chosen time format. WHILE the blink time is not `off` and the person does not prefer reduced motion, the name of the second mate SHALL blink for the blink time with the chosen speed and style, rest, and start again.

#### Scenario: Sample follows the preset
- **WHEN** the person picks the monochrome preset
- **THEN** the sample marks take the monochrome colours and its title names the preset, the blink and the style

#### Scenario: Blink steps
- **WHEN** the blink time is 2 s and the speed is 500 ms
- **THEN** the name is in its blink look from 0 to 500 ms, normal from 500 to 1000 ms, in its look again from 1000 to 1500 ms, and normal until the sample starts again

#### Scenario: Blink off
- **WHEN** the blink time is `off`
- **THEN** the name never takes the blink look

#### Scenario: Time format
- **WHEN** the person picks `clock`
- **THEN** the time of the message line reads as a clock time, and under `dynamic` or `relative` it reads as a relative age

### Requirement: Legend of every symbol
The Settings drawer SHALL list every symbol of the Quarterdeck legend with its meaning: the firstmate mark, the five state marks, the instruction and report arrows, the fading trail of an instruction and of a report moving along the lane, the second mate junction, the lane and the name colour of a deck. The marks SHALL take the colours of the chosen preset. The live page legend SHALL list the same symbols.

#### Scenario: Thirteen rows
- **WHEN** the person scrolls to the Legend section
- **THEN** it shows 13 rows, one for each symbol

#### Scenario: Preset colours
- **WHEN** the person picks another colour preset
- **THEN** the marks of the legend take the colours of that preset

### Requirement: Collapsible second mate
Each second mate SHALL have a toggle that collapses and expands it. WHEN a second mate is collapsed, its row SHALL hide its workers and show one stats line under its name. The stats line SHALL give the number of its workers, then a count and the mark of each state that has a worker, in the order working, waiting, stopped, done, idle, and SHALL count every worker. A state with no worker SHALL NOT show. The line SHALL read `1 worker` for one worker and `<n> workers` otherwise.

#### Scenario: Stats line
- **WHEN** a second mate has 6 workers, 3 working, 1 stopped and 2 done, and it is collapsed
- **THEN** its row shows `6 workers: 3 working, 1 stopped, 2 done` with the mark of each state, and no waiting or idle count

#### Scenario: Idle and done workers count
- **WHEN** the "Collapse idle/done" switch is on and a collapsed second mate has idle workers
- **THEN** the stats line still counts them

#### Scenario: One worker
- **WHEN** a collapsed second mate has one worker that is working
- **THEN** its row shows `1 worker: 1 working`

#### Scenario: Demo start
- **WHEN** the demo page opens
- **THEN** one demo second mate is collapsed to its stats line and the others are expanded

### Requirement: Collapse control and state
The toggle of a second mate SHALL be a button that works with Enter and Space and reports `aria-expanded`. The collapse state of a second mate SHALL stay when the "Collapse idle/done" switch changes and when the crew refreshes. The collapse state SHALL NOT be a stored setting.

#### Scenario: Keyboard
- **WHEN** the toggle has the focus and the person presses Enter or Space
- **THEN** the second mate expands or collapses and `aria-expanded` follows

#### Scenario: State stays
- **WHEN** a second mate is collapsed and the person changes the "Collapse idle/done" switch or the crew refreshes
- **THEN** the second mate stays collapsed and the other second mates keep their state
