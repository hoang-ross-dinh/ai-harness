## Context

The server of the read-path change pushes the whole crew as `{ envId, crew, errors }`. The page turns that payload into a view. This change describes the behaviour of that view and leaves its layout open.

## Decisions

1. **One load, then the stream.** The page loads the crew once. After that only the stream changes what the page holds. Each event carries the whole state, so the page replaces what it holds and merges nothing.
2. **The connection state is shown.** The page tells the user whether the stream is connecting, live or reconnecting.
3. **Marks and the legend share one table.** The legend reads the same table as the map, so a mark and its meaning cannot drift.
4. **The model decides the state.** The page does not recompute whether an agent waits, stopped or finished, and does not judge a permission marker. A stale marker or a main-written line is already handled by the model, so the page shows the model's state and last text as they are.
5. **Ages are computed in the browser.** The payload carries times. The page turns them into text at a fixed tick.
6. **The two options live in the browser for now.** The time format and the collapse rule are page state at this phase. The requirements name the rule and the formats and not where the choice is kept.
7. **The view is read-only.** It sends no write request and has no control that changes a firstmate record.

## Out of scope

- Layout, colours, sizes, positions and component structure of the view.
- Settings stored on the server and their page.
