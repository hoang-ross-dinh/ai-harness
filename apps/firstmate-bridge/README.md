# firstmate-bridge

A read-only web dashboard that shows, in a browser, what the Quarterdeck pane shows for one firstmate environment.
This directory holds the foundation: the server and web skeletons, the access gate and synthetic fixtures. The live read path, crew view and settings come in later phases.

## Layout

- `server/`: Hono server (Node, TypeScript). It serves the built web part and the API.
- `web/`: React, Ant Design and TanStack Query. Vite builds it into `dist/web/`.
- `fixtures/`: invented firstmate records, synthetic only. See `fixtures/README.md`.
- `tests/`: Vitest tests.

## Commands

```
npm install
npm test        # unit tests (Vitest)
npm run build   # type check, compile the server to dist/server, build the web part to dist/web
npm start       # run the compiled server
```

## Local config

Copy `bridge.config.example.json` to `bridge.config.json` and fill in the values. The real file is gitignored.
Set `BRIDGE_CONFIG` to read another path.

| Key | Meaning |
|---|---|
| `hostLabel` | Name shown for this machine |
| `port` | TCP port on `127.0.0.1` |
| `allowlist` | Logins allowed in. Matched exactly against `Tailscale-User-Login` |
| `homes` | Absolute paths of the firstmate homes. The first is the main home: its `data/secondmates.md` names the deck homes |

The server refuses to start when the allowlist is empty or missing, or when a value is still a `<placeholder>`.

## API

Every payload carries `envId`, the id of this environment.

| Route | Answer |
|---|---|
| `GET /api/env` | `{ envId, hostLabel, homes }` |
| `GET /api/crew` | `{ envId, crew, errors }`, one snapshot |
| `GET /api/crew/stream` | Server-sent events. The first `crew` event is the current state. Another follows only when a read changes it. An idle fleet sends nothing |

`errors` lists the records that could not be read, as `<id>.<kind>`. Their agents keep the last known state.
While a client is connected the server reads the records every 2 seconds.

## Read-only boundary

The reader takes a file system with `read` and `list` only, so it cannot write. It reads `data/secondmates.md`, and in `state/` the `.meta`, `.status`, `.busy-state` and `.inbox.attention` records and the `*.msg` files of each inbox and its `handled/` folder.
To tell a gone agent from a live one it runs `tmux list-windows` with a fixed argument list and no shell. When that fails, no agent counts as gone.

## Access

- The server binds `127.0.0.1` only. The address is fixed in code.
- Every route returns 403 unless `Tailscale-User-Login` exactly matches an allowlist entry.
- The server makes no outbound request, and the web part loads nothing from a third-party host.
