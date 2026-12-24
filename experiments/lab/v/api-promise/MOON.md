# `s.user = fetch(...)`: the store takes a promise

The same as `api-later`, but the store does it on assignment (in the set trap of `api-own`).

- Correct (250 programs), +104 B gzip on `api-own` (1,951 against 1,847).
- Shortest to write. But what you read is not what you wrote: `s.user = p; s.user !== p`, and TypeScript allows only related types for a getter and a setter of one property, so a store type cannot say it well.
- A list of promises, or an object with a promise inside, is not seen: only a direct assignment.
- The same trouble with undo and saving as `api-later`.
