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
  └─ store the new value, and note: user.name is new

… the rest of your code runs …

  ├─ run each onUpdate callback that read something new
  ├─ draw each element that read something new
  └─ all of it is one undo step
```

## Only readers are told

jods notes which values a callback, `computed()` or component reads. A write tells only those that read that value.

```js
const user = store({ first: "Pip", last: "Hazel", clicks: 0 });
user.full = computed(() => `${user.first} ${user.last}`);

onUpdate(user, () => console.log(user.full)); // logs "Pip Hazel"

user.clicks++; // nobody runs: the callback does not read clicks
user.first = "Dewey";
user.first = "Ash"; // logs "Ash Hazel" once, when this code is done
```

What it reads can change from one run to the next. jods updates its notes each time.

## Nested values work the same way

```js
store.user.address.city = "Oslo"; // tells readers of city
store.user.address = { city: "Oslo" }; // tells readers of anything in address
```

So change the smallest part you mean. See [Which Tool When](./performance-best-practices.md).

## Computed values wait until they are read

A `computed()` runs when something reads it, and keeps the result until one of its inputs changes. So the next line already has the right value.

## Now or soon

- **The store has the new value at once,** and so has each `computed()`.
- **Everybody who listens hears once, when your code is done:** first `onUpdate`, then the elements on the page, then `history`. Ten writes in a click handler are one update. What a callback writes belongs to it.

Does the next line need the result, for example a field that is only drawn now? Call [`flush()`](../api-reference.md#flush) first:

```js
form.editing = true;
flush();
this.querySelector("input").focus();
```

## Objects that contain themselves

A store can hold an object that refers back to itself. `diff()` marks the repeat. `json()` keeps it, so `JSON.stringify()` cannot turn the result into text.

See also: [Fine-Grained Reactivity](../fine-grained-reactivity.md) for more detail.
