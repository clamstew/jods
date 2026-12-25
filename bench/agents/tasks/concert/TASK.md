# School concert

Build a page where two people plan a school concert in front of one big screen. On the left, the director puts the pieces in order. On the right, the stage manager sees when each one begins. The page starts without any pieces.

**Add a piece.** A form has fields for the title, the player and the minutes. The button and the Enter key both add the piece at the end. A piece needs a title that is not blank and at least 1 minute. Otherwise nothing is added. The player can be left out. After adding, the three fields are empty, and the title field has the focus.

**The order**, on the left, is a list. Each piece has:

- a handle to move it, see below
- its title, its player and its minutes, in fields that can be changed at any time
- a "Remove" button

**The timetable**, on the right, has a field for the time when the concert starts, `19:00` at first. Under it is a table with one row for each piece, in the same order. A row has:

- the time when the piece begins, such as `19:05`. Each piece begins when the one before it ends. After midnight it goes on with `00:10`
- its title, in a field that can be changed here too
- its player, as text
- the text `No break`, but only if the piece right before it has the same player. Pieces without a player never have it

Under the table is when the concert ends: `End: 20:45`.

**Always the same.** Both sides always show the same pieces, titles, players and times. While someone types on one side, the other side follows letter by letter, and the typing is not disturbed. As long as a field for the minutes is empty, the piece counts as 0 minutes long.

**Move with the mouse.** A piece is dragged by its handle. Dropped on the place of another piece, it takes that place, and the pieces between the old and the new place move up or down by one. The Escape key ends the dragging, and the piece is where it was before.

**Move with the keyboard.** With the focus on the handle, the space bar picks the piece up. Then each press of "arrow up" or "arrow down" moves it by one place, at once and on both sides. At the ends of the list it stops. The space bar drops the piece where it is now. Escape puts it back to where it was when it was picked up. The handle keeps the focus all the time, so the next key works right away. The arrow keys move nothing while no piece is picked up.

**For people who cannot see the page,** a line of text says what the keys have done:

| When | Text |
| --- | --- |
| Picked up | `Picked up Solo, place 2 of 5` |
| Moved | `Solo is now at place 3 of 5` |
| Dropped | `Dropped Solo at place 3 of 5` |
| Put back with Escape | `Put Solo back at place 2 of 5` |

## Names for the elements

Use these elements, with exactly this text on the button or as the label:

| Element | Name |
| --- | --- |
| Fields of the form: two text fields, one number field | `New title`, `New player`, `New minutes` |
| Button of the form | `Add` |
| The list on the left, an `<ol>` with one `<li>` for each piece | `Order` |
| The handle, a button in each piece | `Move` |
| Fields in each piece: two text fields, one number field | `Title`, `Player`, `Minutes` |
| Button in each piece | `Remove` |
| Field for the start, an `<input type="time">` | `Start of the concert` |
| The table on the right, a `<table>` | `Timetable` |
| Text field in each row of the table | `Title` |
| The line of text for the keyboard | role `status` |
