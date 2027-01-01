---
"jods": patch
---

A focused field keeps what is typed when its own `input` or `change` handler writes the store. An outside write, including `0`, updates the field even while it is focused.

Before:

```js
html`<input type="number" .value=${n} @input=${(e) => (n = +e.target.value)} />`;
// the field shows 5, then somebody types "-": the field becomes 0
```

After:

```js
html`<input type="number" .value=${n} @input=${(e) => (n = +e.target.value)} />`;
// the field shows 5, then somebody types "-": the "-" stays
// a button that writes 0 still shows 0
```
