# firstmate-bridge

A read-only web dashboard that shows, in a browser, what the Quarterdeck pane shows for one firstmate environment.
This directory holds the server, the web part, the settings database and synthetic fixtures.

## Layout

- `server/`: Hono server (Node, TypeScript). It serves the built web part and the API.
- `server/crew/records/`: the generated copy of the shared records reader, `packages/firstmate-records`. Do not edit it here: edit the package and run `yarn sync` there. A test fails when the copy drifts.
- `web/`: React, Ant Design and TanStack Query. Vite builds it into `dist/web/`.
- `prisma/`: the settings schema and its migrations. The Prisma client is generated into `server/generated/` (gitignored) by `yarn install` and `yarn build`.
- `fixtures/`: invented firstmate records, synthetic only. See `fixtures/README.md`.
- `tests/`: Vitest tests.

## Commands

```
yarn install
yarn test       # unit tests (Vitest)
yarn build      # type check, compile the server to dist/server, build the web part to dist/web
yarn start      # apply the migrations, then run the compiled server
```

## Local config

Copy `bridge.config.example.yaml` to `bridge.config.yaml` and fill in the values. The real file is gitignored.

| Flag | Meaning |
|---|---|
| `--config <path>` | Read this YAML file instead of `bridge.config.yaml` in the working directory |
| `--port <n>` | Override `port` from the file |
| `--host-label <text>` | Override `hostLabel` from the file |
| `--dev-login <login>` | Override `devLogin` from the file. For local viewing only |

Flags replace single values and are checked like file values. Example: `yarn start --config ./other.yaml --port 4100`.

| Key | Meaning |
|---|---|
| `hostLabel` | Name shown for this machine |
| `port` | TCP port on `127.0.0.1` |
| `allowlist` | Logins allowed in. Matched exactly against `Tailscale-User-Login` |
| `homes` | Absolute paths of the firstmate homes. The first is the main home: its `data/secondmates.md` names the deck homes |
| `jiraBase` | Optional. An `https://` prefix, such as `https://jira.example.test/browse/`. The Tasks page links a Jira key as this prefix plus the key. Without it the key shows as text. The page never calls Jira |
| `devLogin` | Optional. For local viewing only. A request without `Tailscale-User-Login` is treated as this login. It must match an allowlist entry. Never set it on a shared box |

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
| `GET /api/tasks` | `{ envId, tasks, errors }`, the tasks of the backlogs, read again at each request |
| `GET /api/tasks/<key>` | `{ envId, task }`, or 404 when no task has the key. The key is the task id in the main home and `<mate>:<id>` in a deck home. It is only compared with the keys of the list |

`errors` lists the records that could not be read, as `<id>.<kind>`. Their agents keep the last known state.
While a client is connected the server reads the records at the refresh interval (2 seconds by default). A changed refresh applies from the next poll.

## Settings

Settings live in a SQLite database, `data/bridge.db` in the app's own data folder (gitignored, `BRIDGE_DATA_DIR` moves it). The server reaches it only through the Prisma client, and it refuses a data folder inside a firstmate home. `yarn start` applies the committed migrations first. With nothing stored, the Quarterdeck defaults apply. Settings are shared by every tab and device. Both the live page and the demo page open the settings in a slide-in panel from the header Settings button (`#/settings` opens it directly). The panel shows the tab of the open page first and General last. The eighth setting, `mode`, is the "Collapse idle/done" switch on the crew card header only. The panel has no control for it.

## Demo crew

Open `http://127.0.0.1:<port>/#/demo` (the short form `#demo` also works) to see an invented crew on the target look: left menu, header with the light/dark toggle, crew map with a toolbar (Live/Demo switch, connection state, update time and pause) and state counters, a legend popover, messages panel and the Settings panel. The live page draws the same shell. The page reads no record and opens no crew stream. The scenario plays for about a minute, then the crew stays as it is. The theme choice is kept in the browser, not in the settings database.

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
The task reader of the Tasks page uses the same file system. It reads `data/backlog.md` of the main home and of each local deck home, `data/recap.json` of the main home, and `state/<id>.status` and the names in `state/` for each task id of a backlog. It skips remote decks. A home without `data/secondmates.md` is read as one deck named after its folder.
To tell a gone agent from a live one it runs `tmux list-windows` with a fixed argument list and no shell. When that fails, no agent counts as gone.

