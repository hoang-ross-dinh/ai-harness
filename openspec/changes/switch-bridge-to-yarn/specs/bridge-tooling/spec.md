## ADDED Requirements

### Requirement: Yarn is the package manager
The app SHALL install, test, build and start with Yarn 1. The repository SHALL hold `yarn.lock` and SHALL NOT hold `package-lock.json`. Every documented command, including the service `ExecStart` line, SHALL use `yarn`.

#### Scenario: Frozen install
- **WHEN** an operator runs `yarn install --frozen-lockfile` in the app directory
- **THEN** the install succeeds and the generated database client exists

#### Scenario: Lockfile and manifest disagree
- **WHEN** `package.json` lists a dependency range that `yarn.lock` does not satisfy
- **THEN** `yarn install --frozen-lockfile` fails

#### Scenario: Documented commands
- **WHEN** an operator follows the README commands table or the runbook
- **THEN** every command starts with `yarn` and none starts with `npm`

### Requirement: Public registry only
`yarn.lock` SHALL name only the public npm registry as the source of each package.

#### Scenario: Resolved hosts
- **WHEN** a reviewer lists the host of every `resolved` URL in `yarn.lock`
- **THEN** the list holds one host, the public npm registry
