# Synthetic fixtures

Invented firstmate records. Every name, text and time here is made up. Nothing is copied from a real home.
They also serve as the demo crew in a later phase.

- `homes/main/`: the firstmate home. `data/secondmates.md` lists three decks, and `state/` holds the records of the three second mates and the firstmate's own busy-state.
- `homes/alpha/`, `homes/beta/`, `homes/gamma/`: one home per deck, with the records of its workers.
- `windows.txt`: the live windows. An agent with no line here is gone.
- `expected.json`: the clock (`now`, in ms) and the state mark that each agent must show. A reader test compares its output with it.

`/fixture-root` in `secondmates.md` stands for this directory. A reader test replaces it with the real path of `fixtures/`.

| Agent | Mark | Why |
|---|---|---|
| `alpha-worker-1` | working | busy, with a long report that gets cut |
| `alpha-worker-2` | ✓ done | window gone, last status `done` |
| `alpha-worker-3` | ◆ waiting | status `needs-decision`, with a long message |
| `alpha-worker-4` | ✖ stopped | window gone, last status `working` |
| `beta-worker-1` | ◆ waiting | permission marker newer than its last activity |
| `beta-worker-2` | working | permission marker older than its last activity, so it is ignored |
| `gamma-worker-1` | idle | last status `ready`, window alive |
| `gamma-worker-2` | ✓ done | window gone, last status `done` |
| `gamma-mate` | idle | a quiet deck, with its newest message two days old |
