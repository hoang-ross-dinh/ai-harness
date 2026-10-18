## 1. Activation and loading

- [x] 1.1a Verify that the plugin loads from a directory outside the repository, and that the `env` block of a project settings file reaches `$.env.get`. Record the result in design.md ("Task 1.1 result"). Document `claude --plugin-dir <absolute path>` as the fallback load path.
- [ ] 1.1b Verify that a project settings file registers the plugin through `extraKnownMarketplaces` and `enabledPlugins`. Open until task 1.3 applies the entry and a trusted session shows `/quarterdeck` without `--plugin-dir`.
- [x] 1.2 Add `mods/.claude-plugin/marketplace.json` that lists `./quarterdeck`.
- [ ] 1.3 DEFERRED: auto mode blocks the self-modification of `.claude/settings.json`; the main firstmate applies the entry during the repo move. Entry text is in design.md. Add `FM_QUARTERDECK=1` and `FM_QUARTERDECK_HOME` to the local settings file, and the marketplace and the `enabledPlugins` entry to the shared `.claude/settings.json`. Keep the captain's existing uncommitted edits in that file.
- [x] 1.4 Gate `session.start` and every other hook on `FM_QUARTERDECK === '1'`. Add tests for both values.

## 2. Feed module

- [x] 2.1 Create `hooks/feed.js` with pure parsers: `parseSecondmates`, `parseMeta`, `parseStatusLine`, `parseInboxMessage`. Use synthetic records in the real record formats as test fixtures.
- [x] 2.2 Add `shortName` (cut at 16 with `…`, no prefix strip) and `ageText` (now, Nm, Nh, Nd). Add tests with the spec examples.
- [x] 2.3 Add `buildCrew(files)`: from the read files, return the tree (firstmate, decks, workers) with state, age and last report. Apply the state mapping from design decision 5.
- [x] 2.4 Add `diffMessages(prev, next)`: return the new down and up flights and the log rows. Return no flights on the first poll.

## 3. Reading the records

