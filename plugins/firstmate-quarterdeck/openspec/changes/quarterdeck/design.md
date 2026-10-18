## Context

- Before this change, `mods/quarterdeck` held a static mock: a `Box`/`Text` layout with 3 decks side by side, about 96 columns wide, with hand-made data. The live feed replaced it.
- The target width is 50 columns, so the layout changes to stacked decks (design review with the captain, 2026-10-16).
- Firstmate already writes every fact the view needs:
  - `state/<id>.meta`: one per direct report. `kind=` (`secondmate`, `ship`, `scout`), `window=<session>:fm-<id>`.
  - `state/<id>.inbox/NNN.msg` and `state/<id>.inbox/handled/NNN.msg`: one file per steer, `schema=fm-task-inbox.v1`, an `at=<ISO time>` header, `--`, then the body. The file sits in the sender's home, so the sender is that home's agent.
  - `state/<id>.status`: one line per report, `<state> [key=...] [at=<epoch>]: <text>`.
  - `data/secondmates.md`: one line per second mate with `home: <path>`.
- Mods API facts (Claude Code 2.1.301 docs): `Box` (flex layout, `borderStyle`, no `flexBasis`), `Text`, `Raster` (grid of 1-column cells), `$.ui.blit` (repaint one `Raster` without a full render), `$.clock.every`, `$.fs.read/list/exists`, `$.process.run` (no shell, 30 s timeout), `$.env.get` with a string literal name.

## Goals / Non-Goals

**Goals:**
- A live, read-only quarterdeck in 50 columns, opened with `/quarterdeck`.
- One flight animation per message, one hop at a time.
- The mod is off unless `FM_QUARTERDECK=1`, and the captain's settings turn it on.

**Non-Goals:**
- No action from the pane: no steer, no peek, no merge, no cleanup.
- No change to firstmate scripts or record formats.
- No remote second-mate homes (none exist). A remote home shows as one line "remote, not shown".
- No contribution upstream.

## Decisions

1. **Layout: `Box`/`Text` for stations and decks, small `Raster` strips for lines.**
   - The firstmate station is one line above the lanes. Under it, the quarterdeck is a `Box` row: one `Raster` (key `lanes`, `n + 4` columns for n second mates) on the left, and a `Box` column of station lines on the right. There is no deck border and no shared spine: each second mate has its own lane.
   - Flex layout draws text and truncation. Only the lane cells are hand-drawn, and only those cells animate through `$.ui.blit`.
   - Alternative: one `Raster` for the whole quarterdeck. Rejected, because every border, text cut and color then becomes our own drawing code.
   - Alternative: a graph-layout library (beautiful-mermaid, D2). Rejected after a test on the real crew: the shared connector lines hid the hierarchy, and subgraphs put a second mate in the wrong deck.
   - The layout is a fixed tree, so each station's row is known. The lane row of a mate line is the sum of the heights of the decks before it, plus the fan-out row. `layout.js` computes these rows, so the `Raster` cells line up with the `Box` lines.

2. **Activation gate.** `session.start` reads `$.env.get('FM_QUARTERDECK')`. If it is not `'1'`, the hook calls `next(e)` and returns, so nothing is registered. Other hooks check the same module flag first.

3. **Loading from this repository.** *Applies today. After the move to its own repository, see "Layouts".* `mods/` becomes a local plugin marketplace with `mods/.claude-plugin/marketplace.json` that lists `./quarterdeck`. The settings entry uses a directory source for `./mods`.

4. **Feed module (`hooks/feed.js`) owns all parsing.** It exports pure functions that take file text and return plain objects: `parseMeta`, `parseStatusLine`, `parseInboxMessage`, `parseSecondmates`. The `ui.render` hook and the timer call these functions only. A firstmate format change then needs a fix in one file. The functions are pure, so tests cover them without the mods API.

5. **State mapping.** From the newest status line prefix: `working` → working. `done` or none → idle. `blocked` or `needs-decision` with an open key → waiting. If the tmux window of the agent's record is missing (`tmux list-windows -a`, read-only through `$.process.run`), the state is stopped. A second mate with an open decision in its home is waiting.

6. **Message detection.** The feed keeps, per file, the count of lines or message files already seen. A new inbox file is a down flight from the home's owner to the inbox's agent. A new status line is an up flight from the agent to its parent. On the first poll after `/quarterdeck`, the mod fills the log but animates nothing, so opening the pane does not replay history.

7. **Animation.** One `$.clock.every(83)` timer (about 12 fps) runs while a flight is active and stops when none is. Each frame moves each dot one cell and blits the changed strips. The dot and its trail are the only colour: the lane stays thin gray after arrival. The data refresh is a separate `$.clock.every(2000)` that runs only while the pane is open.

8. **Overflow mode.** Default: collapse quiet decks (no message for 10 min, no waiting or stopped agent). `/quarterdeck cap` switches to cap mode (2 workers per deck plus `+N more`), and `/quarterdeck collapse` switches back. The choice is stored with `$.store`.

## Risks / Trade-offs

- [Record formats change in a firstmate update] → All parsing is in `feed.js`, and its tests use real samples, so a change fails a test first.
- [`Raster` rows drift from `Box` lines when a station text wraps] → `layout.js` cuts every line by display width, so each station is one line. Every `Text` also keeps `wrap: 'truncate-end'` as a backstop for any width the table misjudges.
- [A mark draws 2 columns wide in some fonts] → Only marks that the spec lists are used, and a test checks that each mark is one code point outside the East Asian wide range.
- [Many files read at each refresh (2 s by default)] → About 10 agents means about 30 small reads per refresh. It runs only while the pane is open.
- [Second-mate homes are worktrees of this repo] → They load `.claude/settings.json` from their own branch. Because the setting is only on `ross-space`, second mates on `main` do not activate the mod.
- [`$.env.get` sees only the session environment] → The `env` block in `.claude/settings.json` sets it for the session. Verify in task 1.1.

## Migration Plan

- The feed replaced the mock data in `hooks/register.js`. No mock remains.
- Rollback: remove the `enabledPlugins` entry or set `FM_QUARTERDECK` to `0` in `.claude/settings.json`. Nothing else depends on the mod.

## Open Questions

- Does a project settings file register the plugin through `extraKnownMarketplaces` and `enabledPlugins`? Task 1.1a verified the plugin load. Task 1.1b stays open until task 1.3 applies the entry.

## Feed module notes (group 2)

- `buildCrew(files, now)` takes `{ secondmates, windows, homes }`. `homes` is keyed `firstmate` for the main home and by second-mate id for each second-mate home. Each home holds `meta`, `status` and `inbox` maps keyed by agent id.
- A message is one status line (up, agent to its home owner) or one inbox file (down, home owner to agent). Its id is built from home, agent and file or line, so `diffMessages` finds new messages by id.
- Firstmate shows `working` when its newest message is under 2 minutes old, otherwise `idle`.
- Only `ship` and `scout` records in a second-mate home become workers. Ships that firstmate itself runs have no deck and are not shown.
- A `failed` status maps to waiting, so a failed worker turns its second mate yellow. This is intended: both need the captain's attention.
- An agent whose last status is `done` and whose window has closed shows stopped until teardown removes its record. This is intended.
- A status line without `[at=]` makes no message and no age. Firstmate never infers time.
- A status line is read with the real grammar: `corr=<16 hex>` is allowed, a key may open the text, and a keyless decision and a keyless `resolved` both use the key `default`.
- A message flies only while it is under 30 s old. `paused` and `resolved` map to working.

## Reader notes (group 3)

- (Round 3 replaced this rule: the home is the session working directory, see "Round 3 notes". Before, it came from `FM_QUARTERDECK_HOME` only, with no `FM_HOME` or working-directory fallback, and the pane showed `set FM_QUARTERDECK_HOME to the firstmate home`.) A route home that is not absolute or has a `..` segment is not read.
- `hooks/reader.js` reads `data/secondmates.md`, then `state/` of the main home (second mates only) and of each local second-mate home, and runs one `tmux list-windows` through `$.process.run`. It uses no other command and writes nothing.
- Each path keeps its last good text, so an unreadable file shows its last known state. An inbox message is read once. A failed `tmux` gives `windows: null`.
- (Round 3: a home with no `data/secondmates.md` is a second mate home and shows its own records as one deck, see `readSelf`.) If the main home cannot be listed, or a list that exists was never readable, the read returns null and the refresh keeps the last known crew.
- A poll runs one at a time (a busy flag), and the `tmux` call has a 1.5 s timeout. A poll that ends after the pane closed draws nothing.
- Every tick asks `$.ui.panes()` whether the pane is open, before the busy check. A pane that is gone (Escape, unload, or a close that skips the `ui.close` hook) stops the timer on the next tick, and a hung read cannot keep it alive. A poll that runs longer than 10 s counts as hung. The toggle also asks `$.ui.panes()`. Whether Escape fires `ui.close` in a real session is still checked in task 6.2.
- WHEN a home cannot be read, the refresh keeps running and the pane shows `cannot read the firstmate records` (or the last crew). (Round 3: `FM_QUARTERDECK_HOME` is gone. A relative or missing working directory is no home: the pane shows `quarterdeck is off: <dir> is not a firstmate home` and nothing is read.)
- A missing file, an unlistable state directory and an unparseable route file keep the last known state. Maps built from record ids have no prototype.
- The refresh starts when `/quarterdeck` opens the pane (first read at once, no flights) and stops when the pane closes. A second `/quarterdeck` closes the pane.
- The mods validator needs every function that takes `$` to be declared at the top level of a file, so the timer state lives at module level.

## Drawing notes (group 4)

