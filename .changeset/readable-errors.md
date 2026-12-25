---
"jods": patch
---

Type errors that say what to do. A method `remove(id)` in a `JodsElement` now gets the reason in the error: HTMLElement has a method `remove()`, use another name. Hover and errors show a store as `JodsStore<{ list: Note[] }>` instead of `{} & {} & { list: Note[] } & Store<...>`. In development, reading `view.rows` from `const view = computed(() => ({ rows }))` says in the console that it needs a call: `view().rows`. Code that compiled before still compiles, and the published JavaScript is the same.