- [x] 3.1 In the hooks module, read the main home and each second-mate home with `$.fs.list` and `$.fs.read` (an agent's inbox is `*.msg` and `handled/*.msg`; keep the last known crew when a read fails and never pass an empty read to `diffMessages`; pass `windows: null` when `tmux` fails), and the tmux window list with `$.process.run(['tmux','list-windows','-a','-F','#{session_name}:#{window_name}'])`. Skip a missing or unreadable file.
- [x] 3.2 Run the read at the refresh interval (2 s by default) only while the pane is open. Stop the timer when the pane closes.

## 4. Quarterdeck drawing

- [x] 4.1 (replaced by 8.1) Replace the 3-column layout with stacked decks: the firstmate station, a 3-column spine `Raster`, and a column of decks. Each station is one `Text` line with `truncate-end`.
- [x] 4.2 (replaced by 8.1) Draw each deck's tree branch as a 2-column `Raster`, with rows computed from the deck layout.
- [x] 4.3 Apply the marks and colors from the spec. Add a test that every mark is 1 column wide.
- [x] 4.4 Draw the 5-row message log.
- [x] 4.5 Make `/quarterdeck` a toggle, registered with `immediate: true`.

## 5. Flights and overflow

- [x] 5.1 Animate each flight as a dot with a 3-cell fading trail, one cell per frame at about 12 fps, through `$.ui.blit`. Keep the path bold for 3 s (dropped by 8.4). Run the frame timer only while a flight is active.
- [x] 5.2 Collapse quiet decks by default, and expand a deck when a flight enters it or an agent is waiting or stopped.
- [x] 5.3 Add `/quarterdeck cap` and `/quarterdeck collapse`, stored with `$.store`. Cap mode shows 2 workers per deck plus `+N more`.
- [x] 5.4 Add timer tests with `mock.clock`: a flight reaches the target in the expected frame count, and the bold path clears after 3 s (replaced by 8.4).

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

## 8. Captain feedback round 1 (`fm/quarterdeck-feedback-1`)

Group 1: lanes and the mate glyph.

- [x] 8.1 Replace the spine, the per-deck branch and the deck border with one lane gutter `Raster` (key `lanes`, `n + 3` columns for n second mates). Each second mate owns lane `n - 1 - i`, turns right with `╰`, runs `─` and ends in `╮`. The firstmate line is above the lanes with the whole width, a mate line has `50 - gutter` columns and a worker line one less.
- [x] 8.2 Draw the `╮` as the mate's own glyph, replacing the wrong `│`. Add the spec scenario with the three-mate gutter and a test that pins the exact rows.
- [x] 8.3 Follow the lane cells in the flight paths (firstmate hop: down its lane, round the corner, along the `─` to the `╮`; worker hop: from the `╮` down to the worker line). Give each hop an `id` so a refresh keeps one flight per hop and direction.

Group 2: flights.

- [x] 8.4 Keep the dot with its 3-cell fading trail. Remove the heavy glyphs, the 3 s bold timer and the coloured path. The lane stays thin gray, and no timer or repaint is left after the trail has gone.

Fix of the group 1 review.

- [x] 8.5 Update the spec, design and tasks for the lane layout and the removed bold path (review F1). The group 1 corner glyphs of a bold path (F2) are moot: the bold path is gone.
- [x] 8.6 Cap the lanes (F3): the gutter must leave 12 columns for a line, so more than 35 mates at 50 columns (9 at 24) draw no lanes, no flights and no `undefined` child. Add tests at the cap and past it.
- [x] 8.7 Replace the width tests that copied the gutter formula (F4): every text row plus the gutter fits the pane, for 1, 3, 5 and 12 mates and past the cap, and each text line has a lane row beside it.
- [x] 8.8 Keep an unrelated flight alive when the layout changes (F6): the flight follows its hop onto the new cells at the same step, and ends only when the hop is no longer drawn.
- [x] 8.9 Fix the group 2 review: the spec carries no bold-path requirement (done with 8.5), mark the dated demo notes as history, remove the dead `hasArrived`, and test the whole heavy box-drawing range.

Group 3: `/quarterdeck-configure`.

- [x] 9.1 Add `hooks/theme.js`: the 4 presets (`default`, `high-contrast`, `colour-blind` with the Okabe-Ito palette, `monochrome`) as data, with a Text colour and a Raster colour for each of the 7 roles (4 states, 2 directions, lane), `presetName` with aliases and `themeOf` with the default as fallback. Marks stay in `layout.js`.
- [x] 9.2 Pass the preset through the drawing (`stationParts`, `logParts`, `quarterdeck`), the flights (`makeFlight`, `paintTriplets`) and the lane cells, so one preset colours everything.
- [x] 9.3 Add `hooks/configure.js`: the picker drawing (4 `Button`s, the saved one with `autoFocus`, and a sample that is the real `quarterdeck` drawing of an invented crew with one frozen flight of each direction, painted in the highlighted preset).
- [x] 9.4 Register `/quarterdeck-configure` behind the `FM_QUARTERDECK` gate. No argument opens or closes the picker pane (`focus`, `closeOnEscape`); a name stores and applies a preset; a wrong name answers the usage line. A `ui.focus` hook moves the sample with the ring, and Enter (`onPress`) stores the preset, applies it and closes the picker. Read `colours` from the store at session start.
- [x] 9.5 Add `tests/configure.test.ts`: the presets (4, distinct, colour-blind and monochrome rules, aliases, bad values), the picker drawing (buttons, focus, sample colours, fit), the command (open, close, focus, Enter, name, wrong name), the store (saved, survives a restart, bad stored value), recoloured flights and demo, and view-only.

Fixes of the group 3 review and group 4: demo, wrap-up and live run.

- [x] 9.6 Fix the group 3 review: 6 distinct colour-blind colours (up is bluish green), a wider monochrome direction step, a real test of recoloured flights (it fails without the recolouring), close-path tests (Escape, repeat command, Enter), a caught save or close, `columns` on the picker, and the extra argument cases.
- [x] 10.1 The demo already draws through the same path as the live pane, so it shows the lanes. Add the spec scenario and a test that pins the 3-lane gutter of the demo at second 4.
- [x] 10.2 Run the real pane, `/quarterdeck-demo` and `/quarterdeck-configure` in a real Claude Code session and record the result in design.md ("Round 1 live result").
- [x] 10.3 Rebase onto `origin/master` after `git fetch origin`, run `claude plugin validate` and `claude plugin test`, and leave the branch clean.


## 11. Captain feedback round 2 (`fm/quarterdeck-feedback-2`)

Group 1: lane graph and the junction glyph.

- [x] 11.1 Add `hooks/lanes.js` (`Lane`, `Junction`, `LaneGraph`). The plan builds the graph, draws the lane rows from it and gives the cells of every hop (`flightPath` asks `LaneGraph.route`). The gutter is `n + 4` columns and the lane cap moves to 34 mates at 50 columns (8 at 24).
- [x] 11.2 Draw the mate junction as `┬` (left, right, down) with the lane going on `─` into the station, and `─` for a deck with no worker line. Update the spec scenarios and the pinned rows.
- [x] 11.3 Walk without a pause: a hop ends on its receiver's cell and starts after its sender's, and a relay starts on the frame after the hop before it arrives (`startPos`). Add `tests/lanes.test.ts` (glyphs, joined hops, `startPos`, a relay frame by frame through the mod).
- [x] 11.4 Fix the group 1 review: the demo relays share the second of their source (F1), `scheduleRelays` orders equal times by hop depth (F2) and sets a waiting relay again at each refresh (F3). Add tests for a down relay in the same second, the source path changing length, and every demo relay frame by frame.

Group 2: component classes (pure refactor, own commit).

- [x] 11.5 Build the drawing as classes that draw themselves: `Pane`, `Deck`, `Station`, `LogRow` (draw.js) and `Flight` (anim.js), next to `Lane`, `Junction` and `LaneGraph`. Keep the pure functions that tests use as thin wrappers. No behaviour change, no existing test edited. Add `tests/classes.test.ts`.

Group 3: blue instructions and the legend.

- [x] 11.6 Replace cyan by blue `#87afff` for instructions in the default preset. Reports stay green. `high-contrast` takes `#87d7ff` so it stays apart, and `colour-blind` and `monochrome` keep their pairs (the colour-blind check stays).
- [x] 11.7 Draw the header legend in the direction colours of the preset: `▼ instruction` in the instruction colour and `▲ report` in the report colour. Add a test per preset and a narrow-pane case.
- [x] 11.8 Fix the group 2 review: stale comments (F2), and remove the dead `isGone` and `remap` and the per-frame flight copy (F1) with a minimal edit of `flight.test.ts`.
- [x] 11.9 Fix the group 3 review: `high-contrast` instruction `#87d7ff` (clear gap for deuteranopia, F1), a test that every preset's instruction and report colours stay apart also for deuteranopia and that the default is blue (F2), stale design lines (F3), a legend test for every preset (F4), the exact `#00d75f` for the report colour (F5).

Group 4: second mate identity colours (captain addition).

- [x] 11.10 Add an `identity` palette to every preset (default: magenta, orange, violet, pink, tan; `monochrome`: none) and `identityOf`, which cycles it by deck order.
- [x] 11.11 Colour the mate name, its junction and its workers' branch lines with the identity colour (`LaneGraph.colours`, the `Station` identity option), leave the lane, the state marks and the dots as they are, and fade a trail into the colour of its cell. Pass the colours through the drawing and every blit.
- [x] 11.12 Add `tests/identity.test.ts`: the palettes, the name colours in order and repeated, the junction and branch cells, the lanes kept gray, monochrome, a dot over an identity cell, and the demo through the mod. Add the spec requirement and scenarios (the demo included).

Group 5: legend in `/quarterdeck-configure` (captain addition).

- [x] 11.13 Add the `Legend` class: 12 rows (the 7 marks, the instruction and report dots with their trails, the junction, the lane, an identity name) in the colours of the highlighted preset, cut to the pane width, after the sample. Raise the picker to 37 rows.
- [x] 11.14 Add `tests/legend.test.ts`: the rows and their order, the colours of every preset, the fit at 50, 45, 30 and 24 columns, the order in the pane, and the legend following the focus ring through the mod. Add the spec requirement and scenarios.

Group 6: demo and live run.

- [x] 11.15 The demo relays share the second of their source (see 11.4). Add the demo-script line to the spec.
- [x] 11.16 Run the real pane, `/quarterdeck-demo` and `/quarterdeck-configure` in a real Claude Code session, with frames about every 47 ms, and record the result in design.md ("Round 2 live result"): a green report crossing a mate junction with no pause, the `┬` glyph, the blue and green dots, the legend, the identity colours and the picker legend.
- [x] 11.17 Rebase onto `origin/master` after `git fetch origin` (4b3287f, no change), run `claude plugin validate` and `claude plugin test`, and leave the branch clean.

Fix of the group 4 to 6 review.

- [x] 11.18 Pick a `colour-blind` identity palette that stays 17 (CIELAB) from its own state, direction and lane colours and from itself for normal vision, protanopia and deuteranopia, and test it from the hex values (F1). Hold `high-contrast` to 30 for normal vision and correct its comment (F3).
- [x] 11.19 Keep the identity colour on the name of a collapsed deck, with a test (F2).
- [x] 11.20 Make the two empty identity tests assert the trail fade and the colour after a flight, and add the sixth-junction repeat (F4).
- [x] 11.21 Correct the live-run text (screen coordinates, first-seen gaps) and run the short-pane picker and the collapsed deck in the live run (F5).


Group 7 (round 3): rename.

- [x] 12.1 Rename `/quarterdeck-configure` to `/quarterdeck-settings` (command, hook file, exports, pane id, tests, spec, design, tasks). No alias. The store key `colours` stays, so no migration.

Group 8 (round 3): blink engine and receiver rule.

- [x] 13.1 Add `hooks/blink.js`: the choices (off, 1s, 2s, 3s, 5s), the default 2s and the pure `Blinks` state.
- [x] 13.2 Make `Flight.step()` report the arrival once, start the blink of the receiver in `register.js` with one 250 ms timer per receiver, and read `blink` from the store at session start.
- [x] 13.3 Draw the name of a blinking receiver in reverse video (`Station`), for a firstmate, second mate or worker, in every preset.
- [x] 13.4 Add `tests/blink.test.ts`: the pure state, the name only, the timing at 250 ms for 1s, 2s and 5s, off, the three receiver kinds, restart, and the close.
- [x] 13.5 Fix of the group 2 review: one blink timer for all receivers (`$.clock.after` to the next change), the phase from the elapsed time (`Blinks.start(id, now)`, `reversed(id, now)`, `prune`, `untilNext`), and the missing tests: exact 250 ms edges for the firstmate and a worker, two receivers with different starts, `Flight.step` and `follow`, a restart test that does not depend on the poll phase, and a jump past the end.
- [x] 13.6 (Commit 9742e37, group 1 review) Restore the old name in the dated history, and test that `/quarterdeck-configure` is inert.

Group 9 (round 3): state of each agent (captain bug).

- [x] 14.1 Read `state/<id>.busy-state` in every home (`reader.js`, no process, no write) and parse it in `feed.js` (`parseBusyState`).
- [x] 14.2 Take the activity from it (busy, idle, session-end is stopped) with the status-log fallback when it is missing or unknown.
- [x] 14.3 Make `◆` mean only an open `needs-decision`: `blocked` opens nothing, `done`, `failed` and `cancelled` close every key.
- [x] 14.4 Remove the copy of a worker's `◆` to its second mate. Precedence: stopped, waiting, working, idle.
- [x] 14.5 Change the legend row to `waiting for your answer`, and add `tests/state.test.ts` with the four cases as fixtures, the precedence table, and the reader and pane on a synthetic home with busy-state files.

Group 9b (round 3): stable order of workers (captain bug).

- [x] 14.6 Check the cause: `readHome` fills `out.meta` in read-completion order, and `buildCrew` took the worker order from it.
- [x] 14.7 Sort the workers by the epoch of `spawn_gen`, then by id, workers with no time last. The decks keep the list order.
- [x] 14.8 Test every key order of the same workers, a delayed read through the real reader, and the missing `spawn_gen`.

Group 10 (round 3): settings pane.

- [x] 15.1 Rename the pane title to `⎈ QUARTERDECK SETTINGS` and add the sections `Colours` and `Motion`. Keep the legend after the sample.
- [x] 15.2 Add the Blink row (`off`, `1s`, `2s`, `3s`, `5s`) saved under `blink`, with an invalid stored value falling back to `2s`.
- [x] 15.3 Make the sample blink for the highlighted time through its own `Blinker`, and name the time in the sample line.
- [x] 15.4 Update the settings tests and add tests for the title, sections, the row, the save, the live sample frames at 250 ms and the close.

Group 10b (round 3): Refresh row.

- [x] 15.5 Add `hooks/refresh.js` (choices, default, fallback) and read `refresh` from the store at session start.
- [x] 15.6 Run the poll timer at the chosen period and set it again at the next poll when the choice changed. Leave the frame, blink and demo timers alone.
- [x] 15.7 Add the Refresh row and the `longest wait before a change shows: <n>s` line to the Motion section; Enter saves under `refresh` and closes.
- [x] 15.8 Add `tests/refresh.test.ts`: the choices and the fallback, the row and the line, the poll gaps for every choice and for an invalid value, the change 2s, 10s, 1s with no reopen, and the frame and blink steps with a 10 s refresh.

Group 11 (round 3): lighter instruction blue.

- [x] 16.1 Change the default instruction colour from `#5f87ff` to `#87afff` and replace every mention of the old value in code, spec, tasks and tests.
- [x] 16.2 Check the other presets' instruction colour for darkness and the identity palette distance to the new blue (report only: violet is 35.0 from it).
- [x] 16.3 Test the new value, its lightness (at least 0.4, within 0.1 of the green) and the lightness floor of every preset.

Group 12 (round 3): no `FM_QUARTERDECK_HOME`.

- [x] 17.1 Check the mods API for the session working directory (`$.session.cwd()` and `SessionStartInput.cwd`: both exist).
- [x] 17.2 Take the home from the working directory when `bin/fm-session-start.sh` and `AGENTS.md` exist. Drop `FM_QUARTERDECK_HOME` and `BAD_HOME`.
- [x] 17.3 Update the tests (the world takes the working directory, the marker and data checks, a relative directory), the spec, proposal and design setup steps.
- [x] 17.4 Keep `FM_QUARTERDECK=1` as the on switch. In a directory that is no firstmate home, keep the live pane off: one toast per session, the pane line `quarterdeck is off: <dir> is not a firstmate home`, demo and settings working anywhere.
- [x] 17.5 Show a second mate home's own records (`readSelf`). Test the three directories (firstmate home, second mate home, plain directory), the missing marker files, the once-per-session toast and the cut line. Add `README.md` with the setup steps.

Group 13 (round 3): fix of the bug review.

- [x] 18.1 F1: draw the chosen workers of cap mode in feed order, and test that a state change moves none.
- [x] 18.2 F2: a deleted busy-state file reads as missing (no stale value), a failed read keeps the last text.
- [x] 18.3 F3: ignore the records that firstmate's reader calls unknown, including a `gen` that is not the agent's `busy_gen`.
- [x] 18.4 F4: take the firstmate row's state from `state/firstmate.busy-state` when it exists.

Group 14 (round 3): demo and spec wrap-up.

- [x] 19.1 Check that the demo blinks each receiver (no demo code is needed) and add a test over the first 10 s of the script.
- [x] 19.2 Run the demo tests in a plain directory and state the demo blink in the spec.

Fix found in the live run.

- [x] 20.1 Redraw the settings pane when the ring moves onto the Blink choice `off`, and correct the command description of `/quarterdeck-settings`.

Group 15 (round 3): data source seam.

- [x] 21.1 Add `hooks/source.js` with `fileSource` and make the pane take a data source and an interval (`startPane`). The live pane keeps its behaviour. Add the seam test and the spec requirement.

Group 16 (round 3): mock data source and demo.

- [x] 22.1 Add `hooks/scenario.js` (the tour as data) and `hooks/mock.js` (`play`, `MockDataSource`, raw records with whole-second times).
- [x] 22.2 Run the demo as the real pane on the mock source at a 100 ms refresh. Delete `hooks/demo.js` and the crew-level demo path.
- [x] 22.3 Rewrite the demo tests: records parse, the reader and the mock give the same crew, order is stable, `◆` only for an open question, busy and idle, stop and restart, quiet deck, cap mode, flights on drawn paths, a new scenario is new data.
- [x] 22.4 Update the spec (demo requirements), design notes and the tests of the flights and colours for the new timing.


Group 17 (round 3): live run.

- [x] 23.1 Run the blink, refresh, directory, order and demo checks in real Claude Code and record the counts in design.md ("Round 3 live result").
- [ ] 23.2 Compare the pane marks with `bin/fm-crew-state.sh` for the real home. Blocked by the session's tool policy (a production read). The captain or firstmate can run it.

Group 18 (round 3): fix of the final review.

- [x] 24.1 F1: stop the sample timer at every close of the settings pane (Enter on a preset, the close hook, Escape found by the timer), and start no blink for an arrival after the pane closed.
- [x] 24.2 F2: a missing or empty session working directory gives the text `quarterdeck is off: the working directory is not a firstmate home`.
- [x] 24.3 F3: correct the notes and requirements that said every 2 s, the old home variable, the static sample, the 24 rows and the null read of a missing list.
- [x] 24.4 F4: `PICKER_ROWS` is 36 and a test counts the rows the pane draws. F5: a new home gets a new reader cache. F6: remove the unused `BLINK_NAMES` import.



Group 19 (round 4): feedback of the fourth captain round, one commit per item.

- [x] 25.1 Flight end: a flight with a second mate as sender or receiver ends or starts on the `─` right of the `┬`, in both directions and for workers and firstmate. A relay shares that cell and starts on the arrival frame. Failing-before test on the path end cell, spec scenarios, and the tests of the paths, relays and timings updated.
- [x] 25.2 Role tags: messages carry `fromRole` and `toRole` (`fm`, `sm`, `w`) from the feed, and the log row writes `[fm] firstmate ▼ [sm] alpha-mate  text`. Crew lines get no tag. Tests for the feed roles and the log row, spec updated.
- [x] 25.3 Dynamic width: drop the cap at 50 (`bodyCols`), let the last report and the log text fill the line, fit every settings line and wrap the choice rows. Tests at 24, 50, 77 and 140 for the crew lines, the log, the gutter with 1, 3 and 5 mates, the flights and the settings pane. Spec and design updated.
- [x] 26.1 Blink speed and style (item 4): `SPEED_*` and `STYLE_*` in blink.js, the direction kept per blink, `blinkProps` in draw.js, Speed and Style rows in the settings pane, `blinkSpeed` and `blinkStyle` in the store with the defaults 500 ms and colour pulse, monochrome fallback, the sample in the highlighted speed and style. Tests for each style frame and each speed, the end on normal, the duration unchanged, the saved and invalid values and a round 3 store (`tests/style.test.ts`). Spec and design updated.
- [x] 27.1 Settings navigation (item 5): the mods API gives a pane no Left, Right or Tab key (the focus ring walks the Buttons for Up, Down and Tab, the live run showed Right ignored and Left taken by the host, `ui.focus` carries no key name), so the pane is walked with the ring. A new hint, the preview on focus, the return of a left row to its saved value, the `▸` marker on the focused row and a hint on two lines when narrow. Tests for the order, the preview, the restore, Enter, Escape, a focus event in a blink, the marker and the widths 24, 50 and 140 (`tests/nav.test.ts`). Spec and design updated.
- [x] 27.2 Live check of the keys (item 5): Up, Down, Tab and Shift+Tab walk and wrap, Right does nothing, Left is the host's, and a pane taller than its window scrolls with the arrows. The hint follows the window (`Tab move · ↑↓ scroll` or `↑↓ Tab move`), the sample title fills its line exactly, and the live result of round 4 is in design.md.
- [x] 28.1 Review fixes (round 4): the flight plan uses the width the pane drew with (`paneCols`), so flights and blits agree with the drawn lanes at 24, 50 and 140 columns and when the width changes in the air. The `bold` style is labelled `underline` (names are bold at rest). A `bodyColumns` that is not a finite number falls back to the open width. Three tests assert their claim (the pulse colour of an instruction, the Speed and Style row widths, the role tags in the demo log), shown by mutation. Spec and design numbers and the live-run SGR notation corrected.

Group 20 (round 5): the settings pane fits about 15 rows, so that Up and Down walk its rows at a usual terminal height.

- [x] 29.1 One row for the presets (`Preset`, with the short texts `default`, `contrast`, `colour-blind` and `mono`), one row for the Style choices (the saved choice is marked `✓` instead of `(saved)`, which is what lets a row fit 50 columns (the rows wrap from 40 to 48 columns: 36 rows)), and no `longest wait before a change shows` note. `PICKER_ROWS` was 34 after group 1 (27 after group 2, see 29.3) and `tests/rows.test.ts` counts the drawn rows at 50, 77 and 140 columns and pins the count at 24.
- [x] 29.2 Review fixes of group 1 (F1 to F5): the 50-column claim is corrected, `contrast` is an alias, a test pins 36 rows at 40 to 48 columns, a stale design note is marked superseded, a leftover test prop is removed.
- [x] 29.3 The sample is 4 lines (`sampleLines` in `settings.js`): the lanes Raster of 3 rows beside the firstmate, one second mate and one worker, then one log line, painted in the highlighted preset with a flight of each direction and the blinking name of the second mate. `PICKER_ROWS` is 27. Tests for the 4 lines, the colours, the flight dots, the blink and the widths 24 to 140.
- [x] 29.4 Review fixes of group 2 (L1 to L4): the task count, two superseded notes, the `PRESET_ROW` comment and a test that reads the table, and the flight-dot test reads the cell of each frozen head.
- [x] 29.5 The legend moves behind a `Legend…` button and into its own pane (`LEGEND_PANE`): Enter opens it with the close of the settings pane started together, Esc and a `← Back` button bring the settings pane back with the ring on `Legend…`, and a settings pane the host does not place is closed again. `PICKER_ROWS` is 15. Tests for the button, the walk including it, the legend pane, the round trip, the not-placed fallback and the row counts at 24, 40 to 48, 49 and 140 columns.
- [x] 29.6 Review fixes of group 3 (F1 to F6): the placement of the legend is checked, a rejected close is handled, and the wording follows the code.
- [x] 29.7 Live run at a window of about 16 rows: 21 Down presses walk every choice including `Legend…` with no scroll, the legend pane and its return (Back at 100 columns, Esc at 124, the Esc fallback at 100) work, and the ring comes back on `Legend…` (a bug the live run found: two `autoFocus` elements, fixed with a test). Counts and frames are in design.md ("Round 5 live result").

