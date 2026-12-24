## 1. Command

- [x] 1.1 `bin/firstmate-bridge-macos` with `install`, `uninstall`, `status` and `start` (`bridge-macos-install`).
- [x] 1.2 The plist template runs the command, with tokens for label, node folder, config and log folder, and the Homebrew `PATH`.
- [x] 1.3 Replace the manual macOS steps of the README with the command.

## 2. Delivery

- [x] 2.1 Vitest covers install, a repeated install, a missing config, a missing build, uninstall, status and start with a missing node.
- [x] 2.2 `plutil -lint` passes on the template with the tokens filled.
- [x] 2.3 A real install on a test label and port: `sfltool dumpbtm` shows the name `firstmate-bridge-macos`, the server listens on `127.0.0.1` only, and uninstall leaves the config.
- [x] 2.4 `openspec validate add-bridge-macos-install-command` passes.
- [ ] 2.5 Archive the change as its own docs commit when it lands.
