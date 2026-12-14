## Context

A firstmate environment keeps its state in plain files: a list of second mates, and for each agent a meta file, a status log, a busy-state record, a permission marker and an inbox of steer messages. The Quarterdeck mod reads these files and draws them. Bridge reads the same files from a Node server and sends the result to a browser. One environment has one main home and one home for each second mate.

## Decisions

1. **One server per environment, one process, no outbound traffic.** The server is a Hono app on Node. It serves the built web part and the API. The first configured home is the main home. Its `data/secondmates.md` names the deck homes.
2. **The gate is the first middleware, on every route.** It is registered on `*` before any route and before static files, so the 404 page and the static files sit behind it too. It matches the `Tailscale-User-Login` header against the allowlist by exact string. It does no trimming, no case folding and no pattern match.
3. **The bind address is fixed in code.** The server listens on `127.0.0.1`. No setting can change it. The gate is safe only because of this: the forward that sets the login header is the only way a request arrives.
4. **The reader has no write method.** It takes a file system object with `read` and `list` only, so a write is not expressible in it. A static test reads the module to show that it imports no write function.
5. **Last good text beats a hole.** The reader keeps the last text of each path. A record that fails to read shows its last known state and is reported in `errors`. A record that is not there is not an error. Two records are exceptions because a stale copy misleads: the permission marker is cleared when its read fails, and the busy-state record is cleared when the file is deleted.
6. **The model is pure and carries no clock text.** `buildCrew` takes the records and the current time and returns plain data. It carries the time of the last report and never an age string, so an idle fleet gives byte-identical payloads and the feed can compare payloads as text.
7. **The feed pushes on change only.** The feed keeps the last payload as JSON text. After each poll it sends an event only if the text differs. One read runs at a time: a poll that starts while a read runs joins that read. The timer runs only while at least one client listens.
8. **The crew payload is the whole state.** Each event carries the full crew, not a patch. A client that reconnects replaces what it holds with the first event, so the server keeps no replay buffer and no event id.
9. **Settings live in the server's own SQLite file, shared by every device.** The Prisma client is the only way to the file. The file sits in the app's data folder. The server refuses a data folder inside a firstmate home, because a home is read-only to Bridge.
10. **The settings hub holds the settings in memory.** It loads once at start, writes through the store, and then tells every listener. `current()` is synchronous so that the poll can ask for its interval before each read. A failed store write changes nothing in memory and pushes nothing.
11. **Validation is strict and total.** A settings update is checked as a whole before anything is stored. A value is never converted: the number `5` is refused where the string `"5"` is the choice.
12. **The user service restarts the server.** The runbook uses a systemd user unit with `Restart=always`, and one forward on the tailnet. Linger keeps the user service alive without a login session.

## Placeholders in the runbook

The runbook is public text. It names a machine, a port, a login and paths only as `<placeholder>` values. The committed example config holds the same placeholders, and the server refuses to start while a value is still a placeholder, so a copied-but-unedited example fails loudly.

## Out of scope

- The layout of the crew view. A later change replaces the first layout.
- Any write to a firstmate record, any message to an agent, any control of a tmux window.
- More than one environment in one server. The environment id leaves room for a page that talks to several servers later.
