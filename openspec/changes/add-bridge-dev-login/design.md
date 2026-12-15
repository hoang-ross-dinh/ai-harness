## Context

The gate trusts the identity header only because the server listens on the loopback address and the proxy replaces any client value. A local browser reaches the server directly and sends no header.

## Decisions

1. **Fall back only when the header is absent.** The gate reads `header ?? devLogin`. A present header, even an empty one, is never replaced. A real proxied request keeps its real identity.
2. **Require an allowlist entry.** The relaxed gate still passes through the same allowlist check. A `devLogin` outside the list would admit a login the operator never named, so the parser refuses it at start.
3. **Reuse the existing string check.** `devLogin` follows the same rules as other values: non-empty, not a placeholder. The error names the key and its source.
4. **Warn once at start.** The warning goes to the process log from the entry point. The parser and the gate stay free of output.
5. **No new bind option.** The loopback bind is fixed in code and stays so.

## Risks

- A shared machine with `devLogin` set lets any local process view the app as that login. The README and the example config say so.

## Out of scope

- Any other bind option, login method or package manager change.
