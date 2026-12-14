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
The server SHALL read its host label, port, allowlist and firstmate homes from a config file at start. IF the allowlist is missing or empty, THEN the server SHALL refuse to start and SHALL name the allowlist in the error. IF a required value is empty, is not of its type or is still a `<placeholder>` from the example file, THEN the server SHALL refuse to start and SHALL name the value. The port SHALL be an integer from 0 to 65535. IF the config file cannot be read, THEN the server SHALL refuse to start and the error SHALL tell the operator to copy the example file and fill it in.

#### Scenario: Empty allowlist
- **WHEN** the config holds `"allowlist": []`, or no `allowlist` key
- **THEN** the server does not start and the error names `allowlist`

#### Scenario: Unedited example
- **WHEN** the operator copies the example config and starts the server without editing it
- **THEN** the server does not start and the error says that a value is a placeholder

#### Scenario: Missing config file
- **WHEN** the config file does not exist
- **THEN** the server does not start and the error says to copy the example file and fill it in

### Requirement: No outbound network
The server SHALL NOT make an outbound network request. The web part SHALL NOT load a script, a style, a font or an image from a third-party host. The server SHALL NOT bind a wildcard address.

#### Scenario: Server code
- **WHEN** a test scans the server source
- **THEN** it finds no `fetch(`, no HTTP client call, no raw socket import, no WebSocket and no wildcard bind address

#### Scenario: Web code
- **WHEN** a test scans the web source and the page template
- **THEN** it finds no `http://` or `https://` reference
