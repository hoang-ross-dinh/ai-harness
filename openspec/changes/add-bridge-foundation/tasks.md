## 1. Foundation

- [x] 1.1 App skeleton in `apps/firstmate-bridge`: server, web part, build and test scripts.
- [x] 1.2 The identity gate on `*` and the config check (`bridge-identity-gate`).
- [x] 1.3 Synthetic fixtures with format checks.
- [x] 1.4 YAML config file, `--config`, and `--port` and `--host-label` overrides, with tests for each flag, a bad flag value, a missing file and malformed YAML.

## 2. Delivery

- [ ] 2.1 `npm test` and `npm run build` in `apps/firstmate-bridge` pass.
- [ ] 2.2 `openspec validate add-bridge-foundation` passes.
- [ ] 2.3 Archive the change as its own docs commit when the code lands.
