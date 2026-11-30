## Why

Every worker whose window is gone shows the same red `✖`, so a worker that reported `done` and closed its window looks like a crash. The settings pane also gives no reminder of what a row means (Box, for example, counts message rows and not the rule above them).

## What Changes

- **Finished mark.** WHEN an agent is gone and the state of its last status line is `done` or `ready`, the pane draws a `✓` in the idle colour of the preset in place of `✖`. Gone with any other last line (or none) keeps the red `✖`. The mod reads only the records it already reads: the status log, the busy-state record and the tmux window list.
- **Setting tooltips.** WHILE the pointer is on a row of the settings pane (Preset, Time, Box, Blink, Speed, Style, Refresh), a card shows one short meaning of that row. The card is the declarative hover card of the live pane, drawn with the same `cardRows`.
- The legend gains the `✓` row, and the `✖` row reads `stopped` with no change of mark. Bump the plugin to 0.3.3.

## Feasibility of the tooltip (checked in code)

- The live pane draws its cards as an absolute `Box` with `hover: { scope, display: 'flex' }`, in the hover group of the line (`view/draw.ts`). The mods API has no pointer event, so this is a declarative prop of `Box`.
- The settings pane takes the same `Box` from `$.ui.resolve(e)`, and `treeRows` already counts an absolute `Box` as 0 rows. So a card adds no row: the pane stays 16 rows and the scroll check does not move.
- A card on focus is also possible (the pane redraws on `ui.focus`), but it is not built: see decision D8.

## Open decisions for the captain

Each decision has a requirement and a scenario. The captain delegated D1-D4, D6-D8, D10 and D11 to the worker: each took the option that the code already has (the smaller one, none adds scope). D9 is checked live. D12 is new and stays open.

- **D1. ready. DECIDED (worker, delegated): option in the code kept.** The status states firstmate writes are `working`, `needs-decision`, `blocked`, `paused`, `done`, `failed` and `resolved`. `ready` is not one of them (`ready in branch …` is the text of a `done` line). The rule matches both words as the captain asked. Matching `ready` has no effect until a worker writes that state.
- **D2. What "gone" means. DECIDED (worker, delegated): option in the code kept.** Gone is the existing stopped test: busy-state `event=session-end`, or a tmux window that is no longer listed. Both count for `✓`.
- **D3. `failed` and `cancelled`. DECIDED (worker, delegated): option in the code kept.** Gone with a last line of `failed` or `cancelled` keeps the red `✖` (an unexpected stop).
- **D4. Second mates. DECIDED (worker, delegated): option in the code kept.** The same rule serves second mates and workers. A mate that reported `done` and has no window shows `✓`.
- **D5. Colour. DECIDED by the captain: keep the idle colour.** `✓` takes the `idle` colour of the preset, with no dim attribute and no new role in the four presets. The shape carries the meaning, as the other marks do.
- **D6. Same glyph, other pane. DECIDED (worker, delegated): option in the code kept.** The settings pane marks the saved choice with ` ✓`. The two never share a pane, and the legend row names the meaning.
- **D7. Priority. DECIDED (worker, delegated): option in the code kept.** A finished agent is not urgent: it does not stop a deck from collapsing, and the cap mode ranks it after idle. The captain later decided ("fix finished rank") that the collapse rule of a short pane treats a finished worker like an idle one: see D5 of `collapse-inactive-workers`.
- **D8. Trigger of the tooltip. DECIDED (worker, delegated): option in the code kept.** The card shows on hover only. A card that stays open while the ring walks the choices would cover the rows and the sample that the ring is previewing, so keyboard-only use shows no card. The alternative is a card on focus that replaces the hover card.
- **D9. Checked live (2026-10-28).** The mod ran in a real Claude Code host (v2.1.312) in a private tmux server, with an SGR mouse motion event sent for the hover. The card shows on hover on a row that holds buttons, at 50 columns and in the scrolled pane at 39 and 30 columns. Evidence is in `tasks.md` (4.3). One limit was found: see D12.
- **D12. Card clipped at the bottom edge of a narrow pane. OPEN.** Under 40 columns the pane scrolls inside a short window. WHEN the hovered row is at the bottom edge of the visible rows, the card stands below the row and the window clips it (39 columns: one row of two is visible, 30 columns: none). The card shows in full after the captain scrolls the row up. The smaller option, kept: leave as is. The alternative adds scope (a card above the row when the rows below are out of view, which needs the scroll offset).
- **D11. Demo edit. DECIDED (worker, delegated): option in the code kept.** The demo tour closed the window of `beta-worker-2` after a `done` report, which would now draw `✓`. To keep the demo crash a red `✖`, its report at 27 s changed from `idle` to `working` (`hooks/data/scenario.ts`). The demo therefore does not show `✓`.
- **D10. Reach of the hover. DECIDED (worker, delegated): option in the code kept.** The hover group is the whole row of choices, not only its label, because below 40 columns the label has no box of its own.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `quarterdeck-layout`: the `✓` mark and its rule, with the state order and the marks list.
- `quarterdeck-settings`: the tooltip of each row, and the legend row of `✓`.

`quarterdeck-feed` is not changed: no record is read or written differently, and the mod still writes no record, sends no message and changes no tmux window.

## Impact

- `plugins/firstmate-quarterdeck/hooks/` (`types.ts` `State`, `model/crew.ts`, `view/text.ts`, `view/plan.ts`, `view/legend.ts`, `view/settings-pane.ts`), `tests/`, and `plugin.json` (0.3.3).
- The legend pane is one row taller (`LEGEND_ROWS` 15 to 16). The settings pane stays 16 rows.
