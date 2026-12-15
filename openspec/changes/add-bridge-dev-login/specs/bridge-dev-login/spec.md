## ADDED Requirements

### Requirement: Optional local-viewing login
The server SHALL accept an optional `devLogin` value from the config file and from the flag `--dev-login`. The flag SHALL override the file. The value SHALL follow the same rules as other config strings: non-empty and not a placeholder. The value SHALL match an allowlist entry.

#### Scenario: Valid value
- **WHEN** `devLogin` is a non-empty value that matches an allowlist entry
- **THEN** the server starts

#### Scenario: Flag overrides file
- **WHEN** the file sets one `devLogin` and the flag sets another allowlisted value
- **THEN** the server uses the flag value

#### Scenario: Invalid value
- **WHEN** `devLogin` is empty, a placeholder, not a string, or not an allowlist entry
- **THEN** the server refuses to start with an error that names `devLogin` and its source

### Requirement: Gate fallback
WHILE `devLogin` is set, a request without the identity header SHALL be treated as that login. A request that has the header SHALL use the header value. WHILE `devLogin` is not set, a request without the header SHALL get 403.

#### Scenario: No header, devLogin set
- **WHEN** a request has no identity header and `devLogin` is set
- **THEN** the gate treats it as the `devLogin` login and serves it

#### Scenario: Header present
- **WHEN** a request has an identity header that is not on the allowlist and `devLogin` is set
- **THEN** the gate answers 403

#### Scenario: No header, devLogin not set
- **WHEN** a request has no identity header and `devLogin` is not set
- **THEN** the gate answers 403

### Requirement: Start warning
WHEN `devLogin` is set, the server SHALL print one warning line at start that says the header check is relaxed for local viewing.

#### Scenario: Warning shown
- **WHEN** the server starts with `devLogin` set
- **THEN** one warning line about the relaxed header check appears in the process output

#### Scenario: No warning
- **WHEN** the server starts without `devLogin`
- **THEN** no such warning appears

### Requirement: Loopback bind unchanged
The server SHALL keep the fixed loopback bind. The change SHALL add no other bind option.

#### Scenario: Bind address
- **WHEN** the server starts with `devLogin` set
- **THEN** it listens on the loopback address only
