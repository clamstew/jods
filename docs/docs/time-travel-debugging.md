---
sidebar_position: 5
---

# 🕰️ Time-Travel Debugging with jods

jods provides time-travel debugging through the optional `jods/history` entry. Importing `history()` opts into recording so you can move back and forth through store snapshots (including undo/redo in production builds).

## 🔍 Understanding Time-Travel Debugging

Time-travel debugging lets you:

1. Record state changes over time
2. Inspect a list of history entries
3. Jump backward or forward to any recorded index
4. See what changed between states (optional `diff` on each entry)

This is particularly valuable for:

- Debugging complex state transitions
- Implementing undo/redo
- Tracking user interactions
- Understanding the sequence of events in your application

## 🛠️ Basic Usage

### 📝 Creating a History Tracker

```js
import { store } from "jods";
import { history } from "jods/history";

const counter = store({ count: 0 });
const counterHistory = history(counter); // active by default

counter.count = 1;
counter.count = 2;
counter.count = 3;

console.log(counterHistory.getCurrentIndex()); // 3
console.log(counterHistory.getEntries().length); // 4 (initial + 3 changes)
```

Name it after the store, plus `History`: `counter` and `counterHistory`. Then everyone sees which store it belongs to. For `counterStore`, leave out `Store`.

### ⏳ Traveling Through Time

```js
counterHistory.travelTo(0);
console.log(counter.count); // 0

counterHistory.forward();
console.log(counter.count); // 1

counterHistory.back();
console.log(counter.count); // 0

// Jump to the latest recorded entry
const last = counterHistory.getEntries().length - 1;
counterHistory.travelTo(last);
```

## 🐞 Only in development {#only-in-development}

`history()` also records in production, because undo buttons need it. If you only want it for debugging, put it in a file of its own and load that file in development:

```js
// debug.js
import { history } from "jods/history";
import { cart } from "./stores.js";

window.cartHistory = history(cart);
```

```js
// main.js, at the top
if (import.meta.env.DEV) await import("./debug.js");
```

`import.meta.env.DEV` is for Vite. With webpack and most other bundlers, write `process.env.NODE_ENV !== "production"`. In Next.js, put that line in `instrumentation-client.js`, because `window` does not exist on the server.

The history starts with the store as it is when `debug.js` loads.

Now you can use it in the browser console, and the page follows:

```js
cartHistory.entries; // every change, with its time and diff
cartHistory.back(); // one step back
cartHistory.travelTo(0); // the start
```

The production build leaves out the whole file, and `jods/history` with it. That only works with `import()` inside the `if`. A normal `import` at the top of the file always ships.

## 🌐 API Reference

For the complete jods API documentation, see the [📚 API Reference](/api-reference).

### 🔄 `history(store, options?)`

Creates a history tracker for the given store (`jods/history`).

#### ⚙️ Options

```typescript
interface HistoryOptions {
  maxEntries?: number; // Max entries to keep (default: 50)
  active?: boolean; // Record changes (default: true). Pass false to disable.
  throttleMs?: number; // Coalesce rapid mutations; <= 0, omitted, or non-finite records immediately
  debug?: boolean; // Extra history debug logs (default: false)
}
```

`active` defaults to **`true`**. Importing `jods/history` opts into recording in development and production. Pass `{ active: false }` if you want a no-op tracker.

`throttleMs` coalesces rapid mutations. When it is omitted, `<= 0`, or non-finite, every change is recorded immediately. When it is `> 0`, mutations inside the window share one trailing entry that diffs against the last recorded snapshot. `back()`, `forward()`, `travelTo()`, and `clear()` flush a pending window first. `destroy()` drops any pending timer so it cannot write later. Call `flush()` to end a step early, for example when a text field loses focus.

#### 📊 Return Value (`IHistory<T>`)

```typescript
interface HistoryEntry<T> {
  state: T;
  timestamp: number;
  diff?: DiffResult;
}

interface IHistory<T> {
  getEntries(): HistoryEntry<T>[];
  getCurrentIndex(): number;
  readonly entries: HistoryEntry<T>[];
  readonly currentIndex: number;
  readonly canBack: boolean;
  readonly canForward: boolean;
  travelTo(index: number): void;
  back(): void; // no-op at the start of history
  forward(): void; // no-op at the end of history
  flush(): void; // end the current step now
  clear(): void;
  destroy(): void; // unsubscribe and release
}
```

