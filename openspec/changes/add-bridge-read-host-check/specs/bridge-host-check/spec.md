## ADDED Requirements

### Requirement: Loopback host for a request without identity
WHILE a request has no identity header, the server SHALL answer 403 unless the `Host` header is `localhost`, `127.0.0.1` or `[::1]`, with or without a port. The server SHALL apply this to every method, to the event streams and to the static files. A request that has the identity header SHALL NOT be subject to this check.

#### Scenario: Read with a rebound host
- **WHEN** a GET request has no identity header, `devLogin` is set and `Host` is not a loopback name
- **THEN** the server answers 403

#### Scenario: Head, stream and static file
- **WHEN** a HEAD request, an event stream request or a static file request has no identity header and a `Host` that is not a loopback name
- **THEN** the server answers 403

#### Scenario: Loopback host
- **WHEN** a request has no identity header, `devLogin` is set and `Host` is a loopback name
- **THEN** the server serves it

#### Scenario: Missing host
- **WHEN** a request has neither an identity header nor a `Host` header
- **THEN** the server answers 403

#### Scenario: Look-alike host
- **WHEN** a request has no identity header and `Host` only contains a loopback name, such as `localhost.example.test`
- **THEN** the server answers 403

#### Scenario: Request through the proxy
- **WHEN** a request has an allowlisted identity header and any `Host`
- **THEN** the server serves it
