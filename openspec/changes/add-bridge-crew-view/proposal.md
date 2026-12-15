## Why

The Bridge server pushes the crew model, but the browser page shows nothing of it. The captain needs a first crew view that shows what the Quarterdeck pane shows, from the live stream, and that never writes.

## What Changes

- Add the capability `bridge-crew-view`: what the page shows from the crew stream, how it behaves while the connection drops or the crew is not yet known, the marks of the agent states, the messages box, the time formats and the rule that hides quiet workers.
- In this change the page holds its two view options (time format, collapse) in the browser. A later change may move them elsewhere without changing a requirement here.
- The layout is NOT specified here. A later change replaces the first layout, so this change does not freeze positions, sizes, colours or component structure.

## Capabilities

### New Capabilities
- `bridge-crew-view`

### Modified Capabilities
None.

## Trade-offs

- **Behaviour, not layout.** The requirements say what the page shows and when. They do not say where. A replacement layout keeps every requirement and changes none.
- **The map ages tick in the browser.** The model carries no age text, so the page turns the time of the last report into an age. The age advances on a timer in the browser, not on a server event.

## Impact

- New: the live data layer, the crew map, the messages box, the legend and the time text in `apps/firstmate-bridge/web/`, with tests.
- The page sends only read requests: one load of the crew and one event stream.
