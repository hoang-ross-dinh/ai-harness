## MODIFIED Requirements

### Requirement: Flight of a message
WHEN a new crew holds a message whose id the last crew did not hold, and the message is less than 30 seconds old, the map SHALL show one flight for it. A flight SHALL be four glyphs, a head and a trail of three, on a layer above the map. The flight SHALL move as one continuous motion in pixels from the mark of the sender sideways to the lane, along the lane, then sideways to the mark of the receiver. The duration SHALL be the length of the path divided by 0.28 pixels for each millisecond, no less than 450 and no more than 1200 milliseconds, and the motion SHALL ease in and out. The four glyphs SHALL start 70 milliseconds apart, and their opacities SHALL be 1, 0.75, 0.5 and 0.3 from the head to the end of the trail. The glyphs SHALL take the colour of the direction of the message. A flight SHALL NOT move the text of a row. The layer SHALL be hidden from assistive technology and SHALL ignore the pointer, and a glyph SHALL have no box, background or shadow. The map SHALL show one flight for each hop and direction and at most 6 flights at once, and the newest SHALL win. The first crew that the page holds SHALL make no flight. IF an end of the hop is not a row of the map, THEN the message SHALL make no flight and its receiver SHALL blink at once. A flight that starts after another flight into its sender SHALL begin when that flight arrives. A flight SHALL arrive when its head reaches the receiver. WHEN the rows of the map change or the map changes size, the running flights SHALL end, no glyph SHALL stay on the page, and a flight that ends this way SHALL NOT blink its receiver. The page SHALL run a timer only while a blink is left.

#### Scenario: New message
- **WHEN** a crew arrives with one message that the last crew did not hold, and the message is 5 seconds old
- **THEN** the map shows one flight from its sender to its receiver

#### Scenario: Smooth move
- **WHEN** a flight runs
- **THEN** the head is at a new position at every frame of the browser, along a path of three straight segments, and not on one text row after the other

#### Scenario: Short hop
- **WHEN** the path of a flight is 100 pixels long
- **THEN** the flight lasts 450 milliseconds

#### Scenario: Middle hop
- **WHEN** the path of a flight is 280 pixels long
- **THEN** the flight lasts 1000 milliseconds

#### Scenario: Long hop
- **WHEN** the path of a flight is 1000 pixels long
- **THEN** the flight lasts 1200 milliseconds

#### Scenario: Trail
- **WHEN** a flight starts
- **THEN** its four glyphs start 70 milliseconds apart with the opacities 1, 0.75, 0.5 and 0.3, and each glyph is removed from the page when its motion ends

#### Scenario: First crew
- **WHEN** the page holds its first crew with messages in it
- **THEN** the map shows no flight

#### Scenario: Old message
- **WHEN** a new message is 30 seconds old or more
- **THEN** it makes no flight and no blink

#### Scenario: Burst
- **WHEN** a crew arrives with ten new messages on ten different hops
- **THEN** the map shows 6 flights, those of the 6 newest messages

#### Scenario: Relay
- **WHEN** a report goes up from a worker to its second mate and on to the firstmate
- **THEN** the second flight begins when the first flight arrives, and not before

#### Scenario: Hop that is not drawn
- **WHEN** an end of the hop is a worker that the collapse rule or a folded second mate hides
- **THEN** the message makes no flight and the receiver blinks

#### Scenario: Layout change
- **WHEN** a second mate is folded, or the window is resized, while a flight runs
- **THEN** the flight ends, the layer holds no glyph, and the receiver does not blink for it

#### Scenario: Out of the way
- **WHEN** a flight runs over a row and the person points at that row
- **THEN** the row receives the pointer and the layer does not

#### Scenario: Timer rests
- **WHEN** no blink is left
- **THEN** the page runs no timer, whether or not a flight runs

### Requirement: Blink of the receiver
WHEN a flight arrives at its receiver, or a message makes no flight, the name of the receiver SHALL blink for the time that the stored `blink` setting names: `off`, `1s`, `2s`, `3s` or `5s`. The setting `off` SHALL give no blink. The blink SHALL alternate on and off in steps of the length that the stored `speed` setting names: `250`, `500` or `1000` milliseconds. The blink SHALL begin in the on phase. The phase SHALL follow the elapsed time, so that a late frame does not shift it. The look of the blink SHALL follow the stored `style` setting: `reverse` swaps the colours of the name and its background, `pulse` colours the name with the colour of the direction of the message, `bold` makes the name bold and underlined, and `dim` lowers its opacity. WHERE the preset is `monochrome`, the style `pulse` SHALL show as `bold`. WHEN the `blink` or the `speed` setting changes, the blinks that run SHALL end.

#### Scenario: Blink starts
- **WHEN** a flight arrives and the `blink` setting is `2s`
- **THEN** the receiver name is in its on phase at once and ends its blink after 2 seconds

#### Scenario: Blink without a flight
- **WHEN** a message makes no flight because its hop is not drawn, and the `blink` setting is `2s`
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
WHEN the browser asks for reduced motion, the page SHALL show no flight. The receiver of a new message SHALL still show its blink for the time that the `blink` setting names, and SHALL stay in the on phase for that time instead of alternating. The page SHALL stop the flights that run WHEN the preference turns on, and SHALL follow a change of the preference while the page is open. WHERE the browser cannot tell the preference, the page SHALL treat it as off.

#### Scenario: Preference on
- **WHEN** the browser asks for reduced motion and a new message arrives
- **THEN** the map shows no flight, and the receiver name stays on for the blink time without alternating

#### Scenario: Preference turns on
- **WHEN** a flight runs and the preference then turns on
- **THEN** the flight stops
