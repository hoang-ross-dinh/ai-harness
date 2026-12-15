## ADDED Requirements

### Requirement: Loopback bind
The runbook SHALL state that the server listens on `127.0.0.1` only, and the server SHALL do so. The address SHALL be fixed in code and SHALL NOT come from the config or from an environment variable. The server SHALL NOT bind `0.0.0.0` or `::`. The port SHALL come from the `port` of the config file, or from the `--port` flag when the operator passes it. The server SHALL write one line at start with the address and port it listens on.

#### Scenario: Bound address
- **WHEN** the server starts with any valid config
- **THEN** its address is `127.0.0.1` on IPv4

#### Scenario: No setting opens it
- **WHEN** the config holds an extra key such as `host`
- **THEN** the server still listens on `127.0.0.1` only

#### Scenario: Gate over a real socket
- **WHEN** a client connects to the listening socket with no login header
- **THEN** it gets 403, and with an allowlisted login it gets 200

### Requirement: User service with restart
The runbook SHALL describe a systemd user service `firstmate-bridge.service` that starts the server from the app directory with `npm start`, with `Restart=always` and `RestartSec=5`, installed in `<home-path>/.config/systemd/user/`, and enabled with `systemctl --user enable --now`. The runbook SHALL tell the operator to enable linger for the service user, and SHALL say that without linger the service stops when the last login session ends and does not start after a restart of the machine until someone logs in. The service SHALL read `bridge.config.yaml` from its working directory, and the runbook SHALL say that `--config` selects another file.

#### Scenario: Crash
- **WHEN** the server process exits with an error
- **THEN** the service manager starts it again after 5 seconds

#### Scenario: Reboot with linger
- **WHEN** the machine restarts and linger is on for the service user
- **THEN** the service starts with no login

#### Scenario: Reboot without linger
- **WHEN** the machine restarts and linger is off
- **THEN** the service starts only after the user logs in, and the runbook says so

### Requirement: Tailnet forward
The runbook SHALL describe one forward of the loopback port to the tailnet with `tailscale serve --bg --https=<port>`, and SHALL tell the operator to open `https://<box>:<port>` from a device on the same tailnet. The forward SHALL be the only way a request reaches the server, and it SHALL set the `Tailscale-User-Login` header that the gate checks. The runbook SHALL NOT describe a public tunnel, a wildcard bind or any other way in.

#### Scenario: Open from a device
- **WHEN** an allowlisted person opens the forward address from a device on the tailnet
- **THEN** the forward adds the login header and the server serves the page

#### Scenario: Another person
- **WHEN** a person whose login is not in the allowlist opens the forward address
- **THEN** the server answers 403

### Requirement: Allowlist upkeep
The runbook SHALL tell the operator that a request with no matching login header gets 403, that an empty or missing allowlist stops the server at start, and that adding a person means adding their login to `allowlist` and restarting the service with `systemctl --user restart firstmate-bridge.service`.

#### Scenario: Add a person
- **WHEN** the operator adds a login to `allowlist` and restarts the service
- **THEN** that login passes the gate

### Requirement: Placeholders only
The runbook and the example config SHALL name the machine, the port, the logins, the paths and the node folder only as `<placeholder>` values, each defined in a table. The runbook SHALL NOT hold a real host name, login or path.

#### Scenario: Public text
- **WHEN** a reviewer reads the runbook and the example config
- **THEN** every machine name, login and path is a `<placeholder>`
