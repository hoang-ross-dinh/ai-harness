## Why

The crew map shows a second mate on another host as one line, `remote, not shown`, with no workers. The captain cannot see what the remote workers do. The Bridge server must not reach the remote host to find out, because the server makes no outbound request. A producer on the remote side can copy the records of the remote home into a mirror home on this machine, and Bridge can read that mirror like any other home.

## What Changes

- Read a remote deck from its mirror, `state/remote-crew/<id>/` of the main home. The mirror holds the records of the remote home under their own names, and four files of its own: `.source`, `.link`, `windows` and `.omitted`.
- Believe a mirror only when its `.source` equals `<id> <host> <home>` of the route.
- Skip a route with an unsafe id, and keep the first route of a repeated id. The reader and the model use the same routes.
- Judge a remote worker gone by the `windows` file of its mirror. The remote mate is never gone by the local window list.
- Report each record that the mirror lists in `.omitted`, and keep the last state of its worker.
- Give each remote deck a link state, `live` or `lost`, from its `.link` file. The mate line of a remote deck shows a cloud icon and the route host. While the link is lost, the crew map also draws a link mark, the text `link lost <age> (<reason>)` and dim workers.
- The demo crew gets a remote deck, `mate-remote`, with 2 workers and a link that is lost from 30 s to 45 s.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `bridge-record-reader`: the requirements Read-only record reader and Crew structure change, because a remote route is now read from its mirror. The requirements Remote deck from the mirror home, Mirror identity, Safe route ids, Remote liveness, Omitted records, Remote link state and Link state carries no age are added.
- `bridge-crew-view`: the requirements Remote mate indicator, Remote deck look and Link mark in the legend are added.
- `bridge-demo-ui`: the requirement Remote deck in the demo is added.

## Impact

- Changed: the reader, the model and the crew types of the server, the crew tree of the web part, the demo, the fixtures, the tests and the README.
- The payload gets `link` on a remote deck and loses the text `remote, not shown`. The Quarterdeck pane still shows `remote, not shown` until its own request lands.
- No new network access, and no change to `bridge-identity-gate` ("No outbound network") or to `bridge-live-stream`.
- Out of scope: the producer that writes the mirror, the Quarterdeck pane, and a file watcher in place of the 2 s poll.
