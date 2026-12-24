# Changes to the tea shop orders

The page in this folder works. Please add three things:

**More results.** A search answers with at most 20 products at a time. If there are 20, there may be more: show a "More" button that gets the next page and adds it below. When a page has fewer than 20, the button goes away. Each new search starts again with the first page.

**Discount code.** A field for a code and an "Apply" button, next to the basket. `GET /api/discounts/<code>` answers `200` with `{ "percent": 10 }`, or `404` if there is no such code. The total then is that much lower, rounded to the cent, also when the basket changes later. A wrong code shows a message and leaves the total as it was before. The order that is sent also contains `"code"` when a discount is applied. After an order was taken, the discount is gone too.

**Keep the order.** The basket, the email and the note are kept in `localStorage`, so they are there again after a reload.

Everything else stays as it is, including the `data-testid` attributes. The new ones are:

| `data-testid` | Element |
| --- | --- |
| `more` | "More" button, only there when there may be more products |
| `code` | Field for the code, an `<input>` |
| `apply-code` | Its button |
| `code-error` | Message for a wrong code, only there after one, until the next try |
