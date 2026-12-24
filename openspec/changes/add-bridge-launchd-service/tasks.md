## 1. Service

- [x] 1.1 The plist template with `RunAtLoad`, `KeepAlive`, `WorkingDirectory`, log paths and the `yarn start` command (`bridge-launchd-service`).
- [x] 1.2 The macOS runbook section (the install commands move to `add-bridge-macos-install-command`) (`bridge-launchd-service`).

## 2. Delivery

- [x] 2.1 `plutil -lint` passes on the template and on a copy with the tokens filled.
- [x] 2.2 `openspec validate add-bridge-launchd-service` passes.
- [ ] 2.3 Archive the change as its own docs commit when it lands.
