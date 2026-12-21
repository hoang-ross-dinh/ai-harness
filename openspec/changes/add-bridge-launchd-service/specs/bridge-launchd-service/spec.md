## ADDED Requirements

### Requirement: Start at login
WHEN the laptop user logs in, the launchd user agent `local.firstmate-bridge` SHALL start the Bridge on `127.0.0.1`. The agent SHALL run `yarn start` in the app directory with `RunAtLoad` and `KeepAlive` set, so that the server restarts after an exit, at most once every 5 seconds. The agent SHALL NOT bind `0.0.0.0` or `::`, and SHALL NOT use a tailnet forward or funnel.

#### Scenario: Login
- **WHEN** the user logs in and the agent is installed
- **THEN** the Bridge starts and listens on `127.0.0.1` only

#### Scenario: Crash
- **WHEN** the server process exits with an error
- **THEN** launchd starts it again, no sooner than 5 seconds after the last start

### Requirement: Template with placeholders
The template SHALL be a valid property list. It SHALL set `WorkingDirectory`, `StandardOutPath` and `StandardErrorPath`, and SHALL name each path only as a token that the README defines. The template SHALL NOT hold a real user name, home path, host or login.

#### Scenario: Filled copy
- **WHEN** the install fills every token with an absolute path
- **THEN** `plutil -lint` reports OK on the result

### Requirement: Install and uninstall commands
The runbook SHALL give the commands to install the agent with `launchctl bootstrap gui/$UID`, to read its status with `launchctl print`, to restart it with `launchctl kickstart -k`, and to remove it with `launchctl bootout`. The runbook SHALL name the log files. The runbook SHALL state that `bridge.config.yaml` in the app directory gives the main firstmate home, and that the 403 gate still applies.

#### Scenario: Uninstall
- **WHEN** the user runs the `bootout` command and removes the plist
- **THEN** the Bridge does not start at the next login
