## Context

The Bridge listens on the loopback address. Tailscale Serve forwards requests to it, adds the identity header and keeps the tailnet name in `Host`. With DNS rebinding, a hostile page sends requests whose `Host` carries the hostile name. Its script is same-origin, so it can set any header that is not forbidden. The identity header is not forbidden, so the header proves nothing about who sent the request.

## Decisions

1. **Check `Host`, not `Origin` and not the header.** A rebound GET sends no `Origin`. A rebound page can send the identity header. `Host` always names the site that the browser resolved.
2. **Apply the check to every request.** One middleware on `*`, after the gate, covers reads, event streams, static files and unknown paths. The write guard keeps its other checks and no longer repeats the host check.
3. **Accept loopback names and one configured name.** `tailnetHost` is one optional key, a bare lowercase host name. The match is exact on the name and ignores the port, so `evil.<name>` and `<name>.example.test` fail.
4. **No key means loopback only.** A box that runs behind the forward must set the key. The README says so in the box section. The alternative, to trust the header when the key is absent, leaves the hole open.
5. **Refuse a missing `Host`.** An HTTP/1.1 client always sends it.
6. **No flag for the key.** The value belongs to the box and does not change per run.

## Risks

- An operator who upgrades a box without setting `tailnetHost` sees 403 on every proxied request. The error is visible at once, and the README names the key.
- The rebinding page can still attack another service on the same name if that service has the same flaw. This change covers the Bridge only.

## Out of scope

- A list of several host names, a wildcard, a bind option or a change to the gate.
