## 1. Code

- [x] 1.1 `hooks/app/commands.ts`: the live and demo `$.ui.open` calls leave `closeOnEscape` out, with a comment that names the reason.

## 2. Tests

- [x] 2.1 `tests/esc.test.ts`: the live and demo panes open with no `closeOnEscape` key, the settings pane keeps focus and `closeOnEscape`, and `/quarterdeck` closes the live pane.
- [x] 2.2 `tests/journal.test.ts`: the two payload hashes follow the removed argument.
- [x] 2.3 The plugin gate: `npm test`.
- [x] 2.4 A live run: Esc leaves the demo pane and the live pane open, and the command closes the live pane.

## 3. Delivery

- [x] 3.1 README sentence on Esc and `/quarterdeck`.
- [ ] 3.2 Archive the change as its own docs commit.
