## ADDED Requirements

### Requirement: Start at login
WHEN the laptop user logs in, the launchd user agent `local.firstmate-bridge` SHALL start the Bridge on `127.0.0.1`. The agent SHALL run the app start command, which runs `yarn start` in the app directory, with `RunAtLoad` and `KeepAlive` set, so that the server restarts after an exit, at most once every 5 seconds. The agent SHALL NOT bind `0.0.0.0` or `::`, and SHALL NOT use a tailnet forward or funnel.

#### Scenario: Login
- **WHEN** the user logs in and the agent is installed
- **THEN** the Bridge starts and listens on `127.0.0.1` only

#### Scenario: Crash
- **WHEN** the server process exits with an error
- **THEN** launchd starts it again, no sooner than 5 seconds after the last start

### Requirement: Template with placeholders
The template SHALL be a valid property list. It SHALL set `WorkingDirectory`, `StandardOutPath` and `StandardErrorPath`, and SHALL name each path only as a token that the install command fills in. The template SHALL NOT hold a real user name, home path, host or login.

#### Scenario: Filled copy
- **WHEN** the install command fills every token with an absolute path
- **THEN** `plutil -lint` reports OK on the result
