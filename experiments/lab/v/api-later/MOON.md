# Async state: `later(s, "user", load(id))`

`s.user` is `{ waiting, error, value }` while and after the promise runs, plain data a template can show. 8 lines on today's jods.

- Correct, with the board's data behind a promise (250 programs). About +90 B gzip (table app with it 10,202 B).
- `api/later-probe.js`: an answer that comes after a newer question is dropped; the last value stays during a reload; a failure is a value; an edit of the answer draws.
- Honest trouble, not solved: one undo goes to `{ waiting: true }`, and nothing will ever answer. Saving while it waits has the same end after a reload. An Error is saved as `{}`.
- The template says it all three times: `waiting`, `error`, `value`. No `<Suspense>`.
- Today a promise in the store is just kept, and shows as "[object Promise]", with no warning.
- The first try kept the box as a store in a store and wrote to it by its own name. The page stayed at "waiting": see `api/store-in-store.js`. `subscribe` sees the change, a JodsElement draws again but reads the old value. That is a bug of today's jods.
