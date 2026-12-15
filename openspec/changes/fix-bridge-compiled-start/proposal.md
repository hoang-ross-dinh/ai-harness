## Why

`npm start` in the Bridge app crashes with `ERR_MODULE_NOT_FOUND` for the generated database client. The generator writes relative imports with no file extension, and Node ESM cannot resolve them in the compiled output. The unit tests and the build both pass, so only a real start shows the failure.

## What Changes

- Set the client generator to write `.js` extensions on its relative imports.
- Add one test that loads the compiled server files under plain Node and fails when an import cannot resolve.
- Add the capability `bridge-start`: the compiled server SHALL start.

## Capabilities

### New Capabilities
- `bridge-start`

### Modified Capabilities
None.

## Impact

- Changed: the generator block of the database schema, and one new test file.
- The test skips with a warning while `dist/` is missing, so run the build before the tests to enable it.
