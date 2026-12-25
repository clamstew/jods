---
"jods": patch
---

Each entry has one type file next to its JavaScript, `dist/element.d.ts` for `jods/element`, with what a reader needs and nothing else: 40 type files in the package instead of 263. `exports` in package.json is less than half as long and finds the same files. The comments that an editor shows say what goes wrong most often. The types and the JavaScript are the same.
