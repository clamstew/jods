# Changes to the packing list

The page in this folder works. Please add three things:

**Remove what is packed.** A button removes all packed things at once. One "Undo" brings them all back, each to its old place.

**Show only what is left.** A checkbox hides the packed things. The count stays the same. This is only about what this tab shows: it does not change other tabs, and it is not a step for undo. While it is on, "Up" and "Down" move a thing past the next one that is visible.

**Say when saving fails.** If the browser cannot save the list, the page says so, and the list can still be used. The message goes away when saving works again.

Everything else stays as it is, including the `data-testid` attributes. The new ones are:

| `data-testid` | Element |
| --- | --- |
| `remove-packed` | Button that removes all packed things |
| `only-left` | The checkbox, an `<input type="checkbox">` |
| `save-warning` | The message. It is on the page only while saving fails |