`canBack`, `canForward`, `currentIndex`, and `entries` are reactive. Reading them inside `JodsElement.render()`, `computed()`, or `onUpdate()` tracks history navigation, including store mutations that record a new entry, `back()`, `forward()`, `travelTo()`, and `clear()`. Values update in the same turn as the history change. A same-store subscriber that reads `currentIndex`, `canBack`, or `entries` during that write sees the committed navigation state once, including when the subscriber was registered before `history()` or the writes ran inside `batch()`. `entries[currentIndex]` is the live entry for that write. `entries` and `getEntries()` return the live entry array, not a snapshot.

## 💡 Advanced Examples

### 📏 Limiting History Size

```js
import { store } from "jods";
import { history } from "jods/history";

const drawing = store({
  /* lots of data */
});
const drawingHistory = history(drawing, { maxEntries: 50 });
```

### ⏸️ Opting Out of Recording

```js
import { store } from "jods";
import { history } from "jods/history";

const userStore = store({ name: "", email: "" });
const userHistory = history(userStore, { active: false });
// Mutations are not recorded until you create an active history instance
```

### ⏱️ Throttling Rapid Mutations

```js
import { store } from "jods";
import { history } from "jods/history";

const draft = store({ text: "" });
const draftHistory = history(draft, { throttleMs: 50 });

draft.text = "h";
draft.text = "he";
draft.text = "hello";
// Until the window elapses: only the initial snapshot is recorded
// After 50ms: one trailing entry with text "hello"
```

### ↩️ Creating an Undo/Redo Feature

```js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";

const note = store({ text: "" });
const noteHistory = history(note, {
  throttleMs: 300,
});

class NoteEditor extends JodsElement {
  render() {
    return html`
      <textarea
        .value=${note.text}
        @input=${(event) => (note.text = event.target.value)}
        @blur=${() => noteHistory.flush()}
      ></textarea>
      <button
        ?disabled=${!noteHistory.canBack}
        @click=${() => noteHistory.back()}
      >
        Undo
      </button>
      <button
        ?disabled=${!noteHistory.canForward}
        @click=${() => noteHistory.forward()}
      >
        Redo
      </button>
    `;
  }
}
NoteEditor.define("note-editor");
```

`render()` reads `canBack` and `canForward`, so the buttons follow the history by themselves.

## 🔄 How It Works

The `history()` helper:

1. Captures the initial store state when `active` is true
2. Subscribes to store changes
3. Stores snapshots (with optional diffs) up to `maxEntries`
4. Restores snapshots (including computed definitions) when time-traveling
5. Continues recording later edits after time travel, including stores with `computed()` properties

You keep mutating the proxy store as usual; history observes those updates. In-place nested writes (`store.cards[0].title = "t1"`) and array mutators (`push`, `pop`, `splice`, and similar) each record a snapshot, the same way a top-level assignment does. Wrap several of those writes in `batch()` when they should share one undo step.

## 🧠 Best Practices

### 💾 Memory Considerations

History keeps snapshots of store state. For large stores or chatty updates:

- Use `maxEntries` to cap length
- Apply history to focused stores rather than the entire app tree
- Call `clear()` or `destroy()` when finished

### 🧩 Complex State

Computed values are restored across time travel:

```js
import { store, computed, json } from "jods";
import { history } from "jods/history";

const user = store({
  firstName: "Ada",
  lastName: "Lovelace",
  visits: 0,
});

user.fullName = computed(
  () => `${user.firstName} ${user.lastName}`
);

const userHistory = history(user);

user.visits = 1;
user.lastName = "Byron";

userHistory.travelTo(0);
console.log(json(user));
// { firstName: "Ada", lastName: "Lovelace", visits: 0, fullName: "Ada Lovelace" }
```

After `back()`, `forward()`, or `travelTo()`, later edits keep recording even when the store has `computed()` properties. Computed values stay reactive after time travel and after those later edits.


### 🧰 Framework Integration

```jsx
import { store } from "jods";
import { history } from "jods/history";
import { useJods } from "jods/react";

const counterStore = store({ count: 0 });
export const counterHistory = history(counterStore);

function Counter() {
  const counter = useJods(counterStore);

  return (
    <div>
      <p>Count: {counter.count}</p>
      <button
        onClick={() => {
          counter.count++;
        }}
      >
        Increment
      </button>
      <button onClick={() => counterHistory.back()}>Undo</button>
    </div>
  );
}
```
