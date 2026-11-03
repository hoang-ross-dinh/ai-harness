## Context

`plan()` in `view/plan.ts` builds one `PlanDeck` for each deck: a quiet deck is one line, any other deck is a mate line and its worker lines. Then `cutMap` fits the units to the rows of the pane: the gap of the fan-out gives way first, and then the cut drops whole units from the bottom behind a `+N more` line. The pane rows come from `scroll.bodyRows` of a docked pane (`dockRows`), and are `undefined` for an inline pane.

## Decisions

1. **The height is the existing `rows`.** The host reports `scroll.bodyRows` and the mod already uses it for the dock. No new host call and no fallback.
2. **"Does not fit" is the cut of today.** The plan first builds the open decks as now and runs `cutMap`. The gap has already given way first, so the rule starts only when the units do not fit with no gap. WHEN `cutMap` would cut, the plan rebuilds each open deck under the rule and runs `cutMap` again. The second run may still cut, and then the `+N more` cut works as before.
3. **Selection by urgency, drawing in feed order.** The urgency (waiting, stopped, working) picks which 3 active workers stay. The chosen workers draw in the stable feed order, as in cap mode, so a change of state never moves a worker.
4. **One line for the hidden workers.** The line reads `+N idle/done` WHEN only idle workers are hidden. WHEN an active worker is hidden too (a fourth active worker), the line reads `+N more` with N all hidden workers. It stands as the last line of the deck, in the form of the cap-mode line, and counts as one unit of the cut (`unitsOf` already counts the hidden workers of a `more` line).
5. **No new type.** A line of kind `more` with the new text. The lanes, the flights and the drawing treat it as the cap-mode line.

6. **A waiting count on the deck line.** The `more` line of a trimmed deck carries `waiting`, the count of waiting workers among the hidden ones (`waits()`, as the map cut line). The drawing shares one function with the map cut line for the dim text and the `◆` in the waiting colour. `unitsOf` is unchanged: it counts the hidden workers from the deck, and its `waiting` already counts them.

## Open decisions for the captain

The defaults below are taken so the work can go on. Each one is a one-line change.

- **O1.** The rule applies to all open decks at once, not to one deck after another until the map fits.
- **O2.** The hidden-workers line stands under the active workers, not above them.
- **O3.** The 3 active workers draw in feed order, not in urgency order. This keeps the existing rule that a state change never moves a worker.
- **O4.** A fourth active worker is hidden behind `+N more`. A waiting worker can hide only WHEN more than 3 workers wait in one deck. The captain asked for a marker (F2): the line then reads `+N more, W ◆`, as the map cut line does (decision 6).
- **O5.** An inline pane has no height, so the rule does not apply there. Only a docked pane is height-limited.

## Risks

- A deck with one idle worker draws `+1 idle/done` in place of the worker. The line costs the same row, and the worker report line goes. The rule hides it by design (D4).
- A finished worker (`✓`) under the rule loses its report line, because D5 puts it behind `+N idle/done` with the idle workers.
