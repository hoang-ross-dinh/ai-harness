## 1. Collapse of a second mate

- [x] 1.1 Add the stats builder (`workerStats`, `statsText`) and the id flip to `view.ts` (`bridge-demo-ui`).
- [x] 1.2 Show the stats line on a collapsed mate, start the demo with one mate collapsed (`bridge-demo-ui`).
- [x] 1.3 Show a focus ring on the chevron for the keyboard (`bridge-demo-ui`).

## 2. Settings drawer

- [x] 2.1 Group the controls under Appearance, Messages, Motion, Refresh and Layout, and add the Layout control (`bridge-demo-ui`).
- [x] 2.2 Add the live Sample with the blink of the chosen time, speed and style (`bridge-demo-ui`).
- [x] 2.3 Extend the Legend to the 13 rows of the Quarterdeck legend and show it in the drawer (`bridge-demo-ui`).

## 3. Tests and docs

- [x] 3.1 Unit tests for the stats builder, the collapse state, the drawer groups, the sample and the legend.
- [x] 3.2 Update the README for the drawer groups and the collapsible mate.

## 4. Delivery

- [x] 4.1 `openspec validate extend-bridge-demo-settings` passes.
- [ ] 4.2 Archive `add-bridge-demo-ui` first, because this change modifies its Settings drawer requirement, then archive this change as its own docs commit when it lands.
