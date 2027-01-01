---
"jods": patch
---

A focused field keeps typed text that still means the bound number, such as `-`, `1.`, or `1.0`. A clamp or any other write of a different number updates the field.

Before:

```js
html`<input type="number" .value=${n} @input=${(e) => (n = +e.target.value)} />`;
// the field shows 5, then somebody types "-5": the field becomes 05
html`<input inputmode="decimal" .value=${n} @input=${(e) => (n = +e.target.value)} />`;
// somebody types "1.05": the field becomes 105
```

After:

```js
html`<input type="number" .value=${n} @input=${(e) => (n = +e.target.value)} />`;
// the field shows 5, then somebody types "-5": the "-5" stays
html`<input inputmode="decimal" .value=${n} @input=${(e) => (n = +e.target.value)} />`;
// somebody types "1.05": the "1.05" stays
html`<input type="number" .value=${n} @input=${(e) => (n = Math.min(100, +e.target.value))} />`;
// somebody types 150: the field shows 100
```
