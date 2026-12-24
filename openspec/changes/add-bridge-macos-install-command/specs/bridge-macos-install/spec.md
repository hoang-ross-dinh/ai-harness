## ADDED Requirements

### Requirement: One command named for macOS
The app SHALL ship one command, `bin/fm-bridge-macos`, with the actions `install`, `uninstall`, `status` and `start`, and a symlink `bin/fm-bridge` to it. The plist that `install` writes SHALL start `bin/fm-bridge` with the argument `start` as the program, and SHALL NOT start `yarn` directly.

#### Scenario: Name in the background items list
- **WHEN** the agent is installed and the user lists the macOS background items
- **THEN** the item is named `fm-bridge`

### Requirement: Install
WHEN the user runs `install`, the command SHALL write the agent plist for the label, load it, and print the address `http://127.0.0.1:<port>` with the `port` of the config. The command SHALL NOT create or change the config file, and SHALL stop with a message that names the example file WHEN the config is missing. The command SHALL stop with a message WHEN `dist/` is missing.

#### Scenario: First install
- **WHEN** the config and the build exist and the user runs `install`
- **THEN** the agent is loaded and the command prints a loopback address

#### Scenario: Repeated install
- **WHEN** the agent is already loaded and the user runs `install` again
- **THEN** the loaded job is replaced, the plist is rewritten, and the config file is unchanged

#### Scenario: Old yarn registration
- **WHEN** an agent with the same label was registered by the old manual steps and the background items list shows it as `yarn`
- **THEN** `install` unloads it, rewrites the plist and loads it, and the list shows one item for the label, named `fm-bridge`

#### Scenario: Missing config
- **WHEN** the config file does not exist
- **THEN** the command exits with an error, writes no plist and loads nothing

### Requirement: Safe plist
The command SHALL write the plist only after `plutil -lint` passes on a temp copy. The plist SHALL bind no address other than `127.0.0.1`, and the command SHALL start no tunnel or forward.

#### Scenario: Invalid fill
- **WHEN** the filled plist fails `plutil -lint`
- **THEN** the command exits with an error and the existing plist, if any, is unchanged

### Requirement: Service environment
The plist SHALL set `PATH` to the folder of the `node` found at install, followed by `/opt/homebrew/bin`, `/usr/local/bin`, `/usr/bin` and `/bin`. WHEN `bd`, `jq` or `tmux` is not on that `PATH`, `install` SHALL print a warning that names it.

#### Scenario: Homebrew tools
- **WHEN** `bd`, `jq` and `tmux` are installed in `/opt/homebrew/bin`
- **THEN** the service finds them without a user setting

### Requirement: Start with a stale node path
WHEN the node folder recorded at install no longer holds an executable `node`, `start` SHALL write a message that names that path and the command `install` to the error stream, SHALL exit with a non-zero code, and SHALL NOT run `yarn`.

#### Scenario: Node removed
- **WHEN** the recorded node folder was deleted and launchd runs `start`
- **THEN** the error log holds `node not found at <path>/node` and the server does not start

### Requirement: Uninstall and status
WHEN the user runs `uninstall`, the command SHALL unload the agent and delete its plist, and SHALL NOT delete or change the config file, the data folder or the log files. The command `status` SHALL print the plist path, whether the agent is loaded, its state, the address and the log files, and SHALL exit 0 only WHEN the agent is loaded.

#### Scenario: Uninstall keeps data
- **WHEN** the user runs `uninstall`
- **THEN** the agent is gone and `bridge.config.yaml`, `data/` and the logs are unchanged

### Requirement: Second service
WHEN `FIRSTMATE_BRIDGE_LABEL` or `FIRSTMATE_BRIDGE_CONFIG` is set, each action SHALL use that label or config file, and the log files SHALL carry the label in their names. An action on one label SHALL NOT load, unload or change the agent or the files of another label.

#### Scenario: Test copy beside the real service
- **WHEN** the user installs and uninstalls with a test label
- **THEN** the agent with the default label and its plist are unchanged
