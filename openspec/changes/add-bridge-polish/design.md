## Context

The settings of the earlier change are stored on the server and shared by every device. The crew map of the first crew view is plain. This change gives the stored appearance settings their effect.

## Decisions

1. **A preset only recolours.** A preset sets colours for the seven roles: the four states, the two message directions and the lane. The glyphs never change, so a legend stays valid in every preset.
2. **A bad preset name falls back.** A stored name outside the choices gives the default preset, so the page never has no colours.
3. **The animator is pure.** It takes the clock from the caller and touches no timer and no DOM, so a test steps the frames by hand. A small hook owns the one frame timer, and the timer runs only while a flight or a blink is left.
4. **A flight is made from a new message.** The animator compares the message ids of a new crew with the last crew. The first crew makes no flight, so opening the page does not replay history.
5. **A flight walks the chain of command.** It follows the rows of the map from the sender to the receiver, one hop at a time. A hop whose end is not drawn makes no flight.
6. **Reduced motion wins.** WHEN the browser asks for reduced motion, the page shows no flight and no blink.
7. **The demo uses the live model.** It builds raw records for an invented crew and runs the crew model on them. It reads no file and opens no connection.
8. **The stream belongs to the live page.** The crew stream opens when the live page mounts, so the demo page and the Settings page make no crew request through it.

## Out of scope

- Pixel layout of the map and the box.
- New settings. The names and choices stay those of the settings table.
