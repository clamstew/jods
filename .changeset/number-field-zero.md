---
"jods": patch
---

A focused number field that is empty, after the bound value was `NaN`, now shows `0` when other code writes `0`. Before, a `-` that the browser stores as empty stayed. What somebody types still stays while it is that number.

Before:

```js
html`<input type="number" .value=${n} @input=${(e) => (n = e.target.valueAsNumber)} />`;
// somebody types only "-": the field is empty and n is NaN
// a button then sets n = 0: the field stays empty
```

After:

```js
html`<input type="number" .value=${n} @input=${(e) => (n = e.target.valueAsNumber)} />`;
// somebody types only "-": the field is empty and n is NaN
// a button then sets n = 0: the field shows 0
```
