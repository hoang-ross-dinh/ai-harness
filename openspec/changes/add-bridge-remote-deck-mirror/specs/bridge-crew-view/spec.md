## ADDED Requirements

### Requirement: Remote mate indicator
The mate line of a remote deck SHALL show a cloud icon and a tag with the route host as written, right after the mate name. The icon SHALL have the label and the title `remote mate on <host>`. A deck that is not remote SHALL look as before.

#### Scenario: Live remote mate
- **WHEN** delta-mate is remote on host example-box and its link is live
- **THEN** the mate line shows the cloud icon and the tag `example-box`, and the deck has no link mark and no dim style

#### Scenario: Local deck
- **WHEN** a deck is local
- **THEN** its mate line shows no cloud icon and no host tag

### Requirement: Remote deck look
WHILE a remote deck has link state `lost`, the page SHALL keep the cloud icon and the host tag and SHALL draw a link mark, the text `link lost <age> (<reason>)` on the mate line, and every worker of the deck in the dim style, with its last state. IF the link has no time of loss, THEN the text SHALL be `link lost (<reason>)`. The page SHALL take the age from its own clock. The link text SHALL take the place of the state word of the mate.

#### Scenario: Lost link
- **WHEN** delta-mate on host example-box has link state `lost`, age 4m, reason `box unreachable`, and worker fix-login is working
- **THEN** the mate line reads `⚠ delta-mate`, the cloud icon, `example-box`, `link lost 4m (box unreachable)`, and fix-login shows its working mark in the dim style

#### Scenario: Live link
- **WHEN** delta-mate has link state `live`
- **THEN** its rows have no link mark, no link text and no dim style, and its mate line keeps the cloud icon and the host tag

#### Scenario: Reason from a file
- **WHEN** the reason of a lost link holds markup
- **THEN** the page draws it as text

### Requirement: Link mark in the legend
The legend SHALL list the link mark `⚠` with the meaning `link to a remote deck lost`, because the legend lists every glyph that the map uses.

#### Scenario: Legend lists the link mark
- **WHEN** the legend is shown
- **THEN** it lists `⚠` with the meaning `link to a remote deck lost`
