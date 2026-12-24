# firstmate-bridge

A web dashboard that shows, in a browser, what the Quarterdeck pane shows for one firstmate environment.
It reads the crew and the tasks. The only thing it writes is comments on tasks, and it writes them through one firstmate command (see [Task comments](#task-comments)).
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
| `tailnetHost` | Optional. The host name that `tailscale serve` forwards in the `Host` header, such as `box.tailnet.example.test`, without scheme, port or path. Set it on a box behind the forward. Without it only a loopback `Host` is served |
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
| `GET /api/tasks` | `{ envId, tasks, homes, errors }`, the tasks of all homes, read again at each request. Each task has `home` and, in a home with comments, `comments: { open, unsent }`. `homes` lists each home with `comments: 'on' \| 'off'`, a `reason` and a `note` when off (`not-beads` or `no-script`) and `unsent` when on |
| `GET /api/tasks/<key>` | `{ envId, task }`, or 404 when no task has the key. The key is the task id in the main home and `<mate>:<id>` in a deck home. It is only compared with the keys of the list |

The comment routes are in [Task comments](#task-comments).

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

## Read boundary

The server writes its own database file and nothing else. The reader takes a file system with `read` and `list` only, so it cannot write. It reads `data/secondmates.md`, and in `state/` the `.meta`, `.status`, `.busy-state` and `.inbox.attention` records and the `*.msg` files of each inbox and its `handled/` folder.
The task reader of the Tasks page uses the same file system. It reads `data/recap.json` of the main home, and `state/<id>.status` and the names in `state/` for each task id. It skips remote decks. A home without `data/secondmates.md` is read as one deck named after its folder.
The tasks of a home come from one of two sources:

- A home with `backend = "beads"` as a root key in `.tasks.toml` is read through `bd --readonly list --all --json`. The server sets `BEADS_DIR` itself to the `[beads] path` of that file (default `.beads` in the home). It never passes on the `BEADS_DIR` of its own environment. The `bridge_comments` metadata of an issue is the comment store and is never copied into a task.
- Any other home keeps the reader of `data/backlog.md`.

A beads home whose read fails shows the error `<id>.beads` and no tasks. It does not fall back to its backlog file.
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

Open `http://127.0.0.1:<port>/#/tasks`. The page lists the tasks by state and opens one task in a modal at `#/tasks/<key>`. It reads at the `refresh` interval. The task data is read-only. Only comments can be written.

The description, problem and context of a task and every comment are drawn as markdown. The page reads headings, lists, quotes, fenced code, rules, emphasis, inline code and links. Raw HTML shows as characters, and a link must be `http`, `https` or `mailto`. The edit and compose boxes hold the raw text, and the stored text stays raw. For a beads home the description is the `description` of the issue, cut at 20000 characters, and it has no edit.

To review it locally:

1. Copy `bridge.config.example.yaml` to `bridge.config.yaml` (gitignored). Set `port`, one `allowlist` entry, the same login as `devLogin`, and the firstmate home in `homes`.
2. Run `yarn build`, then `yarn start`. The server binds `127.0.0.1` only.
3. Open `http://127.0.0.1:<port>/#/tasks`. Click a row to open a task. Use Previous and Next or the Left and Right keys, and Esc to close.

## Task comments

A comment is a note of the captain on one task. It is saved with the task and goes to the firstmate only when the captain presses Send, so a comment does not wake the firstmate.

The Bridge never writes a beads store or a firstmate queue. Each write runs the command `bin/fm-bridge-comments.sh` of the firstmate home, with the comment text on stdin and never in the arguments. The command contract is in the header of that script.

- A home has comments `on` when it is a beads home on this machine and the home holds an executable `bin/fm-bridge-comments.sh`.
- A beads home without the script shows `no-script`. A markdown home shows `not-beads`. Neither shows a comment box. The page shows a `note` that names the home and says what to do, for example "Comments are off for reef-mate. Its copy of firstmate is too old: bin/fm-bridge-comments.sh is missing or not executable. Update that home, then reload this page." Remote homes are not read at all.
- The task modal has a Comments section with add, reply, edit, delete, Mark resolved and Reopen. A comment that was sent is locked.
- A write shows in the same tick as the click, and the call runs in the background. A new comment shows a Saving mark and has no Edit, Delete or Reply until it is saved. If the Bridge refuses a write, the page removes it, puts the text back in its box and shows the reason. Send for a home waits for its saving comments.
- The header shows one Send button for each home with unsent comments. The dialog lists the comments by task and asks before it sends. One Send posts all unsent comments of the home as one message.

| Route | Answer |
|---|---|
| `GET /api/tasks/<key>/comments` | The threads of the task |
| `POST /api/tasks/<key>/comments` | `{ text, replyTo? }` adds a comment or a reply |
| `PUT /api/tasks/<key>/comments/<id>` | `{ text }` edits an unsent comment |
| `DELETE /api/tasks/<key>/comments/<id>` | Deletes an unsent comment |
| `PUT /api/tasks/<key>/threads/<id>` | `{ status: 'open' \| 'resolved' }` |
| `GET /api/homes/<home>/unsent` | The unsent comments of the home, grouped by task |
| `POST /api/homes/<home>/send` | Sends them as one message |

The command exit codes map to HTTP codes: 2 to 400, 3 and 5 to 409, 4 to 404, and a failure, a timeout or an unreadable answer to 502 with a fixed message. The page polls `GET /api/tasks`, which runs one `list` call of the command for each home with comments.

Every write route (any request other than GET or HEAD under `/api`) also passes a write guard. The guard refuses with 403 unless all of these hold: the `Origin` header, when present, matches `Host`. `Sec-Fetch-Site` is `same-origin` or `none`. A request body is `application/json`. The header `X-Bridge-Write: 1` is present. The `Host` check of the Access section applies to every request, writes included. A page of another origin can therefore not add a comment or Send.

## Access

- The server binds `127.0.0.1` only. The address is fixed in code.
- Every route returns 403 unless `Tailscale-User-Login` exactly matches an allowlist entry.
- Every request gets 403 unless its `Host` is `localhost`, `127.0.0.1` or `[::1]`, or equals `tailnetHost`. This applies with or without `Tailscale-User-Login`, to every method (GET and HEAD too), the event streams and the static files. A web page that the operator visits can rebind its own host name to `127.0.0.1`. Its script is then same-origin, so it can read the task list and can set `Tailscale-User-Login` itself. Only the `Host` check stops it. Without `tailnetHost`, only a loopback `Host` is served.
- `devLogin` (or `--dev-login`) is for local viewing in a plain browser only. A request without the header is then treated as that login, and the server prints a warning at start. A request with the header still uses the header value. Do not set it on a shared box.
- The server makes no network request, and the web part loads nothing from a third-party host. It starts `tmux`, `bd` and the comment command as local child processes with a fixed environment.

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

Then open `https://<box>:<port>` from a device on the same tailnet. The forward adds the `Tailscale-User-Login` header that the server checks. It also passes the tailnet name of `<box>` in the `Host` header.

Set that name as `tailnetHost` in `bridge.config.yaml`, then restart the service. Use the full name, for example `box.tailnet.example.test`. Without `tailnetHost`, the server answers 403 to every request that comes through the forward, because only a loopback `Host` is served. The header does not replace this check: a web page that uses DNS rebinding can set the header itself.

### Allowlist

- A request without a `Tailscale-User-Login` header that exactly matches an allowlist entry gets 403.
- An empty or missing `allowlist` stops the server at start. It does not run open.
- To let another person in, add their `<login>` to `allowlist` and restart the service: `systemctl --user restart firstmate-bridge.service`.

## Run on macOS (launchd)

One command installs a launchd user agent that starts Bridge when you log in. The agent runs `yarn start` and binds `127.0.0.1` only. This section adds no forward: do not run `tailscale serve` or `tailscale funnel` for it, and bind no other address.

The command is `bin/fm-bridge-macos`. The agent runs `bin/fm-bridge` instead of `yarn`. That file is a symlink to the command, and macOS lists a background item by the file name of its program, so the list shows `fm-bridge`.

Before the first install:

1. Run `yarn install` and `yarn build` in this directory.
2. Copy `bridge.config.example.yaml` to `bridge.config.yaml` and fill it in (see Local config). Its `homes` lists the main firstmate home first. The install never creates or changes this file. It stops with a message when the file is missing.
3. Have `node`, `yarn`, `bd`, `jq` and `tmux` installed. The agent gets `PATH` = the folder of the `node` found at install, then `/opt/homebrew/bin`, `/usr/local/bin`, `/usr/bin` and `/bin`. The install warns when `bd`, `jq` or `tmux` is not on that `PATH`.

```
bin/fm-bridge-macos install     # write ~/Library/LaunchAgents/local.firstmate-bridge.plist, load it, print the address
bin/fm-bridge-macos status      # plist, loaded or not, state and pid, address, log files. Exit 0 only when loaded
bin/fm-bridge-macos uninstall   # unload the agent and delete its plist only
```

- `install` is safe to run again. It replaces the loaded agent with a fresh plist. This also upgrades an agent that the old manual steps registered: the macOS list showed it as `yarn`, and after `install` the same label shows as `fm-bridge`, with no second item and no `sudo`. Run it again after you move the checkout, change the node version, or rebuild with a new node.
- `install` prints the address, `http://127.0.0.1:<port>` with the `port` of the config.
- `uninstall` leaves `bridge.config.yaml`, the `data/` folder and the logs. Remove the log folder by hand if you want it gone.
- `start` is what launchd runs. It is not for manual use. `install` records the node folder in the plist. When that folder is gone, for example after an nvm cleanup, `start` writes `node not found at <path> (the path recorded at install). Run ... install again.` to the error log and exits. launchd then retries every 5 seconds until you run `install` again.

`RunAtLoad` starts the server at once and at each later login. `KeepAlive` starts it again after an exit, at most once every 5 seconds (`ThrottleInterval`).

### Logs

```
tail -f ~/Library/Logs/firstmate-bridge/local.firstmate-bridge.out.log ~/Library/Logs/firstmate-bridge/local.firstmate-bridge.err.log
launchctl kickstart -k gui/$UID/local.firstmate-bridge   # restart now, for example after a config change
```

The server prints its address and port to the `.out.log` file at start. Startup errors, such as a bad config, go to the `.err.log` file.

### Open the page

Every route returns 403 without a `Tailscale-User-Login` header that matches the allowlist. On this laptop, set `devLogin` in `bridge.config.yaml` to an allowlist entry and open the address that `install` printed. Restart the agent with `kickstart -k` after each config change.

### Second service on one machine

Two environment variables let a test copy run next to the real one. `FIRSTMATE_BRIDGE_LABEL` sets the launchd label (default `local.firstmate-bridge`), and `FIRSTMATE_BRIDGE_CONFIG` sets the config file (default `bridge.config.yaml` in this directory). Set the same values for `install`, `status` and `uninstall`. Give the copy its own `port` and its own `homes`.

### Linux

The Linux systemd unit above is still written by hand. A matching install command for Linux is a follow-up.
