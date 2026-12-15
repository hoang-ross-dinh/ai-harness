## 1. Move

- [x] 1.1 Replace `package-lock.json` with `yarn.lock` that keeps the resolved versions and names only the public npm registry (`bridge-tooling`).
- [x] 1.2 Write the README commands, the runbook `ExecStart` line and the test skip message with `yarn` (`bridge-tooling`).

## 2. Delivery

- [x] 2.1 `yarn install --frozen-lockfile`, `yarn test` and `yarn build` pass in `apps/firstmate-bridge`.
- [x] 2.2 The compiled server starts with `yarn start` and answers its API on `127.0.0.1`.
- [x] 2.3 `openspec validate switch-bridge-to-yarn` passes.
- [ ] 2.4 Archive the change as its own docs commit when it lands.
