## 1. Guard

- [x] 1.1 Add a host guard for every request and share the loopback test with the write guard (`bridge-host-check`).
- [x] 1.2 Register it after the gate on `*` (`bridge-host-check`).

## 2. Docs and tests

- [x] 2.1 Update the README Access section.
- [x] 2.2 Add gate tests with synthetic hosts for GET, HEAD, streams and static files.

## 3. Delivery

- [ ] 3.1 `openspec validate add-bridge-read-host-check` passes.
- [ ] 3.2 Archive the change as its own docs commit when it lands.
