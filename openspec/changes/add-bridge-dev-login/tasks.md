## 1. Config

- [x] 1.1 Add `devLogin` to the config shape, with validation and the allowlist check (`bridge-dev-login`).
- [x] 1.2 Add the `--dev-login` flag, which overrides the file (`bridge-dev-login`).

## 2. Gate and start

- [x] 2.1 Let the gate use `devLogin` when the header is absent (`bridge-dev-login`).
- [x] 2.2 Print the warning line at start when `devLogin` is set (`bridge-dev-login`).

## 3. Docs and tests

- [x] 3.1 Update the example config and the README.
- [x] 3.2 Add config and gate tests with synthetic logins.

## 4. Delivery

- [ ] 4.1 `openspec validate add-bridge-dev-login` passes.
- [ ] 4.2 Archive the change as its own docs commit when it lands.
