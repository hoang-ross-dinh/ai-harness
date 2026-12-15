## 1. Model

- [x] 1.1 Add the path, the duration and the offsets of a flight as pure functions (`bridge-appearance`).
- [x] 1.2 Replace the row position of a flight with a status and the flight before it, and start a relay when that flight lands (`bridge-appearance`).
- [x] 1.3 End the flights when the rows change, and blink the receiver of a message that draws no flight (`bridge-appearance`).
- [x] 1.4 Keep a blink on, without flashing, under reduced motion (`bridge-appearance`).

## 2. Drawing

- [x] 2.1 Add the layer above the map, and mark the rows and lanes for measuring (`bridge-appearance`).
- [x] 2.2 Play four glyphs on the measured path with the Web Animations API and clean up the layer (`bridge-appearance`).
- [x] 2.3 Remove the lane glyphs of the rows and the frame timer for flights (`bridge-appearance`).

## 3. Checks

- [x] 3.1 Unit tests: the duration rule, the path from boxes, the order of a relay, the blink on arrival, a folded row, reduced motion and the clean layer.
- [x] 3.2 Record the dot in a browser on the demo route, before and after.
- [x] 3.3 `openspec validate smooth-crew-flight` passes.
- [ ] 3.4 Archive the change as its own docs commit when it lands.
