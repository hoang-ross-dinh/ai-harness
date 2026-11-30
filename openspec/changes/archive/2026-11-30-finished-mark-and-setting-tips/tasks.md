## 1. Finished mark

- [x] 1.1 `types.ts`: `State` gains `finished`. `model/crew.ts`: gone and a last status line of `done` or `ready` is `finished`.
- [x] 1.2 `view/text.ts`: the `✓` mark and its colour (the `idle` colour). `view/plan.ts`: urgency after idle, and no effect on the deck collapse. `view/legend.ts`: the `✓` row, `LEGEND_ROWS` 16.

## 2. Setting tooltips

- [x] 2.1 `view/settings-pane.ts`: the `TIPS` table (one meaning for each of the 7 rows), the hover scope on each row of choices, and one card for each row as the last children of the pane.

## 3. Tests

- [x] 3.1 `tests/finished.test.ts`, `tests/legend.test.ts`: done and gone, no done and gone, done and window present, failed and gone, a later `working` line, the `✓` width and colour, the urgency, the legend row.
- [x] 3.2 `tests/setting-tips.test.ts`: 7 scopes and 7 cards with the exact text, no new row (16 rows), each card inside the pane, no card for `Legend…`.

## 4. Delivery

- [x] 4.1 `plugin.json` to 0.3.3.
- [x] 4.2 The plugin gate: `claude plugin test .`, `attention.test.sh`, `layers.test.sh`, `claude plugin validate .` and the type check. Run 2026-11-30 on master with Claude Code 2.1.332: `claude plugin test .` 497 pass and 0 fail across 31 files, `attention.test.sh` 47 checks and 0 failed, `layers.test.sh` 149 imports and 0 failed, `claude plugin validate .` passes with warnings (no LICENSE file and no icon, both directory-profile only), `tsc -p tsconfig.check.json --noEmit` (typescript 7.0.2) exit 0. PASS.
- [x] 4.3 One live run in a tmux server (D9). Host: Claude Code 2.1.312, `FM_QUARTERDECK=1 claude --plugin-dir plugins/firstmate-quarterdeck`, a private tmux server (`-L`), `/quarterdeck-settings`, hover sent as the SGR mouse motion `ESC[<35;col;rowM`. Result: PASS at 50 columns and in the scrolled pane at 39 and 30 columns, with the clip of D12.
  - 50 columns, pointer on the Box row: the card replaces the rows under it.
    ```
    │   Box     3  4  5 ✓  6  8  10  12  15          │
    │  Message rows of the box at the bottom of the  │
    │  pane: 3 to 15, default 5. The rule is extra.  │
    │   Speed   250 ms  500 ms ✓  1000 ms            │
    ```
  - 39 columns, pane scrolled to the end, pointer on the Refresh choices:
    ```
    │   Refresh                           │
    │ 1s  2s ✓  5s  10s                   │
    │  How often the live pane reads the  │
    │  firstmate records.                 │
    ```
  - 30 columns, same:
    ```
    │   Refresh                  │
    │ 1s  2s ✓  5s  10s          │
    │  How often the live pane   │
    │  reads the firstmate       │
    │  records.                  │
    ```
  - 39 columns, not scrolled, pointer on the Box choices (the row is at the bottom edge): only the first card row is visible, `│  Message rows of the box at the     │`. At 30 columns none is visible (D12).
  - Captures per width: `data/quarterdeck-finished-tooltips/live/w{100,50,39,30}-*.txt` in the firstmate home of the worker (outside the repo).
- [x] 4.4 Rebase onto the default branch, then archive the change as its own docs commit. The branch starts at origin/master, so no rebase was needed.
