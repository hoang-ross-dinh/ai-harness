## ADDED Requirements

### Requirement: Identity gate on every route
The server SHALL answer every request with status 403 unless the request carries the header `Tailscale-User-Login` and its value equals one entry of the allowlist. The match SHALL be exact: the server SHALL NOT trim the value, fold its case or match a pattern. The gate SHALL be the first middleware of the server and SHALL cover every route, every static file and every unknown path. The gate assumes that the server listens on the loopback address only, so that the header can come only from a forward on the same machine. The server SHALL fix that address in code and no setting SHALL change it.

#### Scenario: No header
- **WHEN** a request arrives with no `Tailscale-User-Login` header
- **THEN** the server answers 403 and runs no route

#### Scenario: Login outside the allowlist
- **WHEN** a request arrives with a login that no allowlist entry equals
- **THEN** the server answers 403

#### Scenario: Near matches
- **WHEN** the allowlist holds `captain-login` and a request arrives with `Captain-Login`, with `captain-login, other-login` or with an empty value
- **THEN** the server answers 403 for each of them

#### Scenario: Allowlisted login
- **WHEN** a request arrives with a login that equals an allowlist entry
- **THEN** the server runs the route and answers its result

#### Scenario: Static files and unknown paths
- **WHEN** a request with no allowlisted login asks for `/`, `/index.html`, a built asset or a path that no route serves
- **THEN** the server answers 403 for each of them, not 404 and not the file

#### Scenario: Loopback address
- **WHEN** the server starts with any valid config
- **THEN** it listens on `127.0.0.1` on IPv4, and a client that connects to that socket with no login header gets 403

### Requirement: Config checked at start
The server SHALL read its host label, port, allowlist and firstmate homes from a YAML config file at start. The server SHALL read the file named by the `--config` flag, and `bridge.config.yaml` in the working directory when the flag is absent. The `--port` flag SHALL replace the port from the file and the `--host-label` flag SHALL replace the host label from the file. The server SHALL apply the flags before it checks any value, so a flag value passes the same checks as a file value. IF the allowlist is missing or empty, THEN the server SHALL refuse to start and SHALL name the allowlist in the error. IF a required value is empty, is not of its type or is still a `<placeholder>` from the example file, THEN the server SHALL refuse to start and SHALL name the value and its source, the config file or the flag. The port SHALL be an integer from 0 to 65535. IF the config file cannot be read, THEN the server SHALL refuse to start and the error SHALL tell the operator to copy the example file and fill it in, or to pass `--config`. IF the config file is not valid YAML or does not hold a mapping of keys to values, THEN the server SHALL refuse to start and the error SHALL name the file. IF a flag is unknown, THEN the server SHALL refuse to start.

#### Scenario: YAML file
- **WHEN** `--config` names a YAML file that holds a host label, a port, an allowlist and a list of homes
- **THEN** the server starts with those values

#### Scenario: Default file
- **WHEN** the server starts with no `--config` flag
- **THEN** it reads `bridge.config.yaml` in the working directory

#### Scenario: Port flag
- **WHEN** the file holds `port: 4000` and the server starts with `--port 5000`
- **THEN** the server listens on port 5000

#### Scenario: Host label flag
- **WHEN** the file holds a host label and the server starts with `--host-label other-box`
- **THEN** the host label of the server is `other-box`

#### Scenario: Bad flag value
- **WHEN** the server starts with `--port abc`, with `--port 70000` or with `--host-label` set to an empty text
- **THEN** the server does not start and the error names the value and the flag

#### Scenario: Flag fixes a file value
- **WHEN** the file holds `port: <port>` and the server starts with `--port 0`
- **THEN** the port check passes for that value

#### Scenario: Empty allowlist
- **WHEN** the config holds `allowlist: []`, or no `allowlist` key
- **THEN** the server does not start and the error names `allowlist`

#### Scenario: Unedited example
- **WHEN** the operator copies the example config and starts the server without editing it
- **THEN** the server does not start and the error says that a value is a placeholder

#### Scenario: Missing config file
- **WHEN** the config file does not exist
- **THEN** the server does not start and the error says to copy the example file and fill it in, or to pass `--config`

#### Scenario: Malformed YAML
- **WHEN** the config file holds text that is not valid YAML, is empty, or holds a list at the top level
- **THEN** the server does not start and the error names the file

#### Scenario: Unknown flag
- **WHEN** the server starts with a flag that it does not define
- **THEN** the server does not start

### Requirement: No outbound network
The server SHALL NOT make an outbound network request. The web part SHALL NOT load a script, a style, a font or an image from a third-party host. The server SHALL NOT bind a wildcard address.

#### Scenario: Server code
- **WHEN** a test scans the server source
- **THEN** it finds no `fetch(`, no HTTP client call, no raw socket import, no WebSocket and no wildcard bind address

#### Scenario: Web code
- **WHEN** a test scans the web source and the page template
- **THEN** it finds no `http://` or `https://` reference
