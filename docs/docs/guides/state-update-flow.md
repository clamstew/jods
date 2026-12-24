---
sidebar_position: 4
title: What Happens When You Write
description: From an assignment to an updated page, in one page
---

# What Happens When You Write

You write to a store as you write to any object. This page shows what jods does next.

```text
user.name = "Alice";
  │
  ├─ same value as before? stop here
  ├─ store the new value
  ├─ mark every computed() that read user.name as out of date
  ├─ run onUpdate callbacks that read user.name        (now)
  └─ ask components that read user.name to render      (soon, once)
```

## Only readers are told

jods notes which values a callback, `computed()` or component reads. A write tells only those that read that value.

```js
const user = store({ first: "Pip", last: "Hazel", clicks: 0 });
user.full = computed(() => `${user.first} ${user.last}`);

onUpdate(user, () => console.log(user.full)); // logs "Pip Hazel"

user.first = "Ash"; // logs "Ash Hazel"
user.clicks++; //      logs nothing: the callback does not read clicks
```

What it reads can change from one run to the next. jods updates its notes each time.

## Nested values work the same way

```js
store.user.address.city = "Oslo"; // tells readers of city
store.user.address = { city: "Oslo" }; // tells readers of anything in address
```

So change the smallest part you mean. See [Which Tool When](./performance-best-practices.md).

## Computed values wait until they are read

A write only marks a `computed()` as out of date. It runs again when something reads it, and then keeps the result until one of its inputs changes.

## Now or soon

- `onUpdate` and `history` hear about each write at once. An `onUpdate` callback hears about any change below a top-level key that it reads.
- `sync` groups the writes of about 100 ms into one message.
- Components render once, after the current code has finished. Ten writes in a click handler are one render.

To have `onUpdate` hear about several writes as one, use [`batch`](../batch.md):

```js
batch(user, () => {
  user.first = "Pip";
  user.last = "Oak";
}); // logs "Pip Oak" once
```

## Objects that contain themselves

A store can hold an object that refers back to itself. `diff()` marks the repeat. `json()` keeps it, so `JSON.stringify()` cannot turn the result into text.

See also: [Fine-Grained Reactivity](../fine-grained-reactivity.md) for more detail.
