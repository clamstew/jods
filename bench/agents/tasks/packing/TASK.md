# Packing list

Build a page where a family keeps the packing list for a trip.

**Add things.** There is a text field and an "Add" button. The button and the Enter key both add what is in the field to the end of the list. Spaces around the text are removed, and an empty text adds nothing. After adding, the field is empty and has the focus, so the next thing can be typed right away.

**The list.** Each thing has:

- a checkbox for "packed"
- its name, in a text field that can be changed at any time
- an "Up" and a "Down" button that move it by one place. On the first thing "Up" does nothing, and on the last one "Down" does nothing. They also work with the keyboard: with the focus on "Down", pressing Enter twice moves the thing down two places
- a "Remove" button

**A count** says how many things are not packed yet.

**Undo and redo.** Every change to the list can be undone and done again, one step at a time: adding, packing, renaming, moving, removing. Renaming is one step, from entering the name field until leaving it, however many letters were typed. A new change after an undo ends what could be redone. The buttons are disabled when there is nothing to undo or redo.

**Saving.** The list is kept in `localStorage`, so it is there again after closing or reloading the page. Undo steps do not have to survive a reload. When the storage is full, the page works as always, only without saving. When what was saved is damaged and cannot be used, the page starts without it and saves again.

**Two tabs.** People leave the page open in more than one tab. What is changed in one tab also appears in the others, without reloading.

## Names for the elements

Give the elements these `data-testid` attributes:

| `data-testid` | Element |
| --- | --- |
| `new-item` | Text field for a new thing |
| `add` | "Add" button |
| `item` | One thing in the list, around the six elements below |
| `packed` | Its checkbox, an `<input type="checkbox">` |
| `name` | Its name, an `<input>` |
| `up`, `down`, `remove` | Its buttons |
| `left` | The count. Its text is `3 left` |
| `undo`, `redo` | The buttons |
