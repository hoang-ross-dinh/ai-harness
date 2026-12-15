## Context

The Bridge app is a Node server with a browser part. This change adds the first piece: a gate that every request passes before any route runs.

## Decisions

1. **The gate is the first middleware, on every route.** It is registered on `*` before any route and before static files, so the 404 page and the static files sit behind it too. It matches the `Tailscale-User-Login` header against the allowlist by exact string. It does no trimming, no case folding and no pattern match.
2. **The gate relies on a loopback bind.** The server listens on `127.0.0.1`, and no setting can change it. The header is trustworthy only on this assumption: a forward on the same machine sets the header and replaces any value that a client sends. The gate does not check the address of the caller. If a later deployment exposes the port in another way, the header is no longer proof of identity.
3. **The config is checked before the server listens.** The server refuses to start on a missing or unreadable file, malformed YAML, an empty allowlist, an empty value or a `<placeholder>` value. A copied-but-unedited example fails loudly.
6. **YAML file, flags override single values.** The operator keeps the stable values in `bridge.config.yaml` and overrides the port or the host label on the command line. `--config` selects the file. The flags are read with `util.parseArgs` from Node, and the file with the `yaml` package. The flags apply before validation, so one set of checks covers both inputs, and each error names the key and the source. The cost is one runtime dependency, `yaml`. The allowlist and the homes have no flag, because a list on a command line is error-prone and shows in the process list.
4. **No outbound traffic.** The server makes no outbound call and the web part loads nothing from a third-party host. Tests scan the sources for this.
5. **Fixtures are synthetic.** The test records are invented. No real record is copied into the repository.

## Out of scope

- Reading any firstmate record.
- The deployment that provides the forward and the loopback-only listener setup.
