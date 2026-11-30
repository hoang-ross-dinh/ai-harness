## Decisions

1. **One short section pair in each body.** `## Code references` and `## Compaction and memory` sit between Principles and Default loop. They are plain instructions in the style of the existing bodies, with no skill name.
2. **No web link.** An earlier draft added a commit-pinned URL format. The captain replaced it with a `Code at <short sha>:` line, so the report names the commit and holds no host. The test fails if `blob/`, a line anchor or a remote URL placeholder appears.
3. **The reviewer takes the hash from the reviewed head** when it differs from `HEAD`.

## Risks

- The static test proves the text of the bodies. It cannot prove that a model obeys the text.