A second mate whose route in `data/secondmates.md` has `host:` runs on another machine. The reader never contacts that machine. It reads the mirror home `state/remote-crew/<id>/` of the main home, which a producer outside Bridge keeps up to date:

- The same records as a local home, under the mirror's own `state/`: `<id>.meta`, `<id>.status`, `<id>.busy-state`, `<id>.inbox.attention`, and the `*.msg` files of each inbox and its `handled/` folder.
- `.source`: one line, `<id> <host> <home>`. The reader believes the mirror only when this line equals the id, `host:` and `home:` of the route.
- `.link`: `live <epoch>` or `lost <epoch> <reason>`. A `live` line older than 120 seconds counts as lost, and so does a missing file. While the link is lost, the crew map marks the deck and draws its workers dim, with their last state.
- `windows`: the live agent windows on the remote machine, one for each line. A worker whose window is not listed is gone. Without this file, no worker of that deck counts as gone.
- `.omitted`: the record paths that the producer did not copy because they were over a size limit. Each one is reported in `errors`, and its worker keeps the last state.

The mate line of a remote deck shows a cloud icon and a tag with the `host:` of the route, as written. This stays while the link is lost.

A route id that is `.`, `..` or does not match `^[A-Za-z0-9][A-Za-z0-9._-]*$` is skipped and reported as `<id>.route`. A repeated id keeps its first route and is reported as `<id>.duplicate`.

## Tasks page

Open `http://127.0.0.1:<port>/#/tasks`. The page lists the backlog tasks by state and opens one task in a modal at `#/tasks/<key>`. It reads at the `refresh` interval and changes nothing.

To review it locally:

1. Copy `bridge.config.example.yaml` to `bridge.config.yaml` (gitignored). Set `port`, one `allowlist` entry, the same login as `devLogin`, and the firstmate home in `homes`.
2. Run `yarn build`, then `yarn start`. The server binds `127.0.0.1` only.
3. Open `http://127.0.0.1:<port>/#/tasks`. Click a row to open a task. Use Previous and Next or the Left and Right keys, and Esc to close.

## Access

- The server binds `127.0.0.1` only. The address is fixed in code.
- Every route returns 403 unless `Tailscale-User-Login` exactly matches an allowlist entry.
- `devLogin` (or `--dev-login`) is for local viewing in a plain browser only. A request without the header is then treated as that login, and the server prints a warning at start. A request with the header still uses the header value. Do not set it on a shared box.
- The server makes no outbound request, and the web part loads nothing from a third-party host.

## Run on the box

This runbook uses these placeholders. Replace each one with your own value.

| Placeholder | Meaning |
|---|---|
| `<box>` | The machine that runs Bridge |
| `<port>` | The TCP port from `port` in `bridge.config.yaml` |
| `<login>` | A Tailscale login that may open Bridge |
| `<home-path>` | The home folder of the service user |
| `<app-dir>` | This app's directory, with `dist/` already built |
| `<node-path>` | The folder that holds the `node` and `yarn` binaries |

### Local config

The service reads its host label, port, allowlist and firstmate home paths from `<app-dir>/bridge.config.yaml`. That file is gitignored. Create it from `bridge.config.example.yaml` on `<box>`. The unit below starts the server in `<app-dir>` and passes no flag, so the server finds the file there. To read another path, add `--config <path>` to the `ExecStart` line.

### Service

Create `<home-path>/.config/systemd/user/firstmate-bridge.service`:

```
[Unit]
Description=Firstmate Bridge

[Service]
WorkingDirectory=<app-dir>
Environment=PATH=<node-path>:/usr/local/bin:/usr/bin:/bin
ExecStart=<node-path>/yarn start
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
```

