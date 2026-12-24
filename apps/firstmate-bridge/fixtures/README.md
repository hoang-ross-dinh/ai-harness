# Synthetic fixtures

Invented firstmate records. Every name, text and time here is made up. Nothing is copied from a real home.
They also serve as the demo crew in a later phase.

- `homes/main/`: the firstmate home. `data/secondmates.md` lists four decks, and `state/` holds the records of the four second mates and the firstmate's own busy-state.
- `homes/main/state/remote-crew/delta-mate/`: the mirror of the remote deck delta-mate (host `example-box`). It holds `.source`, a live `.link`, `windows` and the records of two workers under its own `state/`. Its reports are 3 days old, so they sort below the 15 messages that the page keeps.
- `homes/alpha/`, `homes/beta/`, `homes/gamma/`: one home per deck, with the records of its workers.
- `homes/main/data/backlog.md` and `homes/alpha/data/backlog.md`: invented backlogs in the tasks-axi markdown grammar, for the Tasks page. The main home has a task held for the captain, an in-flight task with a body line, a queued task blocked by it, a sub-item of it and a Done task. The alpha deck has a task run by `alpha-worker-1` and a Done task.
- `homes/main/data/recap.json`: an invented board recap file (`fm-recap.v1`) with a problem, context, options and links (no ticket key, which the fixture guard refuses) for `t-dune-04`, and a problem for `alpha-mate:alpha-worker-1`.
- `windows.txt`: the live windows. An agent with no line here is gone.
- `expected.json`: the clock (`now`, in ms) and the state mark that each agent must show. A reader test compares its output with it.

`/fixture-root` in `secondmates.md` stands for this directory. A reader test replaces it with the real path of `fixtures/`. The remote route names `/srv/fm/...`, a path on the remote host that is never read.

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
| `delta-mate` | working | a remote mate: its window is `remote:delta-mate`, which no local window list holds |
| `delta-worker-1` | working | a remote worker, busy, with its window on the remote host and listed in the mirror `windows` |
| `delta-worker-2` | ◆ waiting | a remote worker with an open decision |