- `hooks/layout.js` holds the pure plan: station fields, the lane rows, the lines of each deck, and the log row. `hooks/register.js` turns the plan into `Box`, `Text` and `Raster` elements.
- Width budget at 50 columns (round 1 layout): the lane gutter takes `n + 4` columns for n second mates, so a mate line has `50 - (n + 4)` columns and a worker line one less. The firstmate line has all 50. The lanes are drawn only while the gutter leaves 12 columns for a line (34 mates at 50 columns, 8 at 24). A longer crew draws no lanes and no flights, and its lines keep the whole width. `layout.js` cuts every line by display width (wide characters count 2, combining marks 0) with `…` at the cut, so the guarantee does not rest on the host alone. The width table is generated from Unicode 16 `EastAsianWidth` (W and F), and a base character followed by U+FE0F counts 2. Every `Text` also keeps `wrap: 'truncate-end'` as a backstop. Record text has control, format and bidi characters (soft hyphen, bidi marks and overrides, line and paragraph separators, BOM) replaced by spaces, and the last report was cut at 20 code points (round 4: it now fills the line, see the Round 4 notes).
- `hooks/draw.js` builds the element tree from a plain element table, so tests draw it without the host and measure every line.
- Lane gutter (row 0 is the fan-out, then one row per text line). Mate `i` owns lane `c = n - 1 - i`, so the lanes of the mates below keep running on its left. Its mate row is `│`×c, `╰`, `─`×(n - c), `╮`, one space. A worker row is `│`×c, blanks, `├─` (the last `└─`) under the `╮`. A lane is `│` above its corner and blank below it.
  ```
  ⎈ firstmate
  │││
  ││╰─╮ ● alpha-mate  now  on track
  ││  ├─ ● alpha-worker-1
  ││  └─ ○ alpha-worker-2
  │╰──╮ ● beta-mate    2m  waiting
  │   └─ ◆ beta-worker-1
  ╰───╮ ○ gamma-mate
  ```
- The group 1 layout replaced the spine, branch and border drawing that the dated notes below describe (Demo result and Task 6.2 result stay as history).
- Before the first poll ends, the pane shows `reading the firstmate records…`.
- The log shows the 5 newest messages.

## Flight and overflow notes (group 5)