Then run these commands as the service user:

```
systemctl --user daemon-reload
systemctl --user enable --now firstmate-bridge.service
```

`Restart=always` restarts the server after a crash. A user service starts at boot only while the user has a lingering session, so enable linger once for the service user:

```
loginctl enable-linger <login-of-the-service-user>
```

Without linger, the service stops when the last login session ends and does not start again after a restart of `<box>` until someone logs in.

### Forward

The server binds `127.0.0.1` only. No other address can reach it. The Tailscale forward is the only way in. Run this once on `<box>`:

```
tailscale serve --bg --https=<port>
```

Then open `https://<box>:<port>` from a device on the same tailnet. The forward adds the `Tailscale-User-Login` header that the server checks.

### Allowlist

- A request without a `Tailscale-User-Login` header that exactly matches an allowlist entry gets 403.
- An empty or missing `allowlist` stops the server at start. It does not run open.
- To let another person in, add their `<login>` to `allowlist` and restart the service: `systemctl --user restart firstmate-bridge.service`.

## Run on macOS (launchd)

A launchd user agent starts Bridge when the laptop user logs in. It runs the same command as the service above (`yarn start`) and binds `127.0.0.1` only. This section adds no forward: do not run `tailscale serve` or `tailscale funnel` for it, and bind no other address.

| Placeholder | Meaning |
|---|---|
| `<repo-path>` | The checkout of this repository |
| `<app-dir>` | `<repo-path>/apps/firstmate-bridge`, with `dist/` already built (`yarn build`) |
| `<node-path>` | The folder that holds the `node` and `yarn` binaries |
| `<home>` | The home folder of the logged-in user |

`<app-dir>/bridge.config.yaml` must exist (see Local config). Its `homes` lists the main firstmate home first. The agent starts the server in `<app-dir>`, so the server finds the file there.

### Install

The template is `launchd/local.firstmate-bridge.plist.template`. It uses the tokens `__APP_DIR__`, `__NODE_PATH__` and `__HOME__`. launchd does not expand `~` or `$HOME`, so the install fills in absolute paths.

```
mkdir -p <home>/Library/LaunchAgents <home>/Library/Logs/firstmate-bridge
sed -e 's|__APP_DIR__|<app-dir>|g' -e 's|__NODE_PATH__|<node-path>|g' -e 's|__HOME__|<home>|g' \
  <app-dir>/launchd/local.firstmate-bridge.plist.template \
  > <home>/Library/LaunchAgents/local.firstmate-bridge.plist
plutil -lint <home>/Library/LaunchAgents/local.firstmate-bridge.plist
launchctl bootstrap gui/$UID <home>/Library/LaunchAgents/local.firstmate-bridge.plist
```

`RunAtLoad` starts the server at once and at each later login. `KeepAlive` starts it again after an exit, at most once every 5 seconds (`ThrottleInterval`).

### Status and logs

```
launchctl print gui/$UID/local.firstmate-bridge
launchctl kickstart -k gui/$UID/local.firstmate-bridge   # restart now
tail -f <home>/Library/Logs/firstmate-bridge/bridge.out.log <home>/Library/Logs/firstmate-bridge/bridge.err.log
```

The server prints its address and port to `bridge.out.log` at start. Startup errors, such as a bad config, go to `bridge.err.log`.

### Open the page

Every route returns 403 without a `Tailscale-User-Login` header that matches the allowlist. On this laptop, set `devLogin` in `bridge.config.yaml` to an allowlist entry and open `http://127.0.0.1:<port>`. Restart the agent with `kickstart -k` after each config change.

### Uninstall

```
launchctl bootout gui/$UID/local.firstmate-bridge
rm <home>/Library/LaunchAgents/local.firstmate-bridge.plist
```

The logs stay in `<home>/Library/Logs/firstmate-bridge/`. Remove that folder by hand if you want them gone.
