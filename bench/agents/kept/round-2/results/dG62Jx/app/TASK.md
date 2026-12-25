# Expense claim

Build a page where the helpers of a club ask for the money back that they have spent. The server's API is described in `API.md`. `npm run dev` answers it with sample data.

**The claim** has the name of the helper, a bank account number, and one or more expenses. A new claim has one empty expense. "Add an expense" puts an empty one at the end. Each expense has a "Remove" button, which is disabled as long as there is only one.

**An expense** has a kind (train, meals, material or car, at first train), a text that says what it was for, and an amount in dollars. For a car, there is a field for the miles instead of the amount, and next to it the page shows what they are worth, such as `$12.00`. A mile is worth $0.60.

**The total** of all expenses is always up to date, also while someone types: `Total: $74.50`. An amount or a number of miles that is wrong or missing counts as $0.00.

**The reason.** Only if the total is more than $500, there is one more field where the helper explains why it is so much.

**What is right:**

- The name, what an expense was for, and the reason must not be blank
- The account number has 8 to 12 digits, and nothing else
- An amount is more than 0 and has at most two digits after the point: `12`, `12.5` and `12.50` are fine. Meals are at most $40.00
- Miles are a whole number and more than 0

**Messages.** If a field is wrong when someone leaves it, its message from the table below appears at the field. There is none before that, so nobody is told off while still typing. A message goes away as soon as the field is right. Pressing "Send" shows the messages of all fields that are wrong, and the first of them has the focus.

**Send.** The claim is sent only if everything is right. The button is disabled while it is being sent. If the server takes it, the page shows the number from the server, such as `Claim E-17 was sent`, and the form is ready for the next claim: the name and the account number stay, and the rest is as in a new claim.

**If the server refuses the claim,** nothing is lost, and it can be sent again. The server can name several fields. Then each of its texts appears as the message of its field and stays there until that field is changed or the claim is sent again. When another expense is added or removed meanwhile, the message stays with its own expense. If the server names no field, its text is shown near "Send", or `The claim could not be sent` if there is none, until the next try.

## Names for the elements

Some helpers use a screen reader. So use these elements, with exactly this text on the button or as the label of the field:

| Element | Name | Message |
| --- | --- | --- |
| Text field | `Your name` | `Please enter your name` |
| Text field | `Account number` | `Please enter 8 to 12 digits` |
| The expenses, a `<ul>` with one `<li>` for each | `Expenses` | |
| In each expense, a `<select>` with `Train`, `Meals`, `Material`, `Car` | `Kind` | |
| In each expense, a text field | `What for` | `Please say what it was for` |
| In each expense, a text field | `Amount` | `Please enter an amount`, or for meals above the limit `Meals are at most $40.00` |
| In each expense, a text field | `Miles` | `Please enter the miles` |
| Text field | `Reason` | `Please give a reason` |
| Buttons | `Add an expense`, `Remove`, `Send` | |
