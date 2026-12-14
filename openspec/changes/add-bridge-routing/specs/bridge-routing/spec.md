## ADDED Requirements

### Requirement: One sub-app for each resource
The server SHALL define its API routes as one sub-app for each resource: the environment routes, the crew routes and the settings routes. The app builder SHALL mount each sub-app at its own path prefix. A sub-app SHALL NOT register the identity gate and SHALL NOT serve static files.

#### Scenario: Resources in their own sub-apps
- **WHEN** a reader lists the route files of the server
- **THEN** the environment, crew and settings routes are each in their own file, and none of them registers the gate

#### Scenario: Mount paths
- **WHEN** the app builder mounts the sub-apps
- **THEN** the environment routes sit under `/api`, the crew routes under `/api/crew` and the settings routes under `/api/settings`

### Requirement: Gate covers every mount
The app builder SHALL register the identity gate on `*` before it mounts any sub-app and before the static files. A route of any sub-app SHALL answer 403 to a request without an allowlisted login.

#### Scenario: Every API route is gated
- **WHEN** a request with no allowlisted login asks any API route of any sub-app
- **THEN** the server answers 403 and runs no route

#### Scenario: Gate registered first
- **WHEN** a new sub-app is mounted after the gate
- **THEN** its routes answer 403 to a request without an allowlisted login, with no change to the sub-app

### Requirement: Routes unchanged
The routes SHALL keep their URLs, methods, payloads and status codes. The server SHALL answer these routes: `GET /api/ping`, `GET /api/env`, `GET /api/crew`, `GET /api/crew/stream`, `GET /api/settings`, `PUT /api/settings` and `GET /api/settings/stream`.

#### Scenario: Same answers
- **WHEN** a client with an allowlisted login asks each of the seven routes
- **THEN** each answers as the capability that owns it requires, with the same payload and status as before the split
