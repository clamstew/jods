# Repair requests

Build a page where the caretaker of a large house works through the repair requests of the tenants. The server's API is described in `API.md`. `npm run dev` answers it with sample data. Now and then it fails on purpose, as the real one does.

**The list.** The page loads the requests as it opens. The newest one is at the top. Each has its title, the flat as `Flat 12`, a text field for a note, and a button, see below. While requests are loading, the page says `Loading`. If there are none, it says `No requests`.

**More.** The server sends 10 requests at a time. If there are more, a button under the list loads the next ones and adds them below. While they are loading, the list stays, and the button is disabled. When there are no more, there is no button.

**When loading fails.** If the server cannot be reached or answers with an error, the page tries again by itself: after 1 second, and if that fails too, after 3 more seconds. All that time it says `Loading`. After the third failure it says `The list could not be loaded` instead, with a button "Try again", which does all this again. For the next 10 requests it is the same: the list stays, "Try again" takes the place of "Load more", and it loads those 10.

**Which requests.** A drop-down list has the choices open, done and all. The page starts with the open ones. After another choice, the old list goes away at once, and the new one loads from its beginning. The page always shows what was chosen last, however late the server answers or fails for an earlier choice.

**Done.** An open request has the button "Done", and a done one has "Open again". A click counts at once, before the server answers: the request has the other button, which is disabled until the server answers. The request stays where it is, also in a list of only the open or only the done ones. If the server refuses the change or cannot be reached, the request gets its old button back.

**Note.** The caretaker can write a note for each request. It is saved with the Enter key and when leaving the field, but only if it is not what was saved last. If that fails, the text stays in the field, and the next Enter or leaving the field saves it.

**When a change fails.** The request shows the text of the server, or `Could not be saved` if there is none, until the next try to change this request. The page does not try again by itself. Several requests can be changed at the same time. What happens to one does not disturb the others, and nothing disturbs the caretaker who is typing a note.

**The number.** Above the list, the page says how many requests are open in the whole house: `31 open`. The number comes with each list from the server. It also changes at once with a click on "Done" or "Open again", and goes back if that fails.

## Names for the elements

The caretaker often works with a screen reader. So use these elements, with exactly this text on the button or as the label:

| Element | Name |
| --- | --- |
| The list, a `<ul>` with one `<li>` for each request | `Requests` |
| Drop-down list, a `<select>` with `Open`, `Done` and `All` | `Show` |
| Text field in each request | `Note` |
| Button in each request | `Done` or `Open again` |
| Buttons under the list | `Load more`, `Try again` |
