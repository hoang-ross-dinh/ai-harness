## Context

The server of the earlier changes defined the environment, crew and settings routes inline in the app builder. Each route set depends on a different part of the server: the environment answer, the feed and the settings hub.

## Decisions

1. **One sub-app for each resource.** Each sub-app is a function that takes what it needs, for example the feed or the settings hub, and returns a router. It holds no gate and no static file route.
2. **The app builder mounts them in one place.** It registers the gate on `*` first, then mounts the sub-apps, then the static files.
3. **Paths stay as they were.** The mounts keep every full path, method, payload and status code. A test that called a route before the split calls it the same way after.

## Out of scope

- A new route or a changed payload.
- Per-route authorisation. The gate is the only check.
