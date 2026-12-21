## Context

The motion model counted frames. A flight held a position in rows, a timer stepped it once for each frame, and each row drew its own lane glyph. The model was pure, so a test stepped the frames by hand. The price was the look: one row for each 83 ms cannot move smoothly.

## Decisions

1. **The browser moves the dot.** The Web Animations API runs the motion on the compositor in pixels. The page needs no frame loop for a flight, and a slow redraw cannot make a flight stutter.
2. **Split the model from the drawing.** The model (`motion.ts`) keeps what is pure: which flights exist, their order, the path from boxes, the duration and the offsets. A small player (`flightplay.ts`) measures the page, starts the animations and reports the arrival. A test gives the player boxes and a hand-driven animation, so no browser clock is needed.
3. **Measure at the start of a flight.** The length, and so the duration, is known only from the boxes of the page. A relay therefore measures when its turn comes, not when the message arrives.
4. **The head arrival is the flight arrival.** The head ends first. Its end starts the blink of the receiver and releases the flight behind it. The trail glyphs end on their own and remove themselves.
5. **A layout change ends the flights.** The rows of the map change, or the box of the map changes size. A flight that runs would draw on stale pixels, so the model drops it, and the player cancels and removes every glyph that it drew, the trails of arrived flights too. A flight that ends this way does not blink its receiver. It did not arrive.
6. **No flight is not no blink.** A hop whose end is not a row, and a page under reduced motion, draw no flight, and the receiver blinks at once. Under reduced motion the name stays on for the blink time and does not alternate, because flashing is the thing the person asked to avoid.
7. **The layer is out of the way.** It is `aria-hidden`, ignores the pointer and clips to the map. A glyph is a bare text span: it has no box, background, border or shadow.
8. **The lane is found by the hierarchy.** An instruction goes down to the child and a report comes up from it, so the parent of the hop gives the lane: the trunk under the firstmate, or the branch of the second mate. The rows carry `data-mark`, `data-trunk` and `data-branch` for the player to find. A row that is not on the page has no mark, and the hop draws no flight.

## Out of scope

- The card header, the worker indent, the settings and the server.
- New motion features, and the old Quarterdeck pane.
