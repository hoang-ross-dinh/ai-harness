## Context

The Bridge listens on the loopback address and trusts the identity header only because the proxy replaces any client value. With `devLogin`, a request without the header is served. DNS rebinding makes a hostile page send such requests from the operator's own browser. The `Host` header of those requests carries the hostile name, which a real local visit never does.

## Decisions

1. **Check `Host`, not `Origin`.** A rebound GET sends no `Origin`. `Host` is always present in a browser request.
2. **Apply the check to every request.** One middleware on `*`, after the gate, covers reads, event streams, static files and unknown paths.
3. **Reuse the existing loopback set.** The write guard already holds the list of loopback names. Both guards call one function, so the two cannot drift.
4. **Refuse a missing `Host`.** An HTTP/1.1 client always sends it, so a request without it is not a browser visit.
5. **Leave the proxied path alone.** A request with the identity header skips the check, as in the write guard.

## Risks

- A local client that reaches the Bridge by a non-loopback name without the header now gets 403. The fix is to use a loopback name or to send the header.

## Out of scope

- Any allowlist of extra host names, a bind option or a change to the gate.
