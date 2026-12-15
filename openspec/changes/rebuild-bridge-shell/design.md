## Decisions

### One crew screen for both routes
The demo route and the live route both draw one crew screen from a crew value. The demo route gets an invented crew from a timer. The live route gets the crew from the existing query and stream. The screen reads no data source of its own, so the live data path stays as it is.

### Settings panel is not a dialog
The panel is a fixed side panel. It has no mask, no focus trap and no inert page, so the crew map stays live beside it. On a window wider than 900 px the main column narrows by the panel width. On a narrower window the panel covers the page. It is hidden from the keyboard while closed.

### Esc order
One Esc closes the legend popover first. The next Esc closes the panel and returns the focus to the Settings button. The popover listener runs in the capture phase and stops the key, so the panel listener never sees it.

### Fold state
The fold is local to the tab and is not a setting. It holds the folded mates and the mates the person folded by hand. A new message to a mate or to one of its workers opens a folded mate that is not in the by-hand set. The first crew only teaches the known message ids, so old history never opens a mate.

### Stored settings
The panel writes the existing keys through the existing save call. The Collapse idle/done switch writes the stored `mode` value, as the switch on the card does. The page theme is a browser choice and has no server round trip.

## Risks

- The panel and the popover are tested by their markup and their pure logic. The click, Esc and focus paths are checked in a browser by hand.
