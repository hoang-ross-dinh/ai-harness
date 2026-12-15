## ADDED Requirements

### Requirement: Colour presets
The page SHALL colour the crew with the preset that the stored `preset` setting names: `default`, `high-contrast`, `colour-blind` or `monochrome`. A preset SHALL give one colour to each of seven roles: the states `working`, `idle`, `waiting` and `stopped`, the message directions `down` and `up`, and the lane. A preset SHALL change colours only and SHALL NOT change a glyph. The `default` preset SHALL use the colours of the default preset of the Quarterdeck pane. The `monochrome` preset SHALL use grays and white only. The `colour-blind` preset SHALL keep the roles apart for red-green and blue-yellow colour blindness. A preset SHALL colour the state marks, the direction arrows of the messages and the legend. The `finished` state SHALL take the colour of `idle`. WHEN the stored name is not a listed preset, the page SHALL use the `default` preset. The page SHALL draw the crew on a dark surface in every preset.

#### Scenario: Marks follow the preset
- **WHEN** the `preset` setting changes from `default` to `high-contrast`
- **THEN** each state mark of the map takes the colour of its role in `high-contrast`, and the glyphs stay the same

#### Scenario: Arrows and legend
- **WHEN** a preset is in force
- **THEN** the message arrows and the legend entries use the colours of the roles `down` and `up` of that preset

#### Scenario: Monochrome
- **WHEN** the preset is `monochrome`
- **THEN** every colour of the crew is a gray or white and no second mate has an identity colour

#### Scenario: Unknown name
- **WHEN** the stored `preset` value is not one of the four names
- **THEN** the page uses the `default` preset

### Requirement: Second-mate identity colours
WHERE the preset has identity colours, the page SHALL give each second mate one identity colour in deck order, and SHALL repeat the list from its start when there are more decks than colours. The identity colour SHALL colour the name of the second mate and the line that joins its workers. WHERE the preset has no identity colours, the second mate SHALL keep the plain colours.

#### Scenario: More decks than colours
- **WHEN** a preset has five identity colours and the crew has six decks
- **THEN** the sixth deck takes the first identity colour

#### Scenario: No identity colours
- **WHEN** the preset is `monochrome`
- **THEN** the second-mate names and the worker lines use the plain colours

### Requirement: Message rows
The messages box SHALL show as many rows as the stored `box` setting names, which is one of `3`, `4`, `5`, `6`, `8`, `10`, `12` and `15`. The box SHALL show fewer rows WHEN the payload holds fewer messages.

#### Scenario: Box choice
- **WHEN** the `box` setting is `8` and the payload holds 12 messages
- **THEN** the box shows the 8 newest

#### Scenario: Fewer messages
- **WHEN** the `box` setting is `15` and the payload holds 4 messages
- **THEN** the box shows 4 rows

### Requirement: Flight of a message
WHEN a new crew holds a message whose id the last crew did not hold, and the message is less than 30 seconds old, the map SHALL show one flight for it. A flight SHALL be a dot with a fading trail of three cells that moves one row of the lane for each frame, from the sender to the receiver along the rows of the map, one hop at a time. The frame rate SHALL be about 12 frames a second. The map SHALL show one flight for each hop and direction and at most 6 flights at once, and the newest SHALL win. The first crew that the page holds SHALL make no flight. IF an end of the hop is not a row of the map, THEN the message SHALL make no flight. A flight that starts after another flight into its sender SHALL begin on the frame after that flight arrives. WHEN the rows of the map change, a running flight SHALL follow its hop, and a flight whose hop is no longer drawn SHALL end. The dot and the trail SHALL take the colour of the direction of the message. The page SHALL run the frame timer only while a flight or a blink is left.

#### Scenario: New message
- **WHEN** a crew arrives with one message that the last crew did not hold, and the message is 5 seconds old
- **THEN** the map shows one flight from its sender to its receiver

#### Scenario: First crew
- **WHEN** the page holds its first crew with messages in it
- **THEN** the map shows no flight

#### Scenario: Old message
- **WHEN** a new message is 30 seconds old or more
- **THEN** it makes no flight

