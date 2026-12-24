# API

All answers are JSON. Prices are in cents.

## `GET /api/products?q=<text>&page=<number>`

Products with the text in their name, at most 20 for each page. `page` can be left out and is then 1.

```json
[{ "id": "p1", "name": "Green tea", "price": 350, "stock": 12 }]
```

## `GET /api/stock`

The number in stock of every product, by id.

```json
{ "p1": 12, "p2": 0 }
```

## `POST /api/orders`

```json
{
  "email": "ada@example.com",
  "note": "Ring twice",
  "lines": [{ "id": "p1", "quantity": 2 }]
}
```

Answers `201` with `{ "number": "A-17" }`.

## Errors

Any request can answer with a status of 400 or more. The body is then usually `{ "error": "Text for the user" }`.
