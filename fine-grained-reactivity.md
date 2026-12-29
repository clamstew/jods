# 🧬 Fine-grained Reactivity

> jods notes which values each reader uses. When a value changes, only its readers run. You write no selectors.

```js
import { onUpdate, store } from "jods";

const app = store({ user: { name: "Pip" }, theme: "light", count: 0 });

onUpdate(app, () => console.log("Count:", app.count));
onUpdate(app, () => console.log("Theme:", app.theme));

app.count++; // only the first one runs
app.theme = "dark"; // only the second one runs
```

Both also run once at the start. That is how jods learns what they read.

## Read only what you need {#read-the-store}

A callback gets no arguments. It reads from the store, and jods sees what it reads. **A callback that reads everything runs after every change:**

```js
// Runs after every change to the store
onUpdate(app, () => console.log(json(app)));

// Runs only when count changes
onUpdate(app, () => console.log(app.count));
```

Use `json(app)` when you want every change, for example to compare the old and the new state with `diff()`. A callback that reads nothing from the store also runs after every change.

## Who reads what

| Reader | Runs again when |
| --- | --- |
| `render()` in a `JodsElement` | a value it read changes, once for several writes |
| `computed()` | a value it read has changed, and someone asks for the result |
| `onUpdate(store, fn)`, `store.subscribe(fn)` | a value it read changes, or a `computed()` it read gets another value |
| `useJods(store)` in React, without a selector | a value it read has changed |
| `useJods(store)` in Preact | a value it read has changed |

For `onUpdate`, a callback that reads `app.user.name` does not run when `app.user.age` changes. Read each value you need. Until 5.x, both writes ran it, because both are below `user`.

In React and in Preact, `useJods(store)` notes each value the component read, including nested keys. A component that reads `app.user.name` does not re-render when `app.user.age` changes. `React.memo` does not see a `push()`, because the list stays the same object: pass the values the child shows instead.

## What it reads can change

jods makes new notes on each run:

```js
onUpdate(app, () => {
  console.log(app.theme);
  if (app.showDetails) console.log(app.count);
});
```

While `showDetails` is false, a change to `count` does not run this. Once it is true, it does.

Lists of keys count too. `Object.keys(app.user)`, `"age" in app.user` and reading a key that is not there yet are all told when that key is added or deleted.

**Symbol keys.** jods does not track user-defined Symbol keys. Changing, adding, or deleting a Symbol key does not wake `computed()`, `onUpdate()`, key lists, or `useJods()` without a selector. Nested objects follow the same rule. A plain object under a Symbol key stays raw, so changing its properties wakes nothing. A nested jods store under a Symbol key keeps its own reactivity.

There are exceptions.

- `getState()` and `JSON.stringify(state)` still re-run after a Symbol write. `getState()` keeps Symbol keys. `JSON.stringify()` and `json()` leave them out.
- A React `useJods` selector that returns the value under a Symbol key can still re-render when that value changes.
- `onUpdate()` and `useJods()` without a selector still follow the whole store when their only read is `String(state)` or a built-in symbol such as `Symbol.iterator`.

## Good to know

- **A value in a variable is a copy.** After `const count = app.count`, `count` never changes. Read `app.count` where you need it. An object, such as `const user = app.user`, does stay connected, until you put another object there.
- **Do not change what you read.** An `onUpdate` callback that changes a key it also reads starts itself again. After an `await` this can go on without end. For a value that follows from others, use `computed()`.
- **The object stays the same.** After `app.items.push(1)`, `app.items` is still the same array. To notice such a change, read a value such as `app.items.length`.
- **Read before you wait.** What a callback reads later, for example after `await` or in a timer, is not noted.
- **One error does not stop the others.** If a callback throws, all the others still run, and then the line that made the change gets the error.
- **`json(store)` in `render()` reads everything,** so the component renders after every change. Read the keys you show. [What to do instead](https://jods.run/guides/performance-best-practices.md)

## Stop listening

`onUpdate` and `store.subscribe` return a function that stops them. That function has `Symbol.dispose`, so `using` stops it at the end of the block:

```js
import { store } from "jods";

const counter = store({ count: 0 });
{
  using stop = counter.subscribe(() => console.log(counter.count));
  counter.count++;
}
```

You can also call the function:

```js
const stop = onUpdate(app, () => console.log(app.count));
stop();
```

Components and hooks do this by themselves.

See also: [What happens when you write](https://jods.run/guides/state-update-flow.md), and [which tool when](https://jods.run/guides/performance-best-practices.md).
