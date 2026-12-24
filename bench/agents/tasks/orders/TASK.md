# Tea shop orders

Build a page where people in a tea shop take an order on the phone: search products, put them in a basket, send the order. The server's API is described in `API.md`. `npm run dev` answers it with sample data.

**Search.** A text field searches while the user types, at the latest half a second after the last key. The list always belongs to the text that is in the field. An empty field shows no products and needs no search. The page shows when a search is running, when nothing was found, and when the search failed. After a failure, a button tries again.

**Products.** Each found product shows its name, its price as `$3.50`, how many are in stock, and a button that puts it in the basket.

**Stock.** The numbers in stock change during the day. The page asks for them every 5 seconds and shows the new ones. If that fails once, the page keeps the last numbers and asks again 5 seconds later.

**Basket.** Putting a product in the basket again adds one more of it. Each line shows the name, a field for the quantity, and a button that removes the line. Under the lines is the total, `$0.00` for an empty basket. If a line has a higher quantity than there is in stock, it says so.

**Send the order.** There is an email field, a larger field for a note, and a button that sends the order. The button is disabled while the basket is empty, while there is no email, and while an order is being sent. If the server takes the order, the page shows its number, and the basket, the email and the note are empty again. If not, the page shows the server's message, or a message of its own if there is none, and nothing the user typed is lost, so they can send again.

People take orders while the page searches and updates the stock. Neither of these may disturb what they are typing.

## Names for the elements

Give the elements these `data-testid` attributes:

| `data-testid` | Element |
| --- | --- |
| `search` | Search field, an `<input>` |
| `searching` | Only there while a search is running |
| `no-results` | Only there when nothing was found |
| `search-error` | Only there after a failed search |
| `retry` | Button that searches again |
| `result` | One found product, around the four below |
| `result-name`, `result-price` | Its name and its price |
| `result-stock` | Its stock. Its text is `7 in stock` |
| `add-to-basket` | Its button |
| `line` | One line in the basket, around the four below |
| `line-name` | Its name |
| `quantity` | Its quantity, an `<input type="number">` |
| `line-remove` | Its remove button |
| `line-warning` | Only there when the quantity is higher than the stock |
| `total` | The total. Its text is `$12.50` |
| `email` | Email field, an `<input>` |
| `note` | Field for the note, a `<textarea>` |
| `send` | Button that sends the order |
| `order-error` | Message when an order failed. Only there after a failure, until the next try |
| `order-number` | Number of the last order, only there after an order was taken |
