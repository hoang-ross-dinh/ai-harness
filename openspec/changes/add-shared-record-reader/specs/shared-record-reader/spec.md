## ADDED Requirements

### Requirement: One record reader
The Bridge and the Quarterdeck SHALL read home records only through the shared reader package. The package SHALL hold the record types, the record parsers, the reader and the crew model.

#### Scenario: Bridge reads through the package
- **WHEN** the Bridge server reads a home
- **THEN** it calls the reader of the package with a file system and a window list, and builds the crew with the crew model of the package

#### Scenario: Quarterdeck reads through the package
- **WHEN** the Quarterdeck pane polls a home
- **THEN** it calls the reader of the package with a file system made from the host calls, and builds its rows from the crew model of the package

### Requirement: Screen options
The reader and the crew model SHALL take options, and each default SHALL be the Bridge behavior. WHERE a screen passes its own options, the package SHALL give that screen the output it gave before the package existed.

#### Scenario: Quarterdeck options
- **WHEN** the Quarterdeck reads with mirrors off, the id check off and a self home, and builds the crew with ship and scout workers, remote decks off and no message cap
- **THEN** the pane shows the same rows, messages and `remote, not shown` line as before

#### Scenario: Bridge defaults
- **WHEN** the Bridge reads and builds the crew with no options
- **THEN** it reads remote mirrors, skips an unsafe or repeated route id, and keeps at most 15 messages

### Requirement: Read only
The package SHALL read through the `read` and `list` calls of the file system it is given and SHALL NOT write a file, start a process or open a connection. The package source SHALL import only its own files.

#### Scenario: Source guard
- **WHEN** a source file of the package names a write call, a Node built-in, a process call or a network call
- **THEN** the package tests fail

### Requirement: Generated copies
WHILE an app cannot import the package at run time, the app SHALL carry a copy that the package sync script generates from the package source. Each copy file SHALL start with a line that names its source and says not to edit it.

#### Scenario: Sync writes the copies
- **WHEN** a person runs the sync script
- **THEN** each source file is written to the Bridge copy folder, and to the Quarterdeck model or data layer with its imports pointed at the model layer

### Requirement: Drift check
IF a copy differs from what the sync script writes, or a copy has no source, THEN the drift check SHALL fail and name the file. The package tests, the Bridge tests and the Quarterdeck test script SHALL run the drift check.

#### Scenario: Hand edit in a copy
- **WHEN** a person edits a copy file by hand
- **THEN** the drift check fails and names that file

#### Scenario: Package source missing
- **WHEN** the Quarterdeck drift check runs where no package source is beside the plugin
- **THEN** it fails and says to run it in the repository
