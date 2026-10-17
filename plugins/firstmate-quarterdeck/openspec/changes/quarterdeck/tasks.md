## 1. Activation and loading

- [x] 1.1a Verify that the plugin loads from a directory outside the repository, and that the `env` block of a project settings file reaches `$.env.get`. Record the result in design.md ("Task 1.1 result"). Document `claude --plugin-dir <absolute path>` as the fallback load path.
- [ ] 1.1b Verify that a project settings file registers the plugin through `extraKnownMarketplaces` and `enabledPlugins`. Open until task 1.3 applies the entry and a trusted session shows `/quarterdeck` without `--plugin-dir`.
- [x] 1.2 Add `mods/.claude-plugin/marketplace.json` that lists `./quarterdeck`.
- [ ] 1.3 DEFERRED: auto mode blocks the self-modification of `.claude/settings.json`; the main firstmate applies the entry during the repo move. Entry text is in design.md. Add `FM_QUARTERDECK=1` and `FM_QUARTERDECK_HOME` to the local settings file, and the marketplace and the `enabledPlugins` entry to the shared `.claude/settings.json`. Keep the captain's existing uncommitted edits in that file.
- [x] 1.4 Gate `session.start` and every other hook on `FM_QUARTERDECK === '1'`. Add tests for both values.

## 2. Feed module

- [x] 2.1 Create `hooks/feed.js` with pure parsers: `parseSecondmates`, `parseMeta`, `parseStatusLine`, `parseInboxMessage`. Use synthetic records in the real record formats as test fixtures.
- [x] 2.2 Add `shortName` (drop `cod-`, cut at 16 with `…`) and `ageText` (now, Nm, Nh, Nd). Add tests with the spec examples.
- [x] 2.3 Add `buildCrew(files)`: from the read files, return the tree (firstmate, decks, workers) with state, age and last report. Apply the state mapping from design decision 5.
- [x] 2.4 Add `diffMessages(prev, next)`: return the new down and up flights and the log rows. Return no flights on the first poll.

## 3. Reading the records

- [x] 3.1 In the hooks module, read the main home and each second-mate home with `$.fs.list` and `$.fs.read` (an agent's inbox is `*.msg` and `handled/*.msg`; keep the last known crew when a read fails and never pass an empty read to `diffMessages`; pass `windows: null` when `tmux` fails), and the tmux window list with `$.process.run(['tmux','list-windows','-a','-F','#{session_name}:#{window_name}'])`. Skip a missing or unreadable file.
- [x] 3.2 Run the read every 2 s only while the pane is open. Stop the timer when the pane closes.

## 4. Quarterdeck drawing

- [x] 4.1 Replace the 3-column layout with stacked decks: the firstmate station, a 3-column spine `Raster`, and a column of decks. Each station is one `Text` line with `truncate-end`.
- [x] 4.2 Draw each deck's tree branch as a 2-column `Raster`, with rows computed from the deck layout.
- [x] 4.3 Apply the marks and colors from the spec. Add a test that every mark is 1 column wide.
- [x] 4.4 Draw the 5-row message log.
- [x] 4.5 Make `/quarterdeck` a toggle, registered with `immediate: true`.

## 5. Flights and overflow

- [x] 5.1 Animate each flight as a dot with a 3-cell fading trail, one cell per frame at about 12 fps, through `$.ui.blit`. Keep the path bold for 3 s. Run the frame timer only while a flight is active.
- [x] 5.2 Collapse quiet decks by default, and expand a deck when a flight enters it or an agent is waiting or stopped.
- [x] 5.3 Add `/quarterdeck cap` and `/quarterdeck collapse`, stored with `$.store`. Cap mode shows 2 workers per deck plus `+N more`.
- [x] 5.4 Add timer tests with `mock.clock`: a flight reaches the target in the expected frame count, and the bold path clears after 3 s.

## 6. Verification

- [x] 6.1 Run `claude plugin validate mods/quarterdeck` and `claude plugin test` from `mods/quarterdeck`. Both pass.
- [x] 6.2 (live at 45 columns inline; 50 columns pinned by tests only; docked fullscreen not tried) Open `/quarterdeck` in a live session at 50 columns, send one steer to a second mate, and confirm that the flight, the log row and the station state are shown. Confirm that no record changed.
- [x] 6.3 Commit the change. Done on the branch `fm/quarterdeck-apply`, on top of `ross-space`; firstmate merges it locally. Nothing is pushed.

## 7. Demo command (`/quarterdeck-demo`)

Group A: data and timeline.

- [x] 7.1 Add the Demo requirements to the spec: command, synthetic and read-only, script, start and stop.
- [x] 7.2 Add `hooks/demo.js`: the invented crew (3 second mates, 8 workers), the 60 s script as data, `demoView(base, now)` returning the shape `buildCrew` returns plus the mode, and `startDemo($, apply, isUp)` on the plugin clock.
- [x] 7.3 Add `tests/demo.test.ts`: synthetic names only, one hop per message, every message flies on a drawn path, the phases (open start, states, quiet collapse and reopen, cap and `+2 more`, log order, loop) and the `startDemo` lifecycle (handle at once, cancel, pane closed, failing apply).

Group B: command and live run.

- [x] 7.4 Register `/quarterdeck-demo` behind the `FM_QUARTERDECK` gate. Feed `demoView` through the same refresh path as the live poll. Skip `FM_QUARTERDECK_HOME` and every read. The render hook tests the demo state before the `FM_QUARTERDECK_HOME` checks. Pass `() => paneIsUp($)` to `startDemo` and keep its handle.
- [x] 7.5 Start, stop and toggle rules: a repeat command stops the demo, closing the pane stops it, `/quarterdeck` while the demo runs closes the demo first, `/quarterdeck-demo` while the live pane runs closes the live pane first, mode commands answer while the demo runs. The demo never writes the store, and the script mode stays out of the module `mode` variable, so the live pane after the demo draws the stored mode.
- [x] 7.6 Add command tests with `mock.clock`: nothing read or written, the phases reach the pane (cyan and green flights, bold path, collapse line, `+2 more`, log), the toggle rules.
- [x] 7.7 Run the demo live in a private `tmux` server and record the result in design.md ("Demo result").
- [x] 7.8 Fix the group B review: an Escape close clears flights, bold timers and demo state at once. Add tests for it, for the commands after an Escape-closed demo, and for a cancel during the pane check.
