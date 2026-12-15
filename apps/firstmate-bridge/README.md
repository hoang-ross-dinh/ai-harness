# firstmate-bridge

A read-only web dashboard that shows, in a browser, what the Quarterdeck pane shows for one firstmate environment.
This directory holds the server, the web part, the settings database and synthetic fixtures.

## Layout

- `server/`: Hono server (Node, TypeScript). It serves the built web part and the API.
- `web/`: React, Ant Design and TanStack Query. Vite builds it into `dist/web/`.
- `prisma/`: the settings schema and its migrations. The Prisma client is generated into `server/generated/` (gitignored) by `npm install` and `npm run build`.
- `fixtures/`: invented firstmate records, synthetic only. See `fixtures/README.md`.
- `tests/`: Vitest tests.

## Commands

```
npm install
npm test        # unit tests (Vitest)
npm run build   # type check, compile the server to dist/server, build the web part to dist/web
npm start       # apply the migrations, then run the compiled server
```

## Local config

Copy `bridge.config.example.yaml` to `bridge.config.yaml` and fill in the values. The real file is gitignored.

| Flag | Meaning |
|---|---|
| `--config <path>` | Read this YAML file instead of `bridge.config.yaml` in the working directory |
| `--port <n>` | Override `port` from the file |
| `--host-label <text>` | Override `hostLabel` from the file |

Flags replace single values and are checked like file values. Example: `npm start -- --config ./other.yaml --port 4100`.

| Key | Meaning |
|---|---|
| `hostLabel` | Name shown for this machine |
| `port` | TCP port on `127.0.0.1` |
| `allowlist` | Logins allowed in. Matched exactly against `Tailscale-User-Login` |
| `homes` | Absolute paths of the firstmate homes. The first is the main home: its `data/secondmates.md` names the deck homes |

The server refuses to start when the file cannot be read or is not valid YAML, when the allowlist is empty or missing, or when a value is empty, has the wrong type or is still a `<placeholder>`. The error names the key and says whether the value came from the file or from a flag.

## API

Every payload carries `envId`, the id of this environment.

| Route | Answer |
|---|---|
| `GET /api/env` | `{ envId, hostLabel, homes }` |
| `GET /api/crew` | `{ envId, crew, errors }`, one snapshot |
| `GET /api/crew/stream` | Server-sent events. The first `crew` event is the current state. Another follows only when a read changes it. An idle fleet sends nothing |

| `GET /api/settings` | `{ envId, settings }` |
| `PUT /api/settings` | Takes a partial object of settings. Answers 200 with all settings, or 400 and stores nothing when a key or a value is not one of the choices below |
| `GET /api/settings/stream` | Server-sent events. The first `settings` event is the current state. One more follows each stored change |

`errors` lists the records that could not be read, as `<id>.<kind>`. Their agents keep the last known state.
While a client is connected the server reads the records at the refresh interval (2 seconds by default). A changed refresh applies from the next poll.

## Settings

Settings live in a SQLite database, `data/bridge.db` in the app's own data folder (gitignored, `BRIDGE_DATA_DIR` moves it). The server reaches it only through the Prisma client, and it refuses a data folder inside a firstmate home. `npm start` applies the committed migrations first. With nothing stored, the Quarterdeck defaults apply. Settings are shared by every tab and device. The Settings page is `#/settings`.

| Setting | Choices | Default |
|---|---|---|
| `preset` | `default`, `high-contrast`, `colour-blind`, `monochrome` | `default` |
| `time` | `relative`, `clock`, `dynamic` | `dynamic` |
| `box` | `3`, `4`, `5`, `6`, `8`, `10`, `12`, `15` | `5` |
| `blink` | `off`, `1s`, `2s`, `3s`, `5s` | `2s` |
| `speed` | `250`, `500`, `1000` (ms) | `500` |
| `style` | `reverse`, `pulse`, `bold`, `dim` | `pulse` |
| `refresh` | `1s`, `2s`, `5s`, `10s` | `2s` |
| `mode` | `collapse`, `cap` | `collapse` |

Values are strings and are never converted: `5` (a number) is refused where `"5"` is the choice.

## Read-only boundary

The only thing the server writes is its own database file. The reader takes a file system with `read` and `list` only, so it cannot write. It reads `data/secondmates.md`, and in `state/` the `.meta`, `.status`, `.busy-state` and `.inbox.attention` records and the `*.msg` files of each inbox and its `handled/` folder.
To tell a gone agent from a live one it runs `tmux list-windows` with a fixed argument list and no shell. When that fails, no agent counts as gone.

## Access

- The server binds `127.0.0.1` only. The address is fixed in code.
- Every route returns 403 unless `Tailscale-User-Login` exactly matches an allowlist entry.
- The server makes no outbound request, and the web part loads nothing from a third-party host.
