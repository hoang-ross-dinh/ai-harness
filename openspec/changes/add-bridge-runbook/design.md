## Context

The foundation change fixes the bind address in code and checks the login header. The header is proof of identity only while the forward on the same machine is the only way in. This change writes that procedure down.

## Decisions

1. **A systemd user unit with `Restart=always`.** It starts the server from the app directory with `npm start`, which applies the settings migrations first. `RestartSec=5` keeps a crash loop slow.
2. **Linger is part of the runbook.** Without it the user service stops with the last login session and does not start after a reboot until someone logs in.
3. **One forward on the tailnet.** The forward sets the login header and replaces any value a client sends. The runbook names no other way in.
4. **Placeholders are defined in a table.** The runbook and the example config hold the same `<placeholder>` names. The server refuses to start while a value is still a placeholder, so a copied-but-unedited example fails loudly.
5. **Allowlist upkeep is a restart.** The allowlist is read at start, so adding a person means editing the config and restarting the service.

## Out of scope

- Any other deployment: a container, a system service, a public tunnel.
- Installing the tailnet client or the service manager.
