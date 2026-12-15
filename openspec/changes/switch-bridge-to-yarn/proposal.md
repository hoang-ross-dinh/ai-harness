## Why

The Bridge app installs and runs with npm today. The maintainer works with Yarn on every other project, so one more package manager on the same machine is friction. Yarn 1 (classic) reads the same `package.json`, so the move needs no change to the dependency list.

## What Changes

- Replace `package-lock.json` with `yarn.lock`, which names only the public npm registry.
- Write every documented command with `yarn`: install, test, build, start, and the service `ExecStart` line.
- Update the test skip message that names the build command.
- Add the capability `bridge-tooling`: the app SHALL install, test, build and start with Yarn.

## Capabilities

### New Capabilities
- `bridge-tooling`

### Modified Capabilities
None.

## Impact

- Changed: the lockfile, the README and runbook commands, one test message, one comment in the app `.gitignore`.
- The dependency list and the scripts in `package.json` stay the same.
- Existing deployments change their service unit to `<node-path>/yarn start`.
