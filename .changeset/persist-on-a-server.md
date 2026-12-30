---
"jods": patch
---

On a server, `persist()` of `jods/persist/local` and `jods/persist/session` does nothing, also with new versions of Node. Node 25 has a `localStorage` and a `sessionStorage` of its own, so both tried to load and save there. They look for `window` first now. A program without a browser that wants to save, for example in Deno, can use `persist(localStorage, store, { key })` from `jods/persist`. A test in Node that puts a `localStorage` of its own there needs a `window` too now, for example `globalThis.window = globalThis`. jsdom has one.
