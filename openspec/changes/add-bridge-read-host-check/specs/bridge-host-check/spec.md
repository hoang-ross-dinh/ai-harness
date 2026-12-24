## ADDED Requirements

### Requirement: Allowed host for every request
The server SHALL answer 403 to a request unless its `Host` header is `localhost`, `127.0.0.1` or `[::1]`, or equals the configured `tailnetHost`, with or without a port. The comparison SHALL ignore case. The server SHALL apply this to every method, to the event streams and to the static files. The identity header SHALL NOT change the result. WHILE `tailnetHost` is not set, the server SHALL serve only a loopback `Host`.

#### Scenario: Read with a rebound host
- **WHEN** a GET request has a `Host` that is not an allowed name
- **THEN** the server answers 403, whether or not the request has an identity header and whether or not `devLogin` is set

#### Scenario: Head, stream and static file
- **WHEN** a HEAD request, an event stream request or a static file request has a `Host` that is not an allowed name
- **THEN** the server answers 403

#### Scenario: Forged write headers
- **WHEN** a write request has an allowlisted identity header, a matching `Origin`, `X-Bridge-Write: 1` and a `Host` that is not an allowed name
- **THEN** the server answers 403

#### Scenario: Loopback host
- **WHEN** a request has a loopback `Host` and passes the identity gate
- **THEN** the server serves it

#### Scenario: Request through the forward
- **WHEN** `tailnetHost` is set, and a request has an allowlisted identity header and that name as `Host`
- **THEN** the server serves it

#### Scenario: Forward without the key
- **WHEN** `tailnetHost` is not set and a request has a non-loopback `Host`
- **THEN** the server answers 403

#### Scenario: Missing host
- **WHEN** a request has no `Host` header
- **THEN** the server answers 403

#### Scenario: Look-alike host
- **WHEN** a request has a `Host` that only contains an allowed name, such as `localhost.example.test` or `evil.<tailnetHost>`
- **THEN** the server answers 403

### Requirement: Optional tailnet host name
The server SHALL accept an optional `tailnetHost` value from the config file. The value SHALL be a bare host name without scheme, port, path or wildcard, and not a placeholder. The server SHALL lowercase it.

#### Scenario: Valid value
- **WHEN** `tailnetHost` is a bare host name
- **THEN** the server starts and serves that name

#### Scenario: Invalid value
- **WHEN** `tailnetHost` is empty, a placeholder, not a string, a URL, or a name with a port, path or wildcard
- **THEN** the server refuses to start with an error that names `tailnetHost`