#### Scenario: Burst
- **WHEN** a crew arrives with ten new messages on ten different hops
- **THEN** the map shows 6 flights, those of the 6 newest messages

#### Scenario: Relay
- **WHEN** a report goes up from a worker to its second mate and on to the firstmate
- **THEN** the second flight begins on the frame after the first flight arrives

#### Scenario: Collapsed worker
- **WHEN** the receiver is a worker that the collapse rule hides
- **THEN** the message makes no flight

#### Scenario: Timer rests
- **WHEN** no flight and no blink is left
- **THEN** the page runs no frame timer

### Requirement: Blink of the receiver
WHEN a flight arrives at its receiver, the name of the receiver SHALL blink for the time that the stored `blink` setting names: `off`, `1s`, `2s`, `3s` or `5s`. The setting `off` SHALL give no blink. The blink SHALL alternate on and off in steps of the length that the stored `speed` setting names: `250`, `500` or `1000` milliseconds. The blink SHALL begin in the on phase. The phase SHALL follow the elapsed time, so that a late frame does not shift it. The look of the blink SHALL follow the stored `style` setting: `reverse` swaps the colours of the name and its background, `pulse` colours the name with the colour of the direction of the message, `bold` makes the name bold and underlined, and `dim` lowers its opacity. WHERE the preset is `monochrome`, the style `pulse` SHALL show as `bold`. WHEN the `blink` or the `speed` setting changes, the blinks that run SHALL end.

#### Scenario: Blink starts
- **WHEN** a flight arrives and the `blink` setting is `2s`
- **THEN** the receiver name is in its on phase at once and ends its blink after 2 seconds

#### Scenario: Steps
- **WHEN** the `speed` setting is `500` and a blink runs
- **THEN** the name is on for 500 ms, off for 500 ms and so on

#### Scenario: Blink off
- **WHEN** the `blink` setting is `off` and a flight arrives
- **THEN** the receiver name does not blink

#### Scenario: Pulse in monochrome
- **WHEN** the style is `pulse` and the preset is `monochrome`
- **THEN** the blink shows as bold and underlined

#### Scenario: Setting changes
- **WHEN** the `speed` setting changes while a blink runs
- **THEN** that blink ends

### Requirement: Reduced motion
WHEN the browser asks for reduced motion, the page SHALL show no flight and no blink. The page SHALL stop the flights and blinks that run WHEN the preference turns on, and SHALL follow a change of the preference while the page is open. WHERE the browser cannot tell the preference, the page SHALL treat it as off.

#### Scenario: Preference on
- **WHEN** the browser asks for reduced motion and a new message arrives
- **THEN** the map shows no flight and no blink

#### Scenario: Preference turns on
- **WHEN** a flight runs and the preference then turns on
- **THEN** the flight and the blinks stop

### Requirement: Demo crew
The page SHALL offer a demo page at the URL hash `#/demo`, with a link between it and the live crew page. The demo page SHALL show an invented crew of a firstmate, three second mates and their workers, and SHALL say that the crew is invented and that no record is read. The demo SHALL play a scenario of 64 seconds from the time the page opens: instructions go down, workers report up, one agent asks and is answered, one worker stops and restarts, and a quiet deck wakes. After 64 seconds the records SHALL stay as they are. The demo SHALL build its crew with the same crew model as the live page, from raw records in the formats that the model reads. The demo page SHALL read no firstmate record, SHALL make no crew request and SHALL open no crew stream. The names and texts of the demo SHALL be invented. The demo SHALL apply the same appearance settings as the live page, so that its messages make flights and blinks.

#### Scenario: Demo page
- **WHEN** a user opens `#/demo`
- **THEN** the page shows the invented crew and says that it is a demo

#### Scenario: Scenario plays
- **WHEN** the demo runs for 30 seconds
- **THEN** some agents have asked, been answered, stopped or finished, and the messages box holds the messages of the scenario, newest first

#### Scenario: No network for crew data
- **WHEN** the demo page is open
- **THEN** the page has made no `GET /api/crew` request and has opened no crew stream

#### Scenario: Live page starts the stream
- **WHEN** a user opens the live crew page
- **THEN** the crew stream opens at that time and not before
