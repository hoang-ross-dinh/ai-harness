## Context

The Bridge app is a Node server with a browser part. This change adds the first piece: a gate that every request passes before any route runs.

## Decisions

1. **The gate is the first middleware, on every route.** It is registered on `*` before any route and before static files, so the 404 page and the static files sit behind it too. It matches the `Tailscale-User-Login` header against the allowlist by exact string. It does no trimming, no case folding and no pattern match.
2. **The gate relies on a loopback bind.** The server listens on `127.0.0.1`, and no setting can change it. The header is trustworthy only on this assumption: a forward on the same machine sets the header and replaces any value that a client sends. The gate does not check the address of the caller. If a later deployment exposes the port in another way, the header is no longer proof of identity.
3. **The config is checked before the server listens.** The server refuses to start on a missing file, an empty allowlist, an empty value or a `<placeholder>` value. A copied-but-unedited example fails loudly.
4. **No outbound traffic.** The server makes no outbound call and the web part loads nothing from a third-party host. Tests scan the sources for this.
5. **Fixtures are synthetic.** The test records are invented. No real record is copied into the repository.

## Out of scope

- Reading any firstmate record.
- The deployment that provides the forward and the loopback-only listener setup.
