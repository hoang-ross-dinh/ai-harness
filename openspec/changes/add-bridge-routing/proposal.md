## Why

The server defined every route in one function. Each new resource made that function longer and mixed the gate, the crew stream, the settings and the environment answer. One sub-app for each resource keeps each resource in its own file and keeps the gate in one place.

## What Changes

- Split the server routes into one sub-app for each resource: environment, crew and settings. The app builder mounts them.
- Add the capability `bridge-routing`: the shape of the route set and the rule that the gate covers every mount.
- No URL, method, payload or status changes. This is a refactor with a spec for the part that must not move.

## Capabilities

### New Capabilities
- `bridge-routing`

### Modified Capabilities
None. The behaviour of each route stays that of its own capability.

## Trade-offs

- **The gate stays in the app builder.** A sub-app does not register the gate. A new sub-app is covered because the gate sits on `*` before any mount. The cost is that a future sub-app can not opt out, which is the point.
- **One mount list, no route registry.** The app builder lists the mounts. A registry that discovers sub-apps would hide which paths exist.

## Impact

- Changed: `apps/firstmate-bridge/server/app.ts` and three new files under `server/routes/`.
- No change for a client.
