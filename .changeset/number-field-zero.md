---
"jods": patch
---

A focused number field that shows `-` or `1e` now takes an external write of `0` when the previous bound value was not `0`. The same preserve rule applies only to `type="number"` and `type="range"`.

Before:

```js
html`<input type="number" .value=${n} @input=${(e) => (n = e.target.valueAsNumber)} />`;
// the field shows "-", then n = 0: the "-" stays
```

After:

```js
html`<input type="number" .value=${n} @input=${(e) => (n = e.target.valueAsNumber)} />`;
// the field shows "-", then n = 0: the field shows 0
```
