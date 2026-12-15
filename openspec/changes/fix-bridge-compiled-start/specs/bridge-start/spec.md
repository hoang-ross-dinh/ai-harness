## ADDED Requirements

### Requirement: Compiled server starts
After the build, the server SHALL start under plain Node ESM, and every compiled module, including the generated database client, SHALL resolve its relative imports with a file extension.

#### Scenario: Start after build
- **WHEN** an operator builds the app and runs `npm start`
- **THEN** the server listens on `127.0.0.1` and answers its API

#### Scenario: Unresolvable import
- **WHEN** a compiled module imports a file that Node ESM cannot resolve
- **THEN** the compiled-import test fails and names the missing module

### Requirement: Compiled-import test
The test suite SHALL load the compiled server entry modules in a separate Node process. The test SHALL skip with a warning that names the build step WHEN `dist/` is missing.

#### Scenario: Built output
- **WHEN** `dist/` exists and a generated import has no file extension
- **THEN** the test fails

#### Scenario: No build
- **WHEN** `dist/` is missing
- **THEN** the test skips and prints a message to run the build first
