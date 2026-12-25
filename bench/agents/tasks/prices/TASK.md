# Prices of a hardware store

Build a page where the owner of a hardware store looks up parts and changes their prices. The parts are in `data/parts.ts`. There are 4,800 of them, and the page has to stay quick with all of them: the owner types and clicks without waiting. Changes do not have to survive a reload.

**The list** shows the parts in the order of the data, one below the other, and can be scrolled to the last one. Each part has its name, its group, and its price in a text field, in dollars, such as `3.20`. Above the list is how many parts it has: `Found: 4800`.

**Find parts.** The owner can combine three things:

- A search field. A part is found if its name contains every word of the search, in any order, and it does not matter whether letters are big or small. `brass wood` finds "Wood screw, brass, 3 mm, pack of 1". Parts of words count too. The list follows while the owner types
- A drop-down list with all groups, and `All`
- A checkbox to show only the parts whose price is changed

When one of these changes, the list starts at the top again.

**Change one price.** A new price counts when the owner presses Enter or leaves the field, not while typing. If it is not a number above 0, the field shows the price from before again. A part whose price is not the one from the data is changed: it also says what the price was, such as `was $3.20`, and has a "Reset" button that brings this price back. If the owner types the old price again, the part is not changed any more. While prices change, the list stays where it is scrolled to.

**Change many prices.** There is a field for percent and a button "Change prices". It changes the price of all parts that are found now, not only of those that are visible on the screen: `10` makes them 10% higher, and `-2.5` makes them 2.5% lower. It starts from the price that a part has now, and the result is rounded to the cent. An empty field changes nothing. Afterwards the field still has its number, so the button can be pressed again.

**All changes.** Above the list it says how many of all parts are changed: `Changed: 12`. "Reset all" brings back all old prices. It also resets parts that are not found now.

Changed prices stay changed whatever the owner looks for next.

## Names for the elements

The owner sometimes uses a screen reader. So use these elements, with exactly this text on the button or as the label:

| Element | Name |
| --- | --- |
| Search field | `Search` |
| Drop-down list, a `<select>` with `All`, `Screws`, `Nuts`, `Hooks`, `Hinges` | `Group` |
| Checkbox | `Only changed` |
| Number field | `Percent` |
| Buttons above the list | `Change prices`, `Reset all` |
| The list, with the role `list`, and each part in it with the role `listitem` | `Parts` |
| Text field in each part | `Price` |
| Button in each part that is changed | `Reset` |
