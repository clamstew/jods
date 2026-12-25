# API

## `POST /api/claims`

Amounts are in cents. An expense has `amount`, or `miles` if it is a car. `reason` is there only if the total is more than $500.

```json
{
  "name": "Ada Lovelace",
  "account": "12345678",
  "expenses": [
    { "kind": "Meals", "for": "Lunch", "amount": 1250 },
    { "kind": "Car", "for": "Trip to the lake", "miles": 20 }
  ],
  "reason": "Two trips"
}
```

Texts are sent without spaces around them. Answers `201` with `{ "number": "E-17" }`.

## Errors

The request can be answered with a status of 400 or more. If fields are the reason, the body names them. `field` is one of the names above, and `expense` is the place in the list, from 0:

```json
{
  "errors": [
    { "field": "account", "text": "This account is closed" },
    { "field": "amount", "expense": 1, "text": "There is no receipt for this" }
  ]
}
```

For other reasons, the body is usually `{ "error": "Text for the user" }`.
