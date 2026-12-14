## Context

The crew page of the earlier change keeps its options in the browser. This change moves them to the server, where every tab and device shares them.

## Decisions

1. **Settings live in the server's own SQLite file, shared by every device.** The Prisma client is the only way to the file. The file sits in the app's data folder. The server refuses a data folder inside a firstmate home, because a home is read-only to Bridge.
2. **One row for each setting, and a missing row means the default.** A new setting needs no migration. A stored value that is no longer a listed choice falls back to the default.
3. **The settings hub holds the settings in memory.** It loads once at start, writes through the store, and then tells every listener. `current()` is synchronous so that the poll can ask for its interval before each read. A failed store write changes nothing in memory and pushes nothing.
4. **Updates apply one at a time.** A queue keeps the events in the order of the stored changes.
5. **Validation is strict and total.** A settings update is checked as a whole before anything is stored. A value is never converted.
6. **The choices table is one module.** The server and the web part import the same table, so the names and choices cannot differ.
7. **The page choice is a URL hash.** The server needs no route for the Settings page.

## Out of scope

- Any effect of `preset`, `box`, `blink`, `speed` and `style` on the page. A later change may add one.
- Per-user settings. The settings are shared by everyone who passes the gate.
