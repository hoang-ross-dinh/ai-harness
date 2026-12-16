## 1. Reader and model

- [x] 1.1 Add `host` to a route and the shared route filter for unsafe and repeated ids (`bridge-record-reader`).
- [x] 1.2 Read a remote deck from its mirror with the identity check on `.source` (`bridge-record-reader`).
- [x] 1.3 Read `windows`, `.link` and `.omitted` of a mirror, and keep the last state of an omitted record (`bridge-record-reader`).
- [x] 1.4 Judge remote workers by the window list of the mirror and the remote mate by none (`bridge-record-reader`).
- [x] 1.5 Give a remote deck its link state in the model (`bridge-record-reader`).

## 2. Page and demo

- [x] 2.0 Show a cloud icon and the route host on the mate line of a remote deck (`bridge-crew-view`).
- [x] 2.1 Draw the link mark, the link text and the dim workers of a deck whose link is lost (`bridge-crew-view`).
- [x] 2.2 Add `mate-remote` to the demo with a link that is lost from 30 s to 45 s (`bridge-demo-ui`).

## 3. Checks

- [x] 3.1 Add the remote route, its mirror and its 2 workers to the synthetic fixtures.
- [x] 3.2 Unit tests: a bad `.source`, a lost `.link`, a silent `.link`, a duplicate id, a `..` id, an `.omitted` record, the window lists, the page and the demo.
- [x] 3.3 Add the mirror records to the README read-only boundary section.
- [x] 3.4 `openspec validate add-bridge-remote-deck-mirror --strict` passes.
- [ ] 3.5 Archive the change as its own docs commit when it lands.
