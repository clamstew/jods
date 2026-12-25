# Second-hand bikes

Build a page where people look through the bikes of a second-hand shop and send each other links to them. The bikes are in `data/bikes.ts`.

**The list.** It shows 6 bikes on a page, each with its name, type, size, and price, such as `$240`. Above the list is how many were found in all: `Bikes found: 22`. Below it are the buttons "Previous" and "Next" and the text `Page 2 of 4`. "Previous" is disabled on the first page, and "Next" on the last one. If nothing is found, it is `Page 1 of 1`.

**Choices.** Above the list, visitors can choose:

- a type, or all
- sizes. If several are ticked, bikes of all these sizes are shown. If none is ticked, the size does not matter
- the highest price. The list follows while they type. A bike with exactly this price is shown too. An empty field is no limit
- the order: newest, cheapest or most expensive first. At first it is the newest. Bikes with the same price are in the order of the data

After each of these choices, the list is at page 1. "Clear" sets all of them back at once.

**One bike.** The name of each bike is a link. A click shows this bike instead of the list and the choices: its name as a heading, its description, its price, and a link "Back to the list". That leads to the list with the same choices and the same page as before. It also works to open the link of a bike in a new tab.

**The address.** The address in the browser always belongs to what the page shows:

- After a reload the page shows the same as before. Someone who gets the address sees the same too
- "Back" and "Forward" of the browser go through what the visitor did. Each choice, each page and each opened bike is one step, also "Clear". Typing a price is one step, however many digits it has. The fields always show the choices that belong to the list
- The title of the browser tab is the name of the bike, or `Bikes` for the list

Links to this page are in the newsletter and on posters already. So the names in the address are fixed:

| Name | Value |
| --- | --- |
| `type` | `City`, `Road`, `Mountain` or `Children` |
| `size` | `S`, `M` or `L`, or several with commas: `S,M` |
| `max` | The highest price |
| `sort` | `cheapest` or `expensive` |
| `page` | The page of the list |
| `bike` | The `id` of the bike that is shown |

For example, `/?type=City&size=S,M&page=2` is the second page of all city bikes in S and M. What is missing in the address is not chosen. Some links are old or have mistakes. A value that makes no sense counts as missing, and instead of a page that is too high, the last one is shown. If there is no bike with this `id`, the page says `This bike is gone`, with the link "Back to the list".

## Names for the elements

Some visitors use a screen reader. So use these elements, with exactly this text on the button or link, or as the label:

| Element | Name |
| --- | --- |
| The list, a `<ul>` with one `<li>` for each bike | `Bikes` |
| Drop-down list, a `<select>` with `All`, `City`, `Road`, `Mountain`, `Children` | `Type` |
| Checkboxes | `S`, `M`, `L` |
| Number field | `Highest price` |
| Drop-down list, a `<select>` with `Newest`, `Cheapest`, `Most expensive` | `Order` |
| Buttons | `Clear`, `Previous`, `Next` |
| Links | The name of the bike, `Back to the list` |
