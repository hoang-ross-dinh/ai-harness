## Why

While `devLogin` is set, a request without the identity header is served as that login. The write guard refuses a request without the header when its `Host` is not a loopback name, but only for writes. A web page that the operator visits can use DNS rebinding: its own host name resolves to the loopback address, so the browser treats the Bridge as same-origin and the page can read the task list.

## What Changes

- Add a host check for every request, GET and HEAD included, with the event streams and the static files.
- WHILE a request has no identity header, the server answers 403 unless its `Host` is `localhost`, `127.0.0.1` or `[::1]`.
- A request with the identity header is not affected.
- The write guard and the new check share one loopback test.
- Update the README Access section.

## Capabilities

### New Capabilities
- `bridge-host-check`

### Modified Capabilities
None.

## Impact

- Changed: the guard module, the app wiring, the README and the gate tests.
- A plain local browser that opens `http://localhost:<port>` or `http://127.0.0.1:<port>` still works. A local browser that opens the box by another name now gets 403 unless it sends the header.
- No change to the bind address or to a request that comes through the proxy.
