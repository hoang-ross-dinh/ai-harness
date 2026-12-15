## Context

The app has one `package.json` and no root workspace. The `postinstall` script runs the Prisma client generator, and the generated client is gitignored. A fresh install must still produce it, because the build and the start both need it.

## Decisions

1. **Yarn 1 (classic), with a frozen lockfile.** `yarn install --frozen-lockfile` fails when the lockfile and `package.json` disagree. This gives the same guard as `npm ci`.
2. **Keep the resolved versions.** The new lockfile pins the versions that the old lockfile held, so the move changes the tool and not the code that runs.
3. **Public registry only.** Each `resolved` URL in `yarn.lock` points at the public npm registry host. A lockfile with a mirror host or a private host is wrong.
4. **No other tool.** No root workspace, no new script, no change to `package.json` fields.
5. **Flags need no separator.** `yarn start --config <path>` passes the flag to the script, so the `--` that npm needs is dropped from the docs.

## Out of scope

- Any change to the dependency list, the build, or the server code.
