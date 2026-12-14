## Context

A firstmate environment keeps its state in plain files: a list of second mates, and for each agent a meta file, a status log, a busy-state record, a permission marker and an inbox of steer messages. The Quarterdeck mod reads these files and draws them. Bridge reads the same files from a Node server. One environment has one main home and one home for each second mate.

## Decisions

1. **The first configured home is the main home.** Its `data/secondmates.md` names the deck homes.
2. **The reader has no write method.** It takes a file system object with `read` and `list` only, so a write is not expressible in it. A static test reads the module to show that it imports no write function.
3. **Last good text beats a hole.** The reader keeps the last text of each path. A record that fails to read shows its last known state and is reported in `errors`. A record that is not there is not an error. Two records are exceptions because a stale copy misleads: the permission marker is cleared when its read fails, and the busy-state record is cleared when the file is deleted.
4. **The model is pure and carries no clock text.** `buildCrew` takes the records and the current time and returns plain data. It carries the time of the last report and never an age string, so an idle fleet gives byte-identical payloads and the feed can compare payloads as text.
5. **The feed pushes on change only.** The feed keeps the last payload as JSON text. After each poll it sends an event only if the text differs. One read runs at a time: a poll that starts while a read runs joins that read. The timer runs only while at least one client listens.
6. **The crew payload is the whole state.** Each event carries the full crew, not a patch. A client that reconnects replaces what it holds with the first event, so the server keeps no replay buffer and no event id.
7. **The environment id comes from the config.** It is a hash of the host label and the first home, so it needs no setting and stays the same across restarts.

## Out of scope

- Any write to a firstmate record, any message to an agent, any control of a tmux window.
- More than one environment in one server. The environment id leaves room for a page that talks to several servers later.
- Showing the crew in the web part.
