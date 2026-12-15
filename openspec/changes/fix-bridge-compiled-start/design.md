## Context

The server is compiled with `NodeNext` and run with Node. Node ESM needs a file extension on every relative import. The code under `server/` already writes `.js` extensions. Only the generated client did not.

## Decisions

1. **Fix it in the generator setting.** `importFileExtension = "js"` makes the generator write the extension. A post-build rewrite would be a second step to keep in sync.
2. **Test in a child Node process.** Vitest resolves missing extensions on its own, so an in-process import would pass while the real start fails. The child process uses the same resolver as `npm start`.
3. **Skip when `dist/` is missing.** The test checks a build product. It warns and skips instead of failing a fresh checkout, and runs after `npm run build`.
4. **Skip `main.js`.** It starts the server as a side effect. Loading `server.js` and `settings/store.js` covers the server graph and the generated client.

## Out of scope

- Any other change to the build, the start script or the package manager.
