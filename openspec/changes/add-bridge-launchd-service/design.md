## Context

`yarn start` applies the settings migrations and runs the compiled server. The README already documents it, and the Linux unit runs it. The server binds `127.0.0.1` in code.

## Decisions

1. **Run `<node-path>/yarn start`.** The agent reuses the documented command, so a migration still runs before the server.
2. **Set `PATH` in the plist.** launchd gives a job a minimal `PATH`, and `yarn` needs `node` on it.
3. **`RunAtLoad` and `KeepAlive` both true.** The first starts the job at login. The second restarts it after an exit. `ThrottleInterval` 5 matches `RestartSec=5` of the Linux unit.
4. **Logs under `<home>/Library/Logs/firstmate-bridge/`.** launchd does not create the folder, so the install does.
5. **Domain `gui/$UID`.** A user agent in this domain starts at login of that user.

## Out of scope

- A Linux unit, a system daemon, `tailscale serve` or `funnel`, any change to the server code.
