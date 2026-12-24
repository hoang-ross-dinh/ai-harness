## Why

The Bridge trusts the identity header because it listens on the loopback address and the proxy replaces any client value. DNS rebinding breaks that trust. A web page that the operator visits can make its own host name resolve to the loopback address. The browser then treats the Bridge as same-origin, so the page can read every route and can set any header, the identity header included. The write guard checked the host only for a request without the header, and only for writes.

## What Changes

- Add a host check for every request, GET and HEAD included, with the event streams and the static files.
- The server answers 403 unless the `Host` is `localhost`, `127.0.0.1` or `[::1]`, or equals the new optional config key `tailnetHost`. The identity header does not change this.
- Without `tailnetHost`, only a loopback `Host` is served.
- The write guard drops its own host check, because the new check runs before it on every request.
- Update the README (Access, config table, box section) and the example config.

## Capabilities

### New Capabilities
- `bridge-host-check`

### Modified Capabilities
None.

## Impact

- Changed: the guard module, the config parser, the app wiring, the README, the example config and the tests.
- A box behind `tailscale serve` must set `tailnetHost` to the name that the forward passes in `Host`. Without it, every proxied request gets 403.
- A plain local browser that opens `http://localhost:<port>` or `http://127.0.0.1:<port>` still works.
- No change to the bind address.
