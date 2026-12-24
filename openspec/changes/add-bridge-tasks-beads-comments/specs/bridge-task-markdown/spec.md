## ADDED Requirements

### Requirement: Markdown display
The page SHALL draw the description, the problem and the context of a task, and each comment and reply, as markdown. The page SHALL read these elements: headings, bullet and numbered lists, quotes, fenced code, rules, emphasis, inline code and links. The page SHALL keep a single newline as a line break.

#### Scenario: Comment with emphasis
- **WHEN** a comment has the text `Use **bold** and a list`
- **THEN** the page draws "bold" in bold

#### Scenario: Description with a list
- **WHEN** a task description has two bullet lines
- **THEN** the page draws a list with two items

### Requirement: Raw text stays raw
The page SHALL show markdown for display only. The edit box and the compose box SHALL hold the raw text. The Bridge SHALL store and send the raw text, never the drawn form.

#### Scenario: Edit a comment
- **WHEN** the captain opens Edit on a comment with the text `**bold**`
- **THEN** the edit box holds `**bold**`
- **THEN** a save sends `**bold**`

### Requirement: No HTML from text
The page SHALL NOT interpret raw HTML in a description or a comment. The page SHALL show it as characters. The page SHALL draw a link only for an `http`, `https` or `mailto` address, and SHALL open each link in a new tab with `rel="noopener noreferrer"`. IF a link has another scheme or a relative path, THEN the page SHALL draw its label as text and no link.

#### Scenario: Script tag
- **WHEN** a comment has the text `<script>alert(1)</script>`
- **THEN** the page shows that text as characters and draws no `script` element

#### Scenario: Script link
- **WHEN** a comment has the text `[go](javascript:alert(1))`
- **THEN** the page draws "go" as text with no `href`

### Requirement: Text size limit
The page SHALL draw a text of more than 30000 characters as plain text with line breaks and SHALL NOT read it as markdown.

#### Scenario: Very long text
- **WHEN** a comment has more than 30000 characters
- **THEN** the page draws it as one plain paragraph
