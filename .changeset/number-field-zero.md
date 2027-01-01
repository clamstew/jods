---
"jods": patch
---

A focused number field showing `-` now shows 0 when other code writes 0, if the field's handler stored NaN (for example with `valueAsNumber`). If the handler stored 0 for `-` (for example `+e.target.value`), the `-` stays until the next render after the field loses focus.

Before:

```js
html`<input type="number" .value=${n} @input=${(e) => (n = e.target.valueAsNumber)} />`;
// somebody types only "-": the field shows "-" and n is NaN
// another tab sets n = 0 while the field has focus: the field still shows "-"
```

After:

```js
html`<input type="number" .value=${n} @input=${(e) => (n = e.target.valueAsNumber)} />`;
// somebody types only "-": the field shows "-" and n is NaN
// another tab sets n = 0 while the field has focus: the field shows 0
```
