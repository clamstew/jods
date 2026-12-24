---
sidebar_position: 4
title: Performance Tips
description: Keep a Remix app with jods quick
---

# 🚀 Performance Tips

**Send less.** Everything in a store goes into the page as text. Load a list in parts, and leave out fields that the page does not show.

**Make several small stores.** A component with `useJods(store)` renders on every change to that store. Put what changes often, such as a search text, in its own store.

**Keep the root loader quick.** It loads the stores for every page, and again after each form. Data that one page shows belongs in the loader of that route, with `useLoaderData()` and without a store.

**Work values out where you show them.** A `defineStore()` store holds data from the server, so calculate in the component or in a function:

```tsx
export function CartTotal() {
  const { items } = useJodsStore<CartState>(cart);
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return <b>{total.toFixed(2)}</b>;
}
```

More in [Which tool when](../guides/performance-best-practices.md).
