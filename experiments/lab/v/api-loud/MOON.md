# Loud exports: a wrong call throws with the right line

Names people look for in the wrong place exist and throw `Write: import { persist } from "jods/persist/local"; persist(store, "my-app")`. Checks of arguments run in development.

- Production: table app 10,119 B gzip (+9), an app with history, saving and computed +27 B. Development: +274 B. A right app does not use the stubs, so they are shaken out.
- The check must be written `process.env.NODE_ENV` in each file: with one shared `dev` constant the texts stayed in the build, +172 B.
- `api/blind.mjs` runs the five apps written from memory, one fix per error until the app works. Both need 24 fixes (7, 6, 5, 3, 3).
  Today 1 of 24 errors says what to write, 1 is silent (`computed().value` shows nothing). Loud: 24 of 24 say it.
  Unfair: these messages were written after reading the five answers. A new set of answers is the real test.
- All five used a function where jods wants a class. A message cannot make that one shorter: see `api-guess`.
- The published files are built for production, so a page without a bundler would never see the development checks.
- Still quiet or unclear: `store(0)`, `subscribe("count", fn)` ("subscriber is not a function"), `subscribe()`, `define()` without a name.
