# API

## `POST /api/signups`

```json
{
  "name": "Ada",
  "age": 12,
  "week": "July 12",
  "activity": "Sailing",
  "email": "ada@example.com",
  "phone": "555 010 234"
}
```

Texts are sent without spaces around them. `phone` is left out if the parent wants to be reached by email.

Answers `201` with `{ "number": "C-17" }`.

## Errors

The request can be answered with a status of 400 or more. The body is then usually `{ "error": "Text for the parent" }`. If one field is the reason, it is named too:

```json
{ "error": "This week is full", "field": "week" }
```

`field` is one of the six names above.