- `hooks/anim.js` is pure: `flightPath` gives the cells of one hop on the lanes Raster (firstmate and a mate: down the mate's lane, round its corner, along the `─` to the `╮`; a mate and a worker: from the `╮` down to the worker line and into its `├─`; an up flight is the reversed path) and an `id` for the hop. `paintTriplets` paints the dot and a 3-cell trail over the base rows.
- A flight moves one cell per frame (83 ms). It arrives when its dot reaches the last cell, which takes length-1 frames, and it is gone 3 frames later. The frame timer exists only while a flight is active.
- There is no kept path: the last frame after the trail has left repaints the base rows, so the lane is thin gray again and no timer remains.
- The drawing paints the same flights, so a redraw during a flight does not erase it. A denied blit (Raster not mounted yet) is skipped.
- One flight per hop and direction in a refresh (the newest), at most 6 alive. WHEN the layout changes, a flight moves to the new cells of its hop at the same step (`Flight.follow`), and a flight whose hop is not drawn any more (a collapsed deck, a worker hidden by the cap) is dropped at the next refresh.
- While a flight runs, every 12th frame asks `$.ui.panes()`, so an Escape close stops the animation within about a second. The poll tick stops the rest.
- A hop that is not drawn (a collapsed deck, a worker hidden by cap mode, an unknown id) has no flight. A message makes its deck recent, so the deck opens in the same refresh.
- Collapse rule: no message for 10 minutes, no waiting or stopped agent, and not a remote deck. Cap mode never collapses, shows 2 workers per deck (waiting, stopped, working first, then idle) and a `+N more` line.
- `/quarterdeck cap` and `/quarterdeck collapse` store the mode with `$.store` under `mode` and redraw at once. They do not open or close the pane. Any other argument answers with a usage line.

## Colour preset notes (group 3)

- `hooks/theme.js` is pure data: for each of 7 roles (working, idle, waiting, stopped, down, up, lane) a Text colour (a name follows the person's terminal palette, hex is exact) and the same colour as an RGB number for Raster cells. The marks live in `layout.js` and never change with a preset. The default preset keeps the earlier named colours.
- The preset reaches every colour through one `theme` argument: `stationParts` and `logParts` (marks), `makeFlight` (dot colour), `paintTriplets` (lane colour and the trail mix). `register.js` holds the module `theme`, set at `session.start` from `$.store.get('colours')` (a value that names no preset gives the default) and by `applyColours`.
- `/quarterdeck-settings` with no argument opens the pane `quarterdeck-settings` (`focus`, `closeOnEscape`, `PICKER_ROWS` rows, 36 after round 3: a test counts the drawn rows). The pane has the Colours and Motion sections, the sample and the `Legend…` button, and the presets are plain `Button`s. The arrow keys move the focus ring, the `ui.focus` hook sets the highlighted preset and redraws the sample, and Enter runs the button's `onPress`, which stores the preset, applies it and closes the pane.
- The sample is `quarterdeck()` itself over an invented crew (2 mates, 3 workers: working, waiting, stopped, idle) with one flight of each direction frozen in the air, so it cannot drift from the real drawing. (Round 3: the sample blinks its receiver for the highlighted blink time on its own `Blinker` timer, which stops when the pane closes by Enter, a repeat command, or Escape.) (superseded in round 5 group 2: the sample is 4 lines, see "Round 5 notes")
- `applyColours` recolours the flights in the air (a new `color` on each) and redraws, so a change shows at once, also during the demo. The demo reads the same `theme`, and drawing it writes nothing.
- The only write is `$.store.set('colours', name)`. A name argument and Enter both write that one key. Nothing else changes: no record, message or tmux window.
- Why a Button list and not a `Select`: a `Button` keeps the ring on the row, `autoFocus` puts it on the saved preset, and the press chain is the documented Enter path.

## Round 2 notes (lane graph and junction)

- Gutter: `n + 4` columns. A mate row is `│`×c, `╰`, `─`, the junction `┬` at column n + 1, `─` (the stub into the station) and one blank. A worker row is `├─` (the last `└─`) under the `┬`, then blanks. A deck with no worker line (collapsed, or no workers) draws the junction as `─`, because a `┬` with nothing below it would be a branch to nowhere. Lanes are drawn up to 34 mates at 50 columns (8 at 24).
- `hooks/lanes.js` holds the lane graph: `Lane` (a run of cells, glyphs from the directions each cell joins, rounded corners), `Junction` (a cell with joins and a stub, square glyphs) and `LaneGraph` (built from the plan's decks, draws the rows and routes a hop). `plan()` builds it, `flightPath` asks it, so there is one cell grid and one source of rows and paths.
- Diagnosis of the pause. The round 1 pane already draws one Raster `lanes`, so the separate-canvas cause named in the feedback did not apply. What the old paths did: the hop into a mate ended on the `╮` and the next hop started on the same `╮`. A relay stood on that cell for two frames (the arrival frame and the birth frame of the next hop), and the next hop was born at the next refresh, so the dot waited at the corner. The graph fixes both: a hop ends on its receiver's cell and starts on the cell after its sender's, so a `┬` is on one hop only, and a hop whose sender is the receiver of a flight still in the air of the same direction starts on the frame after that flight arrives (`startPos`, a negative `pos` means not started yet). The pause existed in both directions. It is most visible in green, because the demo and the live reports relay up (worker, then mate, then firstmate) with the second hop close behind the first.
- A message still flies one hop. The relay is two messages. Only their start is joined.
- Fix of the group 1 review. (F1) A relay joins its source only when both reach one refresh, so the demo script now gives each relay the second of the message it passes on (13.0, 10.8, 15.2, 17.5, 36.0, 37.6, 42.0). Before, the relay came 0.7 to 1.2 s later, after the first dot had gone, and the junction stayed dark. The live pane joins relays inside one 2 s poll. A mate that relays later is a separate flight, as it must be. (F2) `scheduleRelays` orders the flights oldest first and, at equal times, the hop nearer the sender first, so a down relay in the same second is joined like an up one. (F3) A waiting relay is set again at every refresh, so a layout change in the air keeps it on the frame after its source arrives. A test replays the demo relays through the mod and asserts one head on every frame, one cell per step.

## Component classes (round 2, group 2)

- A pure refactor: no behaviour changed, and no existing test was edited (the 156 tests of the group 1 fix pass unchanged).
- `draw.js`: `Pane` (holds the view and its plan, draws the head, the firstmate station, the lanes beside the decks and the log), `Deck` (the text lines of one second mate, or its collapsed line), `Station` (one station line) and `LogRow` (one message row). Each takes the element table `ui` and draws itself with `draw(ui, ...)`. `quarterdeck(ui, view)` stays as `new Pane(view).draw(ui)`.
- `lanes.js`: `Lane`, `Junction` and `LaneGraph` (draw the rows, route a hop).
- `anim.js`: `Flight` (the dot, its trail and its cells): `step`, `gone`, `recolour`, `follow` (a layout change) and `paint`. `makeFlight` and `paintTriplets` stay as thin functions over it.
- `register.js` keeps the module state and the hooks, because the mods validator needs every function that takes `$` at the top level of a file. `layout.js` (plan, text fitting), `feed.js`, `reader.js`, `theme.js` and `demo.js` stay pure modules.

## Colour notes (round 2, group 3)

- The default instruction colour is blue `#87afff` (a hex value, exact on every terminal, where the name `blue` follows the person's palette and is often too dark). Reports stay green. `high-contrast` takes a light blue `#87d7ff` for instructions (it stays apart from the default, magenta reports as before). A first pick, `#00afff`, collapsed with the magenta for deuteranopia (CIELAB distance 1), so a test now pins the distance of every preset's pair, also with deuteranopia simulated. The report colour is the exact `#00d75f` and no longer the name `green`, so the legend matches the dots. `colour-blind` (yellow and bluish green) and `monochrome` keep their pairs, because both directions stay distinct there. The colour-blind rule (6 distinct colours, no red-green pair) is still checked by a test.
- The header legend is drawn in the preset's direction colours (`▼ instruction` in the instruction colour, `▲ report` in the report colour). It was dim gray, so it explained the log arrows but not the dots on the lanes. `monochrome` draws both in its gray shades.
- Cleanup of the group 2 review: stale comments fixed (F2), and the dead `isGone` and `remap` wrappers removed with the per-frame flight copy in `paintTriplets` (F1). The settings sample now builds its flights as `Flight` objects. Edits to existing tests were minimal: `flight.test.ts` calls `f.gone` and `f.follow` instead of the wrappers and builds its flights with `Object.assign`, and the cyan assertions in 5 test files name blue.

## Identity colour notes (round 2, group 4)

- `theme.js` gives each preset an `identity` palette (Text colour and rgb for each entry) and `identityOf(theme, i)`, which cycles it by deck order and gives null for an empty palette. Default: magenta, orange, violet, pink, tan (the captain's values). `high-contrast`: amber, purple, pink, aqua, sand, bright and apart from its state and direction colours for normal vision (a test requires a CIELAB distance of 30). `colour-blind`: blue `#3070f0`, burnt orange, mint, lime, aqua, picked by a search over the sRGB cube so that every entry is at least 17 (CIELAB, with protanopia and deuteranopia simulated) from every state, direction and lane colour of its preset and from every other entry; the first pick (vermillion, lavender, sand, blue, grey-teal) failed this for lavender against the working colour (distance 5 for deuteranopia). A test holds the three views to 17, and no entry is pure red, pure green or a green hue without blue. `high-contrast` keeps its bright palette: its roles already use pure green, yellow, red, white and magenta, so no palette is also apart for colour blindness, and the `colour-blind` preset is the one for that. `monochrome`: none. A test checks that no palette entry equals a role colour of its preset.
- Where it goes: the mate name (`Station` takes an `identity` option and `Deck` passes the colour of its index), and the junction cells of the deck: the `┬` (or the plain `─` of a deck with no worker line), its stub and the `├─` and `└─` of its workers. `LaneGraph.colours(theme)` gives the colour of every lane cell: the lane colour, and the identity colour on those junction cells. The lanes keep the lane colour.
- Flights: `Flight.paint` fades the trail into the base colour of the cell it is on, so a dot crossing an identity junction is blue or green, its trail fades into the identity colour, and the cell is the identity colour again after the trail has left. The Raster drawing, the blit of every frame (`register.js` asks the graph for the colours) and the picker sample all use the same colours.
- A collapsed deck draws its one line with the name in the identity colour (bold, as in an open deck) and the rest dim, so the name and the junction still agree. WHERE the preset has no identity palette, or the line was cut inside the name, the whole line stays dim.

## Legend notes (round 2, group 5)

- `Legend` (settings.js) draws the 12 rows of the legend and a `── legend` rule under the sample, from the highlighted preset: state marks in their state colours, `▼` and `▲` in the direction colours, two dot rows (`●•∙·` with the head in the full colour and the trail faded into the lane colour, as `Flight.paint` mixes them, through `trailColours` in anim.js), the junction `┬─` and the first name in the identity colour of deck 0, and the lane in the lane colour. A preset without an identity palette draws the name plain and says `no colour of its own here`.
- Every row is cut by display width with `fitSegments` and keeps `truncate-end`. The legend is the last child of the picker, after the buttons and the sample, so a pane that is too short cuts from the bottom. `PICKER_ROWS` is 37 (24 plus the 13 legend lines).
- The legend text is invented (`alpha-mate`, meanings).

## Layouts

The plugin name is `firstmate-quarterdeck` in both layouts. The build used the marketplace `firstmate-mods`. After the move, the plugin is listed in the `hoang-ai-skills` marketplace of the ai-skills repository. Firstmate home paths come from `FM_QUARTERDECK_HOME` only (no default), never from a path relative to the mod folder.

| | Today (in this repository) | After the move |
|---|---|---|
| Plugin folder | `mods/quarterdeck` | `plugins/firstmate-quarterdeck` of the ai-skills repository |
| Marketplace file | `mods/.claude-plugin/marketplace.json` | `.claude-plugin/marketplace.json` at the ai-skills root |
| Plugin `source` | `./quarterdeck` | `./plugins/firstmate-quarterdeck` |
| Directory source | `./mods` (relative to the project) | `<absolute path of the ai-skills clone>` |

The real path appears only in the settings edit of the firstmate repository.

Settings entries today (inside this repository). Put `env` in the local settings file. Put the marketplace and plugin entries in the shared settings file.

Shared file (`.claude/settings.json`):

```json
{
  "extraKnownMarketplaces": {
    "firstmate-mods": { "source": { "source": "directory", "path": "./mods" } }
  },
  "enabledPlugins": { "firstmate-quarterdeck@firstmate-mods": true }
}
```

Local file (`.claude/settings.local.json`):

```json
{
  "env": { "FM_QUARTERDECK": "1" }
}
```

Settings entries after the move. The shared file holds the marketplace and plugin entries, and the local file holds `env`.

Shared file:

```json
{
  "extraKnownMarketplaces": {
    "hoang-ai-skills": {
      "source": { "source": "directory", "path": "<absolute path of the ai-skills clone>" }
    }
  },
  "enabledPlugins": { "firstmate-quarterdeck@hoang-ai-skills": true }
}
```

Local file:

```json
{
  "env": { "FM_QUARTERDECK": "1" }
}
```

The captain must trust the folder once, because Claude Code applies `extraKnownMarketplaces` and most `env` values only in a trusted folder.

Fallback load path: `claude --plugin-dir <absolute path to the plugin folder>`.

## Task 1.1 result

Checked on Claude Code 2.1.301, with a copy of the plugin in a directory outside the repository (the after-move layout: `.claude-plugin/marketplace.json` and `.claude-plugin/plugin.json` at the root, plugin `source` `./`).

- Verified: `claude plugin validate` passes for the outside directory, and its 90 tests pass there.
- Verified: `claude --plugin-dir <absolute outside directory>` loads the plugin. `/quarterdeck cap` answered `quarterdeck: cap mode, 2 workers per deck`, so the command registers under its plain name `/quarterdeck`.
- Verified: with an isolated config directory, `claude plugin marketplace add <absolute outside directory>` and `claude plugin install firstmate-quarterdeck@firstmate-mods` succeed, and `claude plugin list` shows the plugin enabled, read from that directory.
- Verified: the `env` block of a project `.claude/settings.json` reaches `$.env.get`. A session started with no `FM_QUARTERDECK` in its process environment and with the block present answered the command. The same session without the block did not know `/quarterdeck`.
- Not verified: the settings-driven registration itself (`extraKnownMarketplaces` plus `enabledPlugins` in a project settings file). Under an isolated config, `claude plugin list` did not show the plugin from those keys alone, and an interactive check needs a login and a trust prompt that would write the captain's own plugin configuration. The captain's session shows whether it loads. The fallback `claude --plugin-dir <absolute path>` is verified.
- Side effect to know: the check of `/quarterdeck cap` and `/quarterdeck collapse` wrote the mod's own store entry `mode` in the captain's Claude Code plugin data. It was left at `collapse`, the default.

## Task 6.2 result

Checked in a real interactive Claude Code 2.1.301 session in a private `tmux` server (terminal 110 to 160 columns), with a synthetic firstmate home (3 second mates, 7 workers) and synthetic `tmux` windows. Nothing of the captain's fleet was read.

- Opening: `/quarterdeck` opens the pane. The firstmate station, the spine, the bordered decks with their branches, and the 5-row message log draw. Marks and colours show working, waiting (`◆`) and stopped (`✖`, a worker whose window is gone).
- Width: the host decides the pane width. In this build the body was 45 columns at 110, 120, 140 and 160 terminal columns, whatever `columns` was asked (50, 55 or 70). The host types say why: `columns` is honoured only while the pane docks beside a fullscreen transcript, and the inline block ignores it. The mod therefore draws to the `bodyColumns` its render props report, at most 50, and cuts every line by display width. At 45 columns no line was cut by the host. The 50-column drawing is pinned by tests at `cols` 50 and by the width tests down to 24. A real 50-column body was not seen, and the docked fullscreen case was not tried.
- Flights: a new steer and a new worker report flew at the same time, each as a dot with a fading trail along its own path (down the spine into the deck, up the branch), then the path stayed bold and returned to normal about 3 s later. The new log rows and the station ages updated.
- Modes: stored mode `cap` showed 2 workers per deck and `+1 more`. `/quarterdeck collapse` drew the quiet deck as `gamma-mate ▸ 1 worker · quiet 3h`.
- Close: `/quarterdeck` a second time closes the pane, and `tmux` was not called again for 7 s. A reopen worked. Escape closes the pane and `tmux` was not called again for 13 s. Whether the engine fires `ui.close` on Escape was not separated from the next poll tick stopping the timer. Both stop it.
- View only: the mod made no record write. The validator lists no write call, and the tests assert none.

## Demo notes (superseded by "Mock data source and demo" below: the crew-level demo is deleted)

- `/quarterdeck-demo` is a separate command next to `/quarterdeck`. It opens the same pane id, so one close path (second command, Escape, `/quarterdeck`) stops either view.
- `hooks/demo.js` is pure data (an invented crew of 3 second mates and 8 workers, and a 60 s script) with `demoView(base, now)`, which returns the `buildCrew` shape plus the script's mode and the time. `startDemo($, apply, isUp)` is the timeline player on `$.clock`. It returns its handle at once and cancels itself when `isUp` says the pane is gone.
- `register.js` calls the same `ingest` as the live poll (diff, plan, flights), then redraws. Only the source of the crew differs. The demo reads no file and runs no command.
- The demo refresh is 500 ms (`TICK_MS`), not the live 2 s. The poll keeps one flight per Raster and direction in a refresh, so flights on one path need separate refreshes. Same-path events are at least 0.8 s apart, so no scripted flight is dropped. A test checks this for a full pass.
- The quiet deck is scripted without a virtual clock: what gamma-mate sent before second 30 ages 12 min between second 30 and second 34. A later message is not aged, so a flight at second 57 reopens the deck as in the live pane.
- The script mode (cap from second 40 to 52) lives in the drawing only. The module `mode` and the store are not touched, so `/quarterdeck cap` and `/quarterdeck collapse` answer "the demo is running" while the demo runs.
- `/quarterdeck` while the demo runs closes the demo and opens the live pane. `/quarterdeck-demo` while the live pane is open closes it and starts the demo.

## Demo result

Note: the spine, branch and bold-path observations below describe the build before feedback round 1. Groups 1 and 2 replaced the spine and branches with lanes and removed the bold path (task 8.4).

Checked in a real interactive Claude Code 2.1.302 session in a private `tmux -L` server (130 columns, 50 rows), started as `FM_QUARTERDECK=1 claude --plugin-dir <absolute plugin path>` with `FM_QUARTERDECK_HOME` unset, from an empty working directory. Snapshots (plain and with colour codes, every 0.5 s and 0.25 s) are in the task data folder, not in the repository. No firstmate record was read. `/quarterdeck cap` and `/quarterdeck collapse` were not run while no demo ran. The only mode command sent was `/quarterdeck cap` during the demo, which was refused. I did not locate the mod's store file, so I did not read it back. Nothing in the demo path calls `$.store.set`, and a test asserts the stored mode survives a demo.

Seen:
- Opening: `/quarterdeck-demo` opened the pane with 3 open decks (alpha-mate with 4 workers, beta-mate with 2, gamma-mate with 2), without `FM_QUARTERDECK_HOME`. The body was 45 columns wide, as in task 6.2.
- Cyan flights down: the first instruction (`backoff option A`) showed as a dot with a fading trail (`●`, `•`, `∙`, `·`) on the spine, in colour 38;5;45 (cyan) in the colour capture. The log row `firstmate ▼ alpha-mate` appeared.
- Green flights up: reports showed dots in colour 38;5;41 (green) on a deck branch and on the spine. I did not match each dot to its message by eye. Direction and colour per message are pinned by the tests.
- Bold paths: heavy glyphs (`┃ ┣ ┏ ┗ ━`) appeared on the spine and branches after a flight, in cyan or green, and returned to light glyphs. I did not time the 3 s with a stopwatch. The tests pin it.
- State cycling: `●` working, `○` idle, `◆` waiting (alpha-worker-3 at about 13 s and alpha-worker-4 at about 41 s), `✖` stopped (beta-worker-2, 9 snapshots).
- Quiet collapse: gamma-mate showed ages `2m` and then `12m` in the station lines, and then the deck drew as the one line `gamma-mate ▸ 2 workers · quiet 12m`.
- Cap mode: alpha-mate showed 2 workers (`alpha-worker-4` waiting, `alpha-worker-2` working) and `+2 more`, and gamma-mate was open again. Then collapse mode returned and gamma-mate collapsed again.
- Reopen and loop: the message to gamma-mate at about 57 s reopened its deck with a bold spine path, and the script restarted from idle stations with the log kept.
- Log: the 5 newest rows, newest first, filled during the pass.
- Toggles: a repeat `/quarterdeck-demo` closed the pane. Escape closed it and `/quarterdeck-demo` after it started a fresh pass. `/quarterdeck` during the demo closed the demo and showed the live pane (the "set FM_QUARTERDECK_HOME" line, since no home was set). `/quarterdeck-demo` during the live pane closed it and ran the demo. `/quarterdeck cap` during the demo answered "the demo is running, close it first".

Not seen:
- A 50-column body (the host gave 45) and the docked fullscreen case.
- A pixel-level check of each flight's frame count and each 3 s timer. The tests with `mock.clock` cover them.
- The live pane reading real records after a demo (no firstmate home was set in this run). The command tests cover that with a synthetic home.

## Round 1 live result

Checked in a real interactive Claude Code 2.1.302 session in a private `tmux -L` server (130 columns, 50 rows), started as `FM_QUARTERDECK=1 claude --plugin-dir <absolute plugin path>` from an empty directory, on the branch after the group 3 review fixes. The live pane read a synthetic firstmate home (1 second mate, 2 workers) in the task data folder. No record of the captain's fleet was read. Snapshots (plain and with colour codes) are in the task data folder, not in the repository. The terminal gave a docked pane (the host body was 45 columns, as before).

Seen:
- Lanes in `/quarterdeck-demo`: `││││`, `│││╰─╮ ● alpha-mate`, `│││  ├─ ○ alpha-worker-1` and so on, `││╰──╮ ○ beta-mate`, `│╰───╮ ○ gamma-mate` (the first `│` is the pane border). Each lane turns right at its mate and ends in `╮`, as in the captain's example. The demo flights ran down a lane (`│╰·∙•●`) and from the `╮` to a worker line (`╰─●`, `└·`).
- Live pane lanes with one second mate: `││`, `│╰─╮ ✖ alpha-mate`, `│  ├─`, `│  └─` (the marks are `✖` because the synthetic windows do not exist in the private `tmux` server).
- Flights on the live pane: a new steer and a new worker report flew together as dots with fading trails (`•●●`, `•∙`, then `·∙∙`), and 0.4 s later the lane was thin again (`╰─╮`, `├─`). No heavy glyph and no coloured lane was seen after arrival.
- No record write: only the two files the test itself edited changed in the synthetic home (checked by hash before and after).
- Picker: `/quarterdeck-configure` opened a pane with 4 buttons, the saved one marked `(saved)`, and a sample under a `── sample: default ──` line. Down moved the focus ring (the row shows inverse) and the sample line changed to `sample: high-contrast` and then `sample: colour-blind safe`: the sample follows the real ring, so the `ui.focus` hook fires for the person's arrow keys in this build. Enter on `colour-blind safe` saved it and closed the picker, and the demo drew in it. Escape closed the picker with no change.
- Colour: the sample and the panes drew the hex colours (256-colour approximations in `tmux`): colour-blind working `38;5;117`, waiting `38;5;214`, stopped `38;5;175`, instruction mark `38;5;221`.
- Restart: after `/exit` and a new session, the live pane drew the stored `colour-blind` preset (stopped mark `38;5;175`). `/quarterdeck-configure default` answered `quarterdeck: colours set to default` and the pane recoloured at once (stopped mark `38;5;168`). `/quarterdeck-configure neon` answered the usage line. The stored choice was left at `default`.

Not seen:
- A 50-column body (the host gave 45), the docked fullscreen case, and a pixel-level frame count.
- A crew wider than the lane cap: the tests cover it.
- A light terminal theme: the presets assume a dark background.

## Round 2 live result

Checked in a real interactive Claude Code 2.1.302 session in a private `tmux -L` server (130 columns, 60 rows), started as `FM_QUARTERDECK=1 claude --plugin-dir <absolute plugin path>` from an empty directory, on the branch after group 5. The terminal gave the docked pane (host body 45 columns, as before). The demo ran with no `FM_QUARTERDECK_HOME`. The live pane read a synthetic firstmate home (2 second mates, 3 workers) in the task data folder. No record of the captain's fleet was read. Frames were captured with `tmux capture-pane -e` about every 47 ms (857 frames in 40 s for the demo, 345 in 16 s for the live pane) and analysed by script: the cell of every dot head, its colour and the time it first and last showed. Frames and scripts are in the task data folder, not in the repository. The picker was closed with Escape each time, so the stored preset was not written.

Seen:
- Junction: the lanes drew `││╰─┬─ ○ alpha-mate`, `││  ├─  ○ alpha-worker-1`, `│╰──┬─ ○ beta-mate` and `╰───┬─ ○ gamma-mate`, with the workers under each `┬` and the lane going on into the station, in the demo and in the live pane.
- A green report crossing a junction without a pause (demo, second 13.0, `alpha-worker-3 > alpha-mate > firstmate`): the head showed on 8 cells in order, each cell on the next frames. Coordinates are screen rows and columns inside the pane (the lane Raster row is the screen row minus 3, so the `┬` of alpha-mate is at screen (4,4) and Raster row 1). The cells and the times each first showed: worker stub (7,5) 13.05, `├` (7,4) 13.15, (6,4) 13.23, (5,4) 13.28, **the `┬` at (4,4) 13.38**, (4,3) 13.46, the corner (4,2) 13.56, the lane (3,2) 13.64. The gaps between first sightings are 100, 80, 50, 100, 80, 100 and 80 ms (mean 84 ms, the 83 ms frame seen through a 47 ms capture). No cell twice, no jump, no empty frame between the first and the last. The `┬` showed no longer than its neighbours. The same held for the other up relays: second 11.07 (`gamma-worker-2`, 17 cells across the whole lane, every step adjacent), second 15.55 (13 cells) and second 37.69 (7 cells).
- The down relays walked the same way in blue: second 17.59 (`firstmate > alpha-mate > alpha-worker-3`, 8 cells over the `┬` at (4,4) 17.82 to 17.87) and second 36.17 (7 cells).
- Live pane: a worker report and its mate's report written in one second showed as one green dot (6 cells, 3.45 to 3.89 s after the write: `├`, `┬`, `─`, `╰`, `│`) with no gap, and an instruction and its relay as one blue dot (9.42 to 9.88 s). Every step was on the cell next to the one before.
- Colours (256-colour approximations): instruction dots and the `▼` in blue (`38;5;69` and `38;5;111`), report dots in green (`38;5;41`). The header legend drew `▼ instruction` in blue and `▲ report` in green. Identity: alpha-mate, beta-mate and gamma-mate with their `┬`, stubs and `├─`/`└─` in magenta (`38;5;170`), orange (`38;5;208`) and violet (`38;5;141`) while the lane and the state marks kept gray and green.
- Picker and legend: `/quarterdeck-configure` showed the 4 presets, the sample, a `── legend` rule and 12 rows, from `⎈  firstmate` to `alpha-mate  name colour = its deck`. Down moved the ring and the legend recoloured at each step: `default` (instruction mark `38;5;111`, report `38;5;42`, name magenta), `high-contrast` (report `38;5;201`, name amber), `colour-blind safe` (instruction `38;5;221`, report `38;5;36`; the name was vermillion in this run, and the palette changed afterwards) and `monochrome` (gray marks, `alpha-mate  no colour of its own here`).

- Quiet deck and short pane (second run, after the fix of the group 4 to 6 review, 130 by 30): the demo at second 37 drew `gamma-mate ▸ 2 workers · quiet 12m` with the name in violet (`38;5;147`) beside its violet junction (`38;5;141`) and the rest dim. The picker in a 30-row pane showed the title, hint, 4 presets, the sample, the messages and the `── legend` rule with its first 2 rows (`⎈  firstmate`, `●  working`) and cut the other 10 legend rows at the bottom. The presets and the sample stayed whole.

Not seen:
- A 50-column body (the host gave 45) and the docked fullscreen case.
- A light terminal theme (the presets assume a dark background).
- The picker's Enter, which writes the store, was not pressed in this run (the tests cover it).


## Round 3 notes

- Group 1, rename (no behaviour change): `/quarterdeck-configure` is now `/quarterdeck-settings`, with no alias for the old name. `hooks/configure.js` is `hooks/settings.js`, `CONFIGURE_PANE` is `SETTINGS_PANE`, `configurePane` is `settingsPane`, the pane id is `quarterdeck-settings` and `tests/configure.test.ts` is `tests/settings.test.ts`. The store key stays `colours`, so a saved preset stays readable and no migration is needed.
- The dated live results of rounds 1 and 2 and the task lines before group 7 keep the old name `/quarterdeck-configure`: it was the name at the time.
- Group 2, blink engine and receiver rule: `hooks/blink.js` holds the pure `Blinks` state (the start time per receiver id) and the choices. The phase is read from the elapsed time: reverse video while the elapsed time is below the blink time and its 250 ms step is even, normal otherwise. Every choice is a multiple of 250 ms, so every blink ends on normal. A new arrival sets the start time again.
- The arrival is the step of the flight that reaches its last cell: `Flight.step()` returns true once, and `register.js` calls `arrive($, msg.to)`. A flight that follows a new layout keeps its `arrived` flag, so it does not blink twice. A flight whose hop is not drawn never arrives, so a deck that stays collapsed does not blink.
- Fix of the group 2 review (F1 to F3): one timer serves all receivers, not one per receiver. `scheduleBlink` sets one `$.clock.after` to the next change of any blinking receiver (`Blinks.untilNext`), so each step falls 250 ms after its own arrival, and each wake calls `ui.invalidate` once. The drawing reads the phase at `blinkNow`, the time of the last arrival or wake, so a late or skipped timer call cannot shift the phase (the phase is the elapsed time, not a tick count) and a jump past the end gives normal. A frame timer of 83 ms exists only while a flight flies, and the blink outlives the flight, so the blink could not use the frame timer. `stopPolling` cancels the timer.
- The name is drawn by `Station` with the `inverse` Text prop on the name segment only. The view passes `reversed(id)`. The blink time is read from the store key `blink` at session start (2 s when absent or invalid). The settings pane gets the row in a later group.
- Group 3, state of each agent (captain bug: wrong `◆`): the feed took the current state from the status log, which firstmate documents as a sparse event log. Four causes: an open key or an old `blocked` line outlived `done`, `feed.js` copied a worker's open decision to its mate, a busy agent with a question showed `◆` only, and the activity of a mate and a worker came from the log. Now `parseBusyState` (`feed.js`) reads `state/<id>.busy-state` (the reader reads it per id in every home: no process, no write). The status log keeps only the open decisions (`needs-decision` and `resolved`; `done`, `failed` and `cancelled` close all) and the fallback activity when there is no usable record. The order is stopped, waiting, working, idle. The check of `gen` and `seq` is left to firstmate (the mod only reads the state and the event). A busy agent with `◆` shows `◆` only (the question is in the desk text). The legend row says `waiting for your answer`.
- Group 3b, stable order of workers (captain bug: workers flip up and down). Cause, checked in the code and the same as reported: `readHome` in `reader.js` fills `out.meta` inside `Promise.all`, so the keys are inserted in the order the reads finish, and `buildCrew` took the worker order from `Object.keys(wHome.meta)`, which changes between 2 s polls. The feed owns the order now: `byDispatch` sorts by the epoch of the `spawn_gen` meta field (`s<epoch>.<pid>.<n>`, the only time field in a meta), then by id, and a worker without a usable `spawn_gen` comes last, by id. The decks come from the second-mate list file, so their order is stable and was left as it is. A test feeds 3 and 4 workers in every key order (24 orders) and expects one output, and another delays one read so that the real reader fills the keys in the other order. Removing the sort makes 3 tests fail.
- Group 4, settings pane: the title is `⎈ QUARTERDECK SETTINGS` (pane title `Quarterdeck settings`), and the pane has the sections `Colours` and `Motion` (dim rules with the title). A later setting is one more `choiceRow` in a section, or one more section. The Blink row is five `Button`s in a `Box` row with the label `Blink`, keyed `blink:<name>`. Enter saves and closes, as a preset does, so a pane visit changes one setting. The sample blinks `alpha-mate` for the highlighted time through its own `Blinker` (the live pane has another), restarted when the pane opens and when the ring moves onto a blink choice. The sample line reads `sample: <preset> · blink <choice>`. The legend stays after the sample (the captain may ask for it first later). `PICKER_ROWS` is 40.
- `Blinker` holds the state of one drawing (the `Blinks`, the time of the last arrival or wake, the timer). `arrive` and `schedule` are plain functions of `register.js` because the plugin check rejects `$` passed to a method.
- Group 4b, Refresh row (captain addition): `hooks/refresh.js` holds the choices (`1s`, `2s`, `5s`, `10s`), the default `2s` and `longestWait` (superseded in round 5: the note and `longestWait` are removed, see "Round 5 notes"). `register.js` keeps the active period in `pollMs`. Each poll first compares it with the saved choice and, when they differ, cancels the poll timer and sets `$.clock.every` again at the new period, so a change applies at the next refresh with no reopen: the next read still comes at the old rhythm, and the reads after it are at the new one. Nothing else reads `refresh`: the 83 ms flight frames, the 250 ms blink timer and the 500 ms demo tick have their own timers. The pane row has the same shape as the Blink row, and a dim line under it names the wait of the highlighted choice. A busy-poll guard of 10 s (`BUSY_MS`) stays the same.
- Group 11, lighter instruction blue (captain: the old blue is a bit dark): the default `down` is `#87afff` (xterm 111), where it was `#5f87ff`. Relative luminance (WCAG): `#87afff` 0.43, the old blue 0.27, the report green `#00d75f` 0.49. `#87d7ff` was not used: it reads as cyan, which the captain dropped. The other presets were checked for the same fault: `high-contrast` instruction `#87d7ff` 0.61, `colour-blind` `#f0e442` 0.74 and `monochrome` `#ffffff` 1.00, so none changes. The distance (CIELAB) of instruction and report is 118.5 in the default preset. The identity palette was not changed, as the captain's values stay until the captain picks: violet `#af87ff` is 35.0 from the new blue (it was 20.7 from the old one, so it is further apart now), magenta `#d75fd7` is 56.6, pink `#ff5f87` 79.1, tan `#d7af87` 69.9 and orange `#ff8700` 122.9. Violet is the closest pair and is the one to change if the captain wants more room. A test holds the new value, its lightness and the lightness floor of every preset.
- Group 12, no `FM_QUARTERDECK_HOME`, and a warning outside a firstmate home (captain: do we really need this env var? Then: detect the directory). The mods API gives the session working directory: `SessionStartInput.cwd` and `$.session.cwd()` (an absolute path, read in `claude-code/index.d.ts`). `findHome` in `register.js` reads it at the session start and each time the live pane opens, because `/cd` may move a session, and takes it as the firstmate home when `bin/fm-session-start.sh` and `AGENTS.md` exist in it (two `$.fs.exists` calls, no other read). A second mate home counts: with no `data/secondmates.md`, `readSelf` in `reader.js` shows the records of that home as one deck named after the directory, with the agents of its `state/` as workers (the firstmate row has no records of its own there). A home whose list file is briefly unreadable on the very first read would show as such a deck until the next read: the list file always exists in a firstmate home, and a good read is cached.
- `FM_QUARTERDECK=1` stays the on switch (the captain's decision, which replaced an earlier plan to drop it). Where the directory is no firstmate home, the live pane stays off: one toast at the session start (`$.ui.toast`, once per session, never stdout, which would break the screen) and the pane line `quarterdeck is off: <dir> is not a firstmate home`, cut to the pane width with `fit`. `/quarterdeck-demo` and `/quarterdeck-settings` work anywhere. The local settings file needs only `"env": { "FM_QUARTERDECK": "1" }`. The main firstmate removes `FM_QUARTERDECK_HOME` from its own `.claude/settings.local.json`.
- Fix of the bug review (F1 to F4). F1: in cap mode `plan` picks the workers to show by urgency and then draws them in the feed order (`keep` set and a filter), so a state change moves no worker. F2: `text(..., fresh)` in `reader.js` treats a busy-state file that does not exist as missing and drops the cached text, because firstmate deletes the record when it retires an agent. A read that fails still keeps the last text. F3: `parseBusyState` mirrors `fm_busy_record_read`: exactly one line, `v1`, only the known fields, tokens in `A-Za-z0-9._-`, numeric `seq` and `ts`, a state of busy, idle or unknown, and a `gen` equal to the agent's `busy_gen` meta field when there is one (the meta field equals the `busy-gen` sidecar in the real home). The mod does not check the source against the harness table, and it adds no age limit: firstmate's one-hour bound is the watcher's rule for liveness and not a rule of the classifier. F4: `firstmateOf` takes `state/firstmate.busy-state` when it exists and is valid, and the message recency otherwise. No such record exists in the home today, so the row still follows the recency, and the reader and the row are ready for a record. Also confirmed: the blink review fix (F1 to F3 of the group 2 review) is on the branch as commit `73e13e6`.
- Group 14, demo wrap-up: the demo goes through the same `ingest`, frames and `arrive` as the live pane, so each demo arrival blinks its receiver for the stored blink time with no demo code. A test samples the first 10 s of the script every 50 ms and checks that the receivers (second mates and a worker) blink in periods of at most 250 ms and end normal. The demo tests run in a plain directory (`cwd` `/work`), because the demo needs no home.
- Found in the live run: with the ring on the Blink choice `off`, the sample line kept naming the old time, because `arrive` returned before `ui.invalidate` when no name blinks. `arrive` now always asks for a draw, and a test holds it. The command description of `/quarterdeck-settings` named only the colours and now says `Open the quarterdeck settings`.

## Data source seam (round 3, group 15)

- `hooks/source.js` holds the seam. A data source is `{ read(): Promise<files> }`, and `files` is the `buildCrew` input. `fileSource($, root, cache)` wraps the reader, so the live pane reads what it read before. The `cache` stays in `register.js` so the last good text survives a close and an open.
- `register.js` has one `startPane($, source, interval)`. `interval` is a function, asked at each refresh, so the live pane takes a new Refresh setting at its next poll and a fixed source (the demo) keeps its own. `startPolling` is `startPane` with `fileSource` and the stored refresh. Nothing else in `register.js` reads files.
- The seam is its own commit and changes no behaviour: the 240 earlier tests ran unchanged.

## Mock data source and demo (round 3, group 16)

- The old crew-level demo is gone: `hooks/demo.js`, `demoView` and `startDemo` are deleted, and the demo has no second drawing path. `/quarterdeck-demo` is `startPane` with `MockDataSource` and a fixed 100 ms refresh. The Refresh setting is for the live pane only.
- `hooks/scenario.js` is data only: a roster (`decks`) and events by second (`down`, `report`, `busy`, `stop`, `start`, `age`, `mode`). `TOUR` is the full tour. A new scenario is new data, and a test plays a four-line scenario to show it.
- `hooks/mock.js` has `play(scenario, baseMs, elapsedMs)`, a pure function from the scenario and the elapsed time to raw records, and `MockDataSource`, which reads the clock and calls it. Raw texts only: meta (`window`, `kind`, `busy_gen`, `spawn_gen`), status lines (`working`, `done`, `needs-decision [key=q1]`, `resolved [key=q1]`), inbox files and busy-state lines. `buildCrew`, `readStatus` and the inbox parse run unchanged on them. A test builds a live tree from the mock records and checks that the reader and the mock give the same crew.
- Timing: the mock writes whole-second `at=` values like real records, and no fractional seconds (captain: "1s is OK"). Events that must keep their order are at least 1 s apart, and a test checks that no message path gets two messages in one second. A relay is therefore a separate event 1 s after the message it passes on, and a flight no longer starts in the refresh of the message before it.
- The quiet deck has no virtual clock. The `age` event makes the records the deck wrote or received before it read 12 minutes older, so `deckLastAt` is old and the deck collapses at second 30. The step is instant, not the 4 s ramp of the old demo.
- The mode (`cap` from 40 s to 52 s) is a `mode` property of the data source, which the pane draws in place of the stored mode. It is the only thing beside `read()` that a source may give, and the store is not touched.
- The scenario plays once. After its last second the records stay as they are and nothing flies (the old demo looped). A new `/quarterdeck-demo` starts it again.
- A deck with no message counts as quiet in the feed. The scenario therefore has every agent report `standing by` at second 0, so all decks are open from the start.
- Cap mode keeps the waiting and working workers, so a message to a hidden worker draws no flight in the live pane. The scenario keeps its cap events (40 s to 52 s) on shown workers, and a test checks that every message has a drawn path.


## Round 3 live result

Run in real Claude Code 2.1.302 (`claude --plugin-dir`, `FM_QUARTERDECK=1`, a private tmux server, the pane captured every 50-100 ms and read for SGR 7 on the name cells). The home was a synthetic firstmate home with invented names. Plugin code: the head of this branch.

- Blink, live pane, default `2s`: each receiver name (a report to the second mate, a message to the firstmate row, an instruction to the second mate, an instruction to a worker) showed 4 reverse periods of about 250 ms, one every 500 ms, and was normal after 2 s.
- Blink, settings sample: with the ring on `1s` the sample showed 2 reverse periods, on `3s` 6 and on `5s` 10, each restarted by the move of the ring. On `off` it showed none.
- Blink saved: Enter on `5s` stored `blink`, and the live pane then showed 10 reverse periods over 5 s for the next message. Enter on `off` stored `off`, and the next message gave none. The store was set back to `2s` after the run.
- Refresh: with `1s` saved the changes of a status text that a writer updated every 100 ms came 0.97 to 1.02 s apart (8 gaps). After Enter on `10s` the gaps were 9.42 s (the retune at the next poll) and then 10.04 s and 10.01 s. After Enter on `2s` they were 1.95 to 2.03 s. The store was set back to `2s`.
- Directory: in a plain directory the toast `quarterdeck is off: <dir> is not a firstmate home` showed once at the session start, `/quarterdeck` showed the same text as the pane line cut at 50 columns with `…`, and `/quarterdeck-demo` still drew the invented crew. A second mate home showed its own records (one deck, its workers). The firstmate home showed the live pane.
- Order: over 31 s of live polls (299 frames, about 15 polls) with a worker status changing every 100 ms the workers of the deck were drawn in one order, and the mark row was constant.
- Demo on the mock source, refresh 100 ms: all 11 agents showed from second 0. `◆` showed for one worker from 25 s to 34.9 s, for the second mate from 26 s to 33.1 s, and for another worker from 45 s to 53.1 s, which is the scenario (answers at 33 s, 35 s and 53 s) within one 100 ms refresh. No other station showed `◆`. The workers of every deck kept their order in all 1257 frames, the stopped worker showed `✖` from 38 s to 43 s, and the quiet deck was one line from 31 s.
- Not done: the comparison of the pane marks with `bin/fm-crew-state.sh` for each agent of the real home. The tool policy of the session refused to run that script over the real home's records (a production read), so no real record was read or compared. The reader's mapping is covered by the state tests on synthetic records.
- Found in this run: nothing that needed a code change. One mistake of the run itself: the settings keys must be counted per row, because the sample title keeps the last blink choice while the ring is on the Refresh row.


## Round 4 notes

- Flight end (item 1). Before, a hop with a second mate at one end ended (or started, one cell after) on the `┬` itself, so a dot to a mate stopped on the junction while a dot to a worker ran to the end of its lane. The cell of a mate is now `Junction.stub`, the `─` right of the `┬` next to the mate mark: `LaneGraph.route` ends a flight to a mate there and starts a flight from a mate there, for the firstmate hop and the worker hop, in both directions, with or without workers below.
- Relay: the flight in and the flight out of a mate now share the stub. `startPos(flights, msg, first)` starts the second flight on the frame the first arrives when the first ends on the cell where the second starts, so the dot stands on the stub once and walks on, one cell per frame: over the `┬`, onto the stub, back over the `┬`. The `┬` is on both hops of a relay now. The earlier rule that a `┬` is on one hop only is gone, because the dot has to reach the mate cell to show the stop.
- Painting: a relay shares a cell, so the trail of one flight can lie under the head of the next. `paintTriplets` paints the far trail first and the heads last, so a head is never hidden.
- Tests moved with the paths: paths end one cell later, a worker report takes 3 frames (4 cells) and 7 frames until its trail has left, the blink of a mate starts one frame later, and the demo flight check drops the hop to a worker at 7 s (the report of gamma-mate from 6 s is still on its long lane).
- Role tags (item 2). `buildCrew` knows the kind of each end of a message (the home key is the firstmate, a `secondmate` station is `sm`, a ship or scout is `w`), so it puts `fromRole` and `toRole` on the message and the log reads them, rather than guessing a role from a name. `logParts` writes `[role] ` in front of each name, only when the message has the role, and the 16-character cut of the name is made before the tag is added. The tag is plain text in the log colours. Crew lines and the collapsed deck line carry no tag.
- Dynamic width (item 3). `register.js` had `Math.min(COLUMNS, bodyColumns)`, a cap at 50 whatever the host reported. It is `bodyCols(e)` now: `max(MIN_COLS, floor(bodyColumns))`, no upper limit, used by the live pane, the demo, the no-home line and the settings pane. `COLUMNS` (50) stays the width asked at `ui.open`. What grows: the last-report text of a crew line (`stationParts` no longer cuts it at 20 characters, `fitSegments` cuts it to the line) and the log text (it was already cut to `cols`). What does not: names (16 characters, cut upstream by `shortName`), the lane gutter (`n + 4`), the flights (they walk gutter cells) and the mark columns. At 50 columns a line with a short name now shows more than 20 characters of the last report: the line is full instead of capped.
- Settings pane at any width: every text line goes through `fit(…, cols)` (title, hint, preset labels, the wait note and the sample title), and a row of choices wraps into a second row under its first choice when it is wider than the pane (`choiceRows`; the Refresh row at 24 columns is 2 rows). Every choice keeps its Button and its key. Below 24 the pane draws 24.
- Tests (`tests/width.test.ts`) at 24, 50, 77 (odd) and 140: crew lines fill the line and cut names at 16, the log fills the line, 1, 3 and 5 mates draw a gutter of `n + 4` with every deck line within `cols - gutter` and every pane line within `cols`, flights stay on gutter cells, a crew past the lane cap draws none, the settings pane and the sample fit, and the mod draws to the body width the host reports from 10 to 300 and asks for 50 at open.
- Blink speed and style (item 4). The captain found the 250 ms reverse blink too fast and too harsh. Speed is the step (`250`, `500`, `1000` ms, default 500) and style is the look (`reverse`, `pulse`, `bold`, `dim`, default `pulse`). The blink time row is unchanged and independent: every duration (1, 2, 3, 5 s) is a multiple of every step, so a blink always ends at a step edge and is normal from the blink time on, whatever the speed. With a 1000 ms step and a 1 s time the name is on for the whole time and then normal; with an odd number of steps the last step is on and the end is the cut at the blink time, which is normal.
- `Blinks` keeps `{ t, dir }` per receiver (the direction of the arriving flight) and `phase(id, now)` gives the direction while on, else null. `blinkLook` turns that into `{ style, dir }` for the drawing, with the style resolved for the preset. `Station` gets that as `reversed` (a boolean `true` is still read as reverse) and `blinkProps` maps it to the name's props: reverse `inverse`, pulse `color` of the arrow (`theme.down` or `theme.up`), bold `bold` and `underline`, dim `dimColor`. Names are bold at rest, so this style shows as the underline alone: the label says `underline` and the stored value stays `bold`.
- Monochrome: the arrow colours there are `#ffffff` and `#a0a0a0` and a mate has no identity colour, so a pulse would move between near-equal grays. The preset carries `noPulse` and `effectiveStyle` draws `pulse` as `bold` (the underline) there. A test covers the fallback in the drawing, the live pane and the sample.
- Store: `blinkSpeed` and `blinkStyle`, read at the session start with `speedName` and `styleName` (invalid or missing is the default), so a round 3 store (no such keys) loads with the new defaults and keeps its colours, mode, blink and refresh.
- Settings rows: Speed and Style are choice rows like Blink (Enter saves, applies and closes). The sample restarts when the ring moves onto a speed or a style, as it does for the blink time, and it is an instruction to `alpha-mate`, so a pulse shows the instruction colour. The picker is 39 rows at 50 columns (the Style row wraps). Under 40 columns the label of a row has its own line so a choice has the whole width.
- Settings navigation (item 5). What the API gives a pane (2.1.302 types, read for this item): the focus ring walks the pane's Buttons with Tab and the arrows, and the mod hears only `ui.focus` with the element that takes the ring and an origin, no key name or direction; a `Client` element has raw keys (`surface.onKey`: left, right, tab, shift) but only after a mouse click gives it the focus and Esc then returns the focus instead of closing; a Button `hotkey` is one digit or lowercase letter. The captain chose the ring walk, without letter hotkeys and without a client element. So Up, Down, Tab and Shift+Tab are one thing here: move to the next or previous choice in the tree order, and the hint says so: `↑↓ Tab move · Enter save · Esc close`. The live run (see Round 4 live result) showed that Left and Right are not part of it, so the hint does not name them.
- Behaviour: the `ui.focus` hook sets the highlighted value of the row the ring is on and puts every other row back to its saved value, then restarts the sample blink (so the sample shows the highlighted blink time, speed and style, and a row that is left shows its saved value again). It also keeps the key of the focused element, and the pane draws `▸` before the label of that choice row. A preset is its own row of one Button and has the engine's own focus highlight, so it has no `▸`. An engine stop (the close mark, no element) puts every row back to saved. Enter on a choice saves that one key and closes. Esc closes with nothing saved (the close hook stops the sample, and the timer stops by itself when the pane is gone without the hook).
- Labels have a marker column now (`▸ ` or two blanks), so the label column is 10 columns, and under 40 columns the label has its own line above its choices.

## Round 4 live result

Run in real Claude Code 2.1.302 (`claude --plugin-dir`, `FM_QUARTERDECK=1`, a private `tmux -L` server, the pane captured about every 20 to 50 ms with its SGR codes) from a synthetic firstmate home with invented names: three second mates (alpha-mate with 3 workers, beta-mate with 1, gamma-mate with none), the plugin code at the head of this branch after the rebase. No real task name, record or home was read. Counts and anonymised frames only.

Width (item 3):
- The host draws the pane inline in a terminal under 120 columns and docked from there. Inline, the pane body was the terminal width less the 2 columns of its frame, and the drawing used all of it: terminals of 30, 40, 60, 80, 100 and 118 columns gave bodies of 28, 38, 58, 78 and 98 columns (the 118 case docked at 50), the `── messages` rule was exactly the body width each time, and no line was wider than the body (max line width equal to the terminal width, frame included). At 100 columns the log row read `22:10 [w] alpha-worker-3 ▲ [sm] alpha-mate  pick one` whole, where the docked 50 column pane cut it as `pick …`. Docked (terminal 130 to 220 columns) the body stayed 50: the host honours the asked `columns: 50` there unless the person drags or keys the dock wider, which this run did not try. That is the case the removed cap broke: a dock the person widens now gets the whole body.
- Settings pane at bodies 26, 56 and 96 columns: every line fit. At 26 the labels `Blink`, `Speed`, `Style` and `Refresh` have their own line and the choices wrap (`off  1s  2s (saved)  3s` then `5s`), the hint is two lines, and the Style row at 56 wraps to a second row (`dim`). Not seen: a body wider than 98 columns.

Role tags (item 2), at the first frame (anonymised, the order of the log as drawn):
```
22:11 [sm] gamma-mate ▲ [fm] firstmate  hello
22:10 [w] alpha-worker-3 ▲ [sm] alpha-mate  pick one
22:10 [sm] alpha-mate ▲ [fm] firstmate  hello
22:10 [w] alpha-worker-1 ▲ [sm] alpha-mate  tests
```
The crew lines had no tag (`││╰─┬─ ○ alpha-mate  2m  hello`).

Flight end (item 1), three mates (gutter 7 columns, junction at column 4, the cell right of it at column 5). Head cells as (lane row, column), first seen at the listed times after each write (the poll sees the file up to 2 s later, frames 60 to 120 ms apart):
- Down to alpha-mate (has workers): (0,2) (1,2) (1,3) (1,4 the ┬) (1,5): ends right of the ┬, 5 cells.
- Down to gamma-mate (no workers): down lane 0 to row 7, then (7,1) to (7,4) and (7,5): ends right of the junction `─`, 13 cells.
- Up from gamma-mate: (7,5) (7,4) (7,3) (7,2) (7,1) (7,0) then up lane 0 to (0,0): starts right of the junction.
- Up from alpha-mate: (1,5) (1,4) (1,3) (1,2) (0,2).
- Worker report alpha-worker-1 to alpha-mate: (2,5) (2,4) (1,4) (1,5): ends right of the ┬ (the worker stub, the branch junction, the ┬, the stub of the mate).
- Instruction from alpha-mate to alpha-worker-1: (1,5) (1,4) (2,4) (2,5): starts right of the ┬.
Every step was on the cell next to the one before, one head on every frame. Down and up gave the same cells in reverse.

Blink speed and style (item 4), the sample of the settings pane with the blink time 2 s, each focused through the ring, counting runs of the name's SGR (every name carries the bold `1`, and the lists below leave it out: the normal look is the identity colour alone, `38;5;176`, with no other code):
- Speed 250 / 500 / 1000 ms (colour pulse): 4 / 2 / 1 on-runs of 0.27 s / 0.5 s / 1.0 s each (sampled every 20 ms plus the capture time), the last on-run ending at 1.78 s / 1.52 s / 1.02 s after the focus, then the normal look (`38;5;176`, the identity colour) for the rest of the 3.4 s. The duration is 2 s whatever the speed.
- Style at 500 ms: reverse `7`, colour pulse `38;5;147` (the instruction colour) against the identity colour, underline `4`, dim `38;5;246`. Each had 2 on-runs of 0.5 s and ended on the normal look.
- Monochrome with the saved colour pulse: the name switched between `4` and no code, so the fallback shows as the underline.
- Not seen live: a pulse in the report colour (the sample name is an instruction; the live pane's report pulse is in the tests), and a saved speed or style (Enter on those rows was covered by the tests; this run pressed Enter on the Blink row only, to put `2s` back).

Settings navigation (item 5), keys sent with `tmux send-keys` to the open settings pane (it holds the keyboard):
- Down walked the ring through every choice in the order of the pane: the 4 presets, then Blink off to 5s, Speed 250 to 1000, Style reverse to dim, Refresh 1s to 10s, 20 steps in all, and the sample title and the `▸` marker followed each step. The preview of a preset went back to the saved one on the Blink row (`sample: monochrome` then `sample: default`).
- Wrap: Down on the last choice (`10s`) went to the first (`default`), and Up on the first went to the last (`10s`). Up walked back one choice at a time, Tab went forward and Shift+Tab backward the same way (6 and 4 steps checked), and Shift+Tab from the first Blink choice went to the last preset (`monochrome`).
- Right did nothing (ring unchanged). Left was not taken by the pane: the host moved Claude Code to its background session list (Esc and Enter brought it back). So the hint names Up, Down and Tab only. This differs from the captain's wish for Left and Right as choice keys: the pane cannot take them. A side effect of this run: the Esc and Enter that brought the session back also pressed the focused Blink choice once (`1s`), which was put back to `2s`.
- Rows: when the terminal gives the pane fewer rows than its 39, the arrows scroll the pane body instead of walking the ring (at 55 terminal rows the pane showed 16 rows: three Down presses scrolled the title away and moved nothing, with or without `holdToasts`), while Tab walked the ring one choice per press in the same pane. At 120 rows the whole pane fits and the arrows walk. This is the host's rule (a pane that fits shows its arrows walking, a taller one scrolls), and the Speed and Style rows made it likelier: the pane grew from 36 to 39 rows. The hint therefore follows the window: the render props give `scroll.bodyRows`, `treeRows` counts the rows of the drawn pane, and the hint reads `Tab move · ↑↓ scroll · Enter save · Esc close` when the pane is taller than its window and `↑↓ Tab move · ...` when it fits. Checked live: `Tab move · ↑↓ scroll` at 55 terminal rows and `↑↓ Tab move` at 120. Shortening the pane so that the arrows walk at a usual terminal height is not done (the Colours and Motion rows alone are 14 rows, the sample and the legend come after them); the captain can ask for it.
- Enter on the focused Blink choice `2s` saved it and closed the pane (the store had `1s` from a stray Enter of this run, which was put back to `2s`: the store holds `blink: 2s` where it held no key before, the same value as the default).

## Round 5 notes

Aim: the settings pane draws about 15 rows, so that the host's window of about 16 rows shows all of it and Up and Down walk the ring (a taller pane scrolls with the arrows, and only Tab walks). Round 4 left it at 39 rows. The work is in three groups: the rows (group 1), the sample (group 2) and the legend (group 3).

- One row for the presets, one for Style, no wait note (group 1). A row of choices has 40 columns at 50 (the label column is 10; under 40 columns the label has its own line, and from 40 to 48 columns the choices have 30 to 38 columns, so the Preset and Style rows wrap there and the pane is 36 rows). The old marker ` (saved)` is 8 columns, so the Style row was 55 columns and the preset list could not be a row at all. The saved choice is marked `✓` (2 columns) in every row now. The Preset row uses the short texts `default`, `contrast`, `colour-blind` and `mono` (7 + 8 + 12 + 4 columns, 3 gaps of 2 and the mark: 39 of 40 columns at 50 columns and wider), and the Style row keeps `colour pulse` (39 of 40). The full preset label (`high-contrast`, `colour-blind safe`, `monochrome`) stays in the sample title and in the answer of `/quarterdeck-settings <name>`. The saved preset still holds the ring at the opening: `choiceRows` takes an `autoFocus` choice. The Preset row has the `▸` marker like every other row. The note `longest wait before a change shows: <n>s` is removed with `longestWait`, and the Refresh row has no preview in the sample (there is nothing of the sample to show for it), so the picker keeps no highlighted refresh value.
- Rows: 2 (title, hint) + 2 (Colours rule, Preset) + 5 (Motion rule, Blink, Speed, Style, Refresh) + 12 (sample) + 13 (legend) = 34 at 50 columns, and the same at any wider width. Under 40 columns the labels take their own line and the rows wrap, so the pane is taller there: 43 rows at 24 columns, pinned by a test. `PICKER_ROWS` is the count at 50 columns and wider, not at 24, because a row of five choices cannot fit 24 columns with its label. (superseded in round 5 group 2: 27 with the 4-line sample, see the note below)
- The row words `contrast` and `mono` are names the command accepts too (`contrast` is a new alias of `high-contrast`, `mono` an old one of `monochrome`), so what the row says can be typed.
- Fix commit after the review of group 1: the first commit message and task 29.1 said the rows fit 40 columns. The rows fit 50 columns (49 measured) and wider. At 40 to 48 columns the Preset and Style rows wrap and the pane is 36 rows, and `tests/rows.test.ts` pins it.
- The sample is 4 lines (group 2). `quarterdeck()` draws a title, the firstmate, a fan-out row, the decks, a `── messages` rule and up to 5 log rows: 7 rows even for one mate with one worker. `sampleLines` in `settings.js` draws only what the sample needs, with the same classes (`Station`, `Deck`, `LogRow`): a row Box of the 3-row lanes Raster and a column of the firstmate, the second mate and the worker, then one log row. The firstmate line sits on the fan-out row of the lanes (lane glyph `│` in front of it), which is how 3 lane rows serve 3 lines. With one mate the gutter is 5 columns and the instruction path is (0,0) (1,0) (1,1) (1,2) (1,3), so the frozen instruction flight at step 2 has its head on the `─` of the mate row and the report flight at step 1 has its head on the `└` of the worker row. The log text is `new task`, short enough to show whole at 50 columns after the clock, the role tags and the names. The `── sample:` rule keeps the highlighted preset, blink time, speed and style.
- Rows after group 2: 2 + 2 + 5 + 5 (rule and 4 lines) + 13 (legend) = 27 at 50 columns and wider; 29 at 40 to 48 and 36 at 24 columns.
- The legend in its own pane (group 3). The API check (2.1.302 types, then live): `$.ui.open` takes any number of ids, one pane is shown and the rest are tabs. The live probe in real Claude Code found three limits. (1) A pane opened while another holds the keyboard gets `focus` refused and is added as a tab behind the shown one (a tab row appears and costs a row). (2) Closing the old pane and then opening the new one, with an await between, left the new pane placed and shown but without the keyboard (`isFocused` false). (3) The close and the open started together in the press handler, with no await before either, gave a pane that was placed, shown and focused, and the arrows walked its ring. So `openLegend` in `register.js` starts `close(settings)` and `open(legend)` together. The return: the Esc on the legend raises `ui.close` with origin `person`, and the hook opens the settings pane again (focused, started with the close, `backFromLegend`). The host placed that open at 120 columns, and answered `isPlaced: false` at 100 (inline, below the 110-column floor for an open that is not a press). So IF the settings pane is not placed, THEN the mod closes it again: Esc then closes the whole thing and no hidden pane is left (a hidden pane would make the next `/quarterdeck-settings` close it instead of showing it). The gap is closed with a `← Back` button on the legend pane: a press is an asked open, so it works at any width (the live run checks it at 100 columns).
- The legend pane draws in the saved preset: when the ring moves onto `Legend…` it leaves the Preset row, and the preview goes back to the saved preset, so the pane shows what is in force. The ring comes back on `Legend…`: the button carries `autoFocus` while the ring is on it. The legend pane is 15 rows (title, hint, 12 legend rows, the Back button). The sample blink stops when the settings pane closes for the legend and starts again when it comes back.
- Rows after group 3: 15 at 50 columns and wider, 17 at 40 to 48 and 24 at 24 columns (the Preset and Style rows wrap, and the labels take their own lines).
- The test engine cannot raise a close by the person (`$.ui` has no `close`, and `press` needs a Button), so the Esc path is tested by running `backFromLegend` with a recording `$`, and the real Esc is in the live run.

## Round 5 live result

Run in real Claude Code 2.1.302 (`claude --plugin-dir`, `FM_QUARTERDECK=1`, a private `tmux -L` server, the pane captured after each key with its SGR codes) from an empty directory, at the head of this branch. The settings pane works in any directory, so no firstmate home, record or real name was read. Counts and anonymised frames only.

Window (the aim): at 100 columns by 55 rows the pane drew all 15 rows and the hint read `↑↓ Tab move · Enter save · Esc close` (the whole pane in view, so the arrows walk). At 100 by 30 the window showed 8 rows and the hint read `Tab move · ↑↓ scroll · Enter save · Esc close`, so the hint still follows the window. Round 4 saw the 39-row pane scroll with the arrows at 55 rows.

Up and Down walk every row (100 by 55): 21 Down presses from the saved preset visited the 21 choices in the order of the pane and wrapped to the first, the title stayed in view on every step, and the sample title and the `▸` marker followed each step:
```
Preset  default ✓  contrast  colour-blind  mono     (4)
Blink   off  1s  2s ✓  3s  5s                       (5)
Speed   250 ms  500 ms ✓  1000 ms                   (3)
Style   reverse  colour pulse ✓  underline  dim     (4)
Refresh 1s  2s ✓  5s  10s                           (4)
Legend…                                             (1)
```
Up walked back one choice at a time, and Up from the first choice went to `Legend…`. The pane at the opening (anonymised, 15 rows):
```
⎈ QUARTERDECK SETTINGS
↑↓ Tab move · Enter save · Esc close
── Colours ─────────────────────────────
▸ Preset  default ✓  contrast  colour-blind  mono
── Motion ──────────────────────────────
  Blink   off  1s  2s ✓  3s  5s
  Speed   250 ms  500 ms ✓  1000 ms
  Style   reverse  colour pulse ✓  underline  dim
  Refresh 1s  2s ✓  5s  10s
── sample: default · blink 2s 500ms pulse ──
∙    ⎈ firstmate  now
•●┬─ ● alpha-mate  1m  on track
  ●•  ◆ alpha-worker-1  1m  need a call
08:00 [fm] firstmate ▼ [sm] alpha-mate  new task
Legend…
```
Legend (100 columns): Enter on `Legend…` closed the settings pane and opened the legend pane (15 rows: title, hint, 12 rows, `← Back`) placed, shown and focused, with the ring on `← Back`. Up and Down moved nothing else (one button). Enter on `← Back` brought the settings pane back with the ring on `Legend…` (after the fix below), and a Down from there wrapped to the first preset. Esc on the legend at 100 columns closed the whole pane (the host did not place the returning pane, as the probe had shown) and one `/quarterdeck-settings` after it opened the pane at once: no hidden pane was left. At 124 columns (docked) Esc on the legend brought the settings pane back with the keyboard in it (a Down moved the ring on from `Legend…` to the first preset) and a second Esc closed it. Nothing was saved by these round trips.

What the live run found that the reviews and the tests missed: (1) the ring did not return to `Legend…`. The saved preset and the `Legend…` button both had `autoFocus` after the return, and the first drawn wins, so the ring landed on the Preset row. The unit tests checked the button's prop and not the whole pane. Fixed: only `Legend…` has `autoFocus` on the way back, and a test counts the `autoFocus` elements. (2) My own stray Enter on a Refresh choice saved `10s` (the run's own mistake, as in round 4): it was put back to `2s`, so the store holds `refresh: 2s`, the default. The Low-tier reviews found F1 to F6 (the unchecked legend placement and wording), and the live run found only (1).

