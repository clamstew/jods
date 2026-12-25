# API

All answers are JSON.

## `GET /api/requests?show=<choice>&before=<id>`

At most 10 requests, the newest first. `show` is `open`, `done` or `all`. With `before`, the answer has only requests that are older than the one with this id. Without it, the answer starts with the newest.

```json
{
  "requests": [
    { "id": "r31", "title": "Kitchen tap drips", "flat": 12, "done": false, "note": "" }
  ],
  "more": true,
  "open": 31
}
```

`more` says whether there are older ones. `open` is the number of open requests in the whole house.

## `PATCH /api/requests/<id>`

Changes one request. The body has only what is to be changed:

```json
{ "done": true }
```

```json
{ "note": "Needs a new washer" }
```

Answers `200` with the whole request.

## Errors

Any request can answer with a status of 400 or more. The body is then usually `{ "error": "Text for the user" }`.
