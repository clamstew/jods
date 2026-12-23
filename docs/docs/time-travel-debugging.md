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

const bigStore = store({
  /* lots of data */
});
const limitedHistory = history(bigStore, { maxEntries: 50 });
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
import { store, onUpdate } from "jods";
import { history } from "jods/history";
import { useEffect, useState } from "react";

const documentStore = store({ text: "" });
const docHistory = history(documentStore);

function TextEditor() {
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const syncButtons = () => {
    const index = docHistory.getCurrentIndex();
    const len = docHistory.getEntries().length;
    setCanUndo(index > 0);
    setCanRedo(index < len - 1);
  };

  useEffect(() => {
    // Store mutations (typing) update the buttons; also refresh after travel.
    const unsubscribe = onUpdate(documentStore, syncButtons);
    syncButtons();
    return unsubscribe;
  }, []);

  return (
    <div>
      <textarea
        value={documentStore.text}
        onChange={(e) => {
          documentStore.text = e.target.value;
        }}
      />
      <div>
        <button
          disabled={!canUndo}
          onClick={() => {
            docHistory.back();
            syncButtons();
          }}
        >
          Undo
        </button>
        <button
          disabled={!canRedo}
          onClick={() => {
            docHistory.forward();
            syncButtons();
          }}
        >
          Redo
        </button>
      </div>
    </div>
  );
}
```

The same navigation state is reactive for Web Components:

```js
import { store } from "jods";
import { history } from "jods/history";
import { JodsElement } from "jods/element";

const documentStore = store({ text: "" });
const docHistory = history(documentStore);

class HistoryBar extends JodsElement {
  render() {
    this.textContent = `${docHistory.currentIndex}:${
      docHistory.canBack ? "undo" : "-"
    }:${docHistory.canForward ? "redo" : "-"}`;
  }
}
HistoryBar.define("history-bar");
```

`render()` reads `canBack`, `canForward`, and `currentIndex`, so the bar repaints as history moves. No timer or side counter is required.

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

const userData = store({
  firstName: "Ada",
  lastName: "Lovelace",
  visits: 0,
});

userData.fullName = computed(
  () => `${userData.firstName} ${userData.lastName}`
);

const userHistory = history(userData);

userData.visits = 1;
userData.lastName = "Byron";

userHistory.travelTo(0);
console.log(json(userData));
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
