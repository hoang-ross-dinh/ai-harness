## Context

A remote second mate keeps its home on another host. A producer outside Bridge copies the records of that home into `state/remote-crew/<id>/` of the main home and writes `.link` as it goes. Only the producer writes the folder. A first sync or a resync builds `remote-crew/.<id>.new/` and replaces the folder with one rename. Bridge only reads it.

## Decisions

1. **The mirror is a home.** The reader calls the same `readHome` for a mirror as for a local deck. The deck is built by the same code, so a remote worker follows the same rules for state, decisions, permission markers and messages.
2. **Identity before trust.** The reader reads `.source` first. IF it is missing or differs, THEN the reader opens no other file of the mirror. A mirror made for another host or home must not show as this deck.
3. **One route filter for the reader and the model.** `checkRoutes` in `parse.ts` refuses an unsafe or repeated id. Both callers use it. A filter only in the reader would leave the model with two decks of one id.
4. **The mirror files are read as `fresh`.** A deleted `.source`, `.link`, `windows` or `.omitted` clears its last text. With the default, the reader would keep the last text of a deleted file and a vanished mirror would look alive.
5. **An omitted record is not a deleted record.** A record over the size limit is absent from the copy. The reader skips the read of a path that `.omitted` lists and adds its name to the directory listing. The last text stays, a worker with an omitted meta stays on its deck, and the reader reports the record. A line of `.omitted` counts only when it is a record path of the closed list.
6. **Liveness has two sources.** A remote worker is gone when its window is missing from the `windows` file of its mirror. A missing file means the list is unknown, so nobody is gone. The remote mate has `window=remote:<id>` in the main home and is never judged by a window list.
7. **The link is carried as a time, not as an age.** The model holds `{ state: 'lost', at, reason }`. The page computes the age from its clock. The age text would change at every poll and make an idle fleet look changed. The model changes from `live` to `lost` at 120 s, so the one event comes from the clock and not from a record. The feed builds the crew with a fresh clock at every poll, so a silent link turns lost with no change of any file.
8. **No network client.** The reader keeps its file system object with `read` and `list`. A static test reads the module and fails on a network import or a process other than `tmux`.

## Implementation notes

- The reason of a silent `live` link is `no update`, and of a missing or broken `.link` it is `no link record`. The request does not name the first one.
- A lost link with no time shows `link lost (<reason>)`, with no age.
- The link mark comes before the mate name, and the link text takes the place of the state word. The state mark in front of the mate still shows the state.
- The legend lists the link mark, because the legend lists every glyph that the map uses.

## Out of scope

- The producer of the mirror, and the Quarterdeck pane.
- A file watcher in place of the 2 s poll.
- Any new network access of Bridge.
