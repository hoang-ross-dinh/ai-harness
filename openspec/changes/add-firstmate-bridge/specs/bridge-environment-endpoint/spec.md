## ADDED Requirements

### Requirement: Environment endpoint
The server SHALL answer `GET /api/env` with a JSON object that holds `envId`, `hostLabel` and `homes`. `hostLabel` and `homes` SHALL be the values of the config. The route SHALL sit behind the identity gate.

#### Scenario: Environment answer
- **WHEN** a request with an allowlisted login asks `GET /api/env`
- **THEN** the answer is `{ envId, hostLabel, homes }` with the host label and the home list of the config

#### Scenario: No login
- **WHEN** a request with no allowlisted login asks `GET /api/env`
- **THEN** the server answers 403

### Requirement: Environment id
The server SHALL derive `envId` from the host label and the first home of the config: the first 12 hex characters of the SHA-256 of `<hostLabel>`, a line feed and `<first home>`. The id SHALL need no setting and SHALL be the same at every start of the same config. Two environments with another host label or another first home SHALL have another id. The id is not a secret. Every payload of the server SHALL carry it: the crew snapshot, the crew events, the settings answer and the settings events.

#### Scenario: Same id after a restart
- **WHEN** the server starts twice with the same config
- **THEN** both starts answer the same `envId`

#### Scenario: Another environment
- **WHEN** another config differs in the host label or in the first home
- **THEN** its `envId` differs

#### Scenario: Payloads name the environment
- **WHEN** a client reads the crew, the settings or either stream
- **THEN** each payload and each event holds the same `envId` as `GET /api/env`
