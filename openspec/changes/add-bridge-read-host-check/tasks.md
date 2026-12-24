## 1. Guard and config

- [x] 1.1 Add a host guard for every request that accepts loopback names and `tailnetHost` (`bridge-host-check`).
- [x] 1.2 Register it after the gate on `*`, and drop the host check of the write guard (`bridge-host-check`).
- [x] 1.3 Add the optional `tailnetHost` key with validation (`bridge-host-check`).

## 2. Docs and tests

- [x] 2.1 Update the README (Access, config table, box section) and the example config.
- [x] 2.2 Add gate tests with synthetic hosts, with and without the identity header, for reads, streams, static files and forged write headers.
- [x] 2.3 Add config tests for `tailnetHost`.

## 3. Delivery

- [ ] 3.1 `openspec validate add-bridge-read-host-check` passes.
- [ ] 3.2 Archive the change as its own docs commit when it lands.
