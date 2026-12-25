# Pocket money

Build a page where a family keeps track of the pocket money of its children. There is no server. Everything is kept in `localStorage`, so it is there again after a reload.

The page has several views. Each has its own address, after the `#`:

| Address | View |
| --- | --- |
| `#/`, or nothing | All children |
| `#/child/<id>` | One child |
| `#/child/<id>/new` | A new entry for this child |
| `#/child/<id>/entry/<id>` | One entry of this child, to change it |

You choose what the ids look like. The address of a child or an entry stays the same as long as it exists, also after a reload.

**All children.** A list with the name of each child, which is a link to the child, and how much money it has, such as `$12.50`, or `-$2.50` if it has spent too much. New children come last. Below is the sum: `All together: $30.00`. A field and an "Add" button add a child. The Enter key does the same. A blank name is not added, and neither is a name that is there already. After adding, the field is empty.

**One child.** The name as a heading, `Balance: $12.50`, and the list of entries, the newest one at the top. Each entry has its text, its amount, such as `+$5.00` or `-$2.50`, a link "Change", and a button "Remove". A link "New entry" leads to the form.

**The form** is the same for a new entry and for changing one. It has two radio buttons that say whether the child gets or spends the money, a field for what it is for, and one for the amount in dollars. A new entry starts with "Gets" and empty fields, and a changed one with what was saved. "Save" keeps the entry and leads back to the child. A changed entry stays at its place in the list. If the text is blank or the amount is not a number above 0, nothing is saved, and the form stays and says `Please fill in both fields`. "Cancel" leads back to the child and keeps nothing.

**Getting around.** "Back" and "Forward" of the browser, a reload, and an address that is opened in another tab all show the right view. Each view except the first has a link "All children". After "Save" or "Cancel", "Back" does not lead to the form again. If there is no such view, child or entry, the page says `There is nothing here`, and it has the link "All children" too.

**What the old page has saved.** Until now the family has used an older page. It has saved everything under the key `pocket-money`, like this:

```json
{ "Mia": [["Pocket money", "5.00"], ["Ice cream", "-2.50"]], "Ben": [] }
```

Each child has its entries, and here the newest one is the last. When the new page is opened for the first time, it takes over these children, in this order, and all their entries. It does this only once: what is changed or removed in the new page later does not come back. The old page is still used now and then, so what is saved under `pocket-money` must stay exactly as it is. If it is damaged and cannot be used, the new page starts without it.

## Names for the elements

Use these elements, with exactly this text on the link or button, or as the label:

| Element | Name |
| --- | --- |
| The children, a `<ul>` with one `<li>` for each | `Children` |
| Text field and button for a new child | `New child`, `Add` |
| The entries, a `<ul>` with one `<li>` for each | `Entries` |
| Links | The name of a child, `New entry`, `Change`, `All children` |
| Button in each entry | `Remove` |
| Radio buttons in the form | `Gets`, `Spends` |
| Text fields in the form | `What for`, `Amount` |
| Buttons in the form | `Save`, `Cancel` |
