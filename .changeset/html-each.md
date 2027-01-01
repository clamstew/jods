---
"jods": minor
---

`jods/html` has `each(items, keyOf, renderRow)` for keyed rows. The parent reads the list and the keys. Each row watches only what `renderRow` reads. Apps that import only `html` and `render` do not include the `each()` implementation.

Before:

```js
html`<tbody>${rows.map((row) => html`<tr key=${row.id}><td>${row.label}</td></tr>`)}</tbody>`;
```

After:

```js
html`<tbody>${each(rows, (row) => row.id, (row) => html`<tr key=${row.id}><td>${row.label}</td></tr>`)}</tbody>`;
```
