## Why

Every Bridge route answers 403 unless the request carries the identity header that the Tailscale proxy sets. A plain browser on the same machine does not send it, so an operator cannot view the app locally without the proxy.

## What Changes

- Add an optional config key `devLogin` and a flag `--dev-login <login>`. The flag overrides the file.
- WHEN `devLogin` is set, a request without the identity header is treated as that login. A request with the header still uses the header value.
- Refuse to start when `devLogin` is invalid or is not an allowlist entry.
- Print one warning line at start when `devLogin` is set.
- Document the key, the flag and the local-viewing-only limit in the example config and the README.

## Capabilities

### New Capabilities
- `bridge-dev-login`

### Modified Capabilities
None.

## Impact

- Changed: the config parser, the gate, the server entry point, the example config, the README and the tests.
- No change to the bind address. The server still listens on the loopback address only.
- Without `devLogin`, behaviour is unchanged.
