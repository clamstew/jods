---
sidebar_position: 6
---

# 💾 State Persistence

jods includes built-in persistence capabilities. You can save and restore state across page reloads, browser sessions, or devices.

## Proxy-driven auto-saving

`persist()` loads any existing snapshot into the store, then **subscribes to the reactive proxy**. Every later mutation schedules a save through the storage adapter. You do not call `save` yourself for ordinary updates.

Local adapters cover the browser:

- `jods/persist/local` / `jods/persist/session` - lean store-first helpers for `localStorage` / `sessionStorage`
- `jods/persist/indexeddb` - lean store-first helper for IndexedDB
- `localStorage` / `sessionStorage` - pass them directly to full `jods/persist`
- `createIndexedDBStorage` - IndexedDB adapter for full `jods/persist` (`jods/persist/adapters`)
- `createFallbackStorage` - try several backends in order (`jods/persist/adapters`)

Server snapshots use `createAPIStorage` from `jods/persist/adapters`. It PUTs the serialized store under `endpoint/key`.

**General REST/CRUD stays with `fetch`.** Persist is for store snapshots, not a replacement for resource APIs.

```js
import { store } from "jods";
import { persist } from "jods/persist";

const counter = store({ count: 0 });

// Load once, then auto-save on every proxy write
const cleanup = persist(localStorage, counter, {
  key: "counter-app",
  debounceMs: 100, // default; coalesces rapid writes
});

counter.count = 5; // schedules a save - no manual persist call

cleanup(); // unsubscribe and stop saving
```

With `localStorage` and `sessionStorage`, the last write is also saved when the page closes. Full `jods/persist` also saves when the page is hidden, because a phone can end a hidden page without closing it. `jods/persist/indexeddb` starts its last save when the page closes. Other storage may not finish in time.

Values are saved as JSON. A `Date` comes back as an ISO string, `NaN` as `null`, and a `Map` or `Set` as `{}`. A key that is deleted or `undefined` is not saved, so after a reload it has its default again. Use `null` for "nothing".

## Lean local and session helpers

When the app only needs browser Web Storage, import `persist` from `jods/persist/local` or `jods/persist/session`. These entries read storage inside `try/catch` (safe for SSR and blocked storage), serialize with `JSON.stringify(store)`, merge nested objects and array items on load so live `computed()` properties stay in place, and skip `__proto__`, `constructor`, and `prototype` at every level. A store `version` key is persisted unless `options.version` is set.

```js
import { store } from "jods";
import { persist } from "jods/persist/local";

const counter = store({ count: 0 });
const cleanup = persist(counter, "counter-app");

counter.count = 5;
cleanup(); // unsubscribe, clear the debounce timer, flush a pending save
```

Options: `key` (default `"jods"`), `debounceMs` (default `100`), top-level `include` / `exclude`, `version` / `migrate`, and [`validate`](#validate-local) in `jods/persist/local`. Use full `jods/persist` for custom adapters, multi-store keys, and nested filters.

### Check what was saved {#validate-local}

Saved data can be older than your app, or damaged. Then a list can suddenly be a text, and `render()` breaks. With `validate`, `jods/persist/local` loads only what your app can use:

```js
persist(todos, "todos", {
  validate: (data) => Array.isArray(data.items),
});
```

If it returns `false` or throws, nothing is loaded and the store keeps its own values. The first save copies the old data to `<key>.backup`, unless there is a backup already. With zod: `validate: (data) => Schema.safeParse(data).success`.

- **New fields:** make them optional in the check, or add them in `migrate`. Otherwise all older data is rejected
- **The check gets the saved JSON.** A date is text there, and `version` is in it too
- **Only look at the data.** Do not change it or the store in `validate`
- **The backup needs room.** If the storage is too full for it, new changes are not saved either

### Two tabs with `jods/persist/local`

When two tabs use the same storage key, `jods/persist/local` keeps both tabs' changes. It does this for each top-level key of the store:

- If only the other tab changed a key, this tab takes the new value after the other tab saves. A key that was deleted there is deleted here too.
- If this tab changed a key, its value stays and is saved. Text that is not saved yet is not replaced.
- If both tabs changed the same key before one saw the other's save, the last save wins for that whole key. Two tabs that add to the same list at the same moment keep only one of the two items.
- The browser does not lock `localStorage`. If two tabs save within about a millisecond of each other, for example from the same timer, one of the two saves can be lost, even for different keys. When a tab closes or reloads with an unsaved change, this can happen up to about 15 milliseconds apart.

Keys that `include` or `exclude` leaves out are not shared. A tab does not take data that was saved with another `version`. If another tab clears the storage, this tab keeps its values and saves them all again on its next change.

Before you use it in an app that people open in two tabs:

- Use the same `include` and `exclude` in every tab, or another key. A key that one tab leaves out is removed from storage when that tab saves, and then from the other tab.
- Keep out what belongs to one tab, such as the open item or a busy flag: put it in `exclude` or in another store. Otherwise it follows the other tab.
- Do not let each tab insist on its own value for one key. The tabs would answer each other forever.
- A tab that still runs an older jods release overwrites the whole value until it is closed or reloaded. Keys that only your new version has are then removed, also from an open new tab, so code such as `state.settings.font` can throw there.

`jods/persist/session` does not do this, because each tab has its own `sessionStorage`. Full `jods/persist` and `jods/persist/indexeddb` still overwrite the whole value.

## Lean IndexedDB helper

When the app wants IndexedDB without the full persist factory, import `persist` from `jods/persist/indexeddb`. The call is async and resolves after the initial load. `await persist(...)` before mutating so the load finishes first. Missing or `SecurityError`-blocked `indexedDB` (including SSR) resolves to a no-op unsubscribe. Defaults are `key` `"jods"`, `dbName` `"jods"`, and `storeName` `"persist"`. The helper opens the named database at its current version, creates the object store on first use, and bumps the database version when an existing database is missing that store. Open connections close on `versionchange` and reopen on the next save. An external open connection that ignores `versionchange` blocks the upgrade until that connection closes. Snapshots, nested `computed()` merges, prototype-key skipping, `include` / `exclude`, and `version` / `migrate` match the lean Web Storage helpers.

```js
import { store } from "jods";
import { persist } from "jods/persist/indexeddb";

const counter = store({ count: 0 });
const cleanup = await persist(counter, "counter-app", {
  dbName: "counter-db",
  storeName: "state",
});

counter.count = 5;
cleanup(); // unsubscribe, flush a pending save, close the database
```

## Basic Usage

The `persist` function connects a jods store to a storage backend:

```js
import { store } from "jods";
import { persist } from "jods/persist";

// Create a store
const counter = store({ count: 0 });

// Persist to localStorage
const cleanup = persist(localStorage, counter, {
  key: "counter-app", // Storage key
});

// Update the store - changes automatically persist
counter.count = 5;

// To stop persistence
cleanup();
```

This simple example:

1. Creates a store for a counter
2. Persists it to localStorage under the key "counter-app"
3. Automatically saves and reloads the state

## Storage Adapters

jods works with any storage mechanism that implements the standard storage interface. Prefer the helpers from `jods/persist/adapters` when you need IndexedDB, API, fallback, memory, or encrypted storage.

### Built-in Browser Storage

```js
// Local storage (persists until cleared)
persist(localStorage, myStore);

// Session storage (persists until tab is closed)
persist(sessionStorage, myStore);
```

### IndexedDB, fallback, and API (built-in adapters)

```js
import { store } from "jods";
import { persist } from "jods/persist";
import {
  createIndexedDBStorage,
  createFallbackStorage,
  createAPIStorage,
  createMemoryStorage,
} from "jods/persist/adapters";

const settings = store({ theme: "light", draft: "" });

// Larger local payloads
persist(createIndexedDBStorage("myAppDB", "settings"), settings, {
  key: "settings",
});

// Try localStorage, then sessionStorage, then memory
persist(
  createFallbackStorage([localStorage, sessionStorage, createMemoryStorage()]),
  settings,
  { key: "settings" }
);

// Auto-save snapshots to your server (PUT/GET/DELETE under endpoint/key)
persist(
  createAPIStorage("https://api.example.com/state", "user-auth-token"),
  settings,
  { key: "settings" }
);
```

Use plain `fetch` for ordinary REST resources. Use `createAPIStorage` when the server should hold the same JSON snapshot shape that localStorage would.

### Custom Storage Adapters

You can create custom adapters for any storage system:

```js
// Synchronous custom storage (like localStorage)
const customStorage = {
  getItem: (key) => {
    return window.customDB.get(key);
  },
  setItem: (key, value) => {
    window.customDB.set(key, value);
  },
  removeItem: (key) => {
    window.customDB.delete(key);
  },
};

// Use the custom storage
persist(customStorage, myStore);
```

### Async Storage

jods automatically detects async storage methods:

```js
// IndexedDB adapter example
const indexedDBStorage = {
  getItem: async (key) => {
    return new Promise((resolve) => {
      const request = indexedDB.open("myDatabase");
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction(["keyval"]);
        const store = transaction.objectStore("keyval");
        const getRequest = store.get(key);
        getRequest.onsuccess = () => {
          resolve(getRequest.result);
        };
      };
    });
  },
  setItem: async (key, value) => {
    return new Promise((resolve) => {
      const request = indexedDB.open("myDatabase");
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction(["keyval"], "readwrite");
        const store = transaction.objectStore("keyval");
        store.put(value, key);
        transaction.oncomplete = () => resolve();
      };
    });
  },
  removeItem: async (key) => {
    // Similar implementation to delete the item
  },
};

// Use async storage
persist(indexedDBStorage, myStore);
```

### API or Server-side Storage

For remote persistence:

```js
const apiStorage = {
  getItem: async (key) => {
    const response = await fetch(`/api/state/${key}`);
    if (response.status === 404) return null; // Nothing stored yet
    if (!response.ok) throw new Error(`API error: ${response.status}`);
    return response.text();
  },
  setItem: async (key, value) => {
    await fetch(`/api/state/${key}`, {
      method: "POST",
      body: value,
      headers: {
        "Content-Type": "application/json",
      },
    });
  },
  removeItem: async (key) => {
    await fetch(`/api/state/${key}`, {
      method: "DELETE",
    });
  },
};

// Use the API storage
persist(apiStorage, myStore);
```

## Configuration Options

The persist function accepts several options for fine-tuning behavior:

```js
persist(localStorage, myStore, {
  // Storage key (default: "jods")
  key: "my-app-state",

  // Selective persistence
  allowList: ["theme", "fontSize"], // Only persist these properties
  denyList: ["tempData"], // Don't persist these properties
  sensitiveKeys: ["authToken"], // Never persist (supports dot notation)

  // Or pick a subset with a function:
  // partial: (state) => ({ theme: state.theme, fontSize: state.fontSize }),

  // Advanced options
  version: 2, // Schema version for migrations
  migrate: (oldState) => {
    // Read the previous version from oldState.version
    if (oldState.version === 1) {
      return {
        ...oldState,
        theme: oldState.theme || "system", // Add default
        fontSize: oldState.textSize, // Rename property
      };
    }
    return oldState;
  },

  // Performance options
  debounceMs: 200, // Wait until writes stop for 200 ms; throttleMs saves every 200 ms instead

  // Mode options
  loadOnlyMode: false, // Only load, don't save changes

  // Error handling
  onError: (error, operation) => {
    console.error(`Persistence error during ${operation}:`, error);
  },
});
```

### Key Option

The `key` option defines where data is stored:

```js
// Store different app sections separately
persist(localStorage, userSettings, { key: "user-settings" });
persist(localStorage, appState, { key: "app-state" });
```

### Selective Persistence

`computed()` properties are skipped on save, including nested computed values and computed values inside array elements. On load, persist ignores any `computed()` keys that are still present in storage (for example from older snapshots) and continues restoring the remaining writable keys. When a live array already holds `computed()` properties, persist merges snapshot elements in place so those computed properties stay attached. Persistence metadata is kept off the store, so `json(store)`, `getState()`, and `JSON.stringify(store)` do not gain extra keys after `persist()`.

#### Include Only Specific Properties

```js
persist(localStorage, userStore, {
  key: "user-data",
  allowList: ["name", "preferences", "theme"],
});
```

Or shape the persisted payload with `partial`:

```js
persist(localStorage, userStore, {
  key: "user-data",
  partial: (state) => ({
    name: state.name,
    preferences: state.preferences,
    theme: state.theme,
  }),
});
```

#### Exclude Sensitive Data

```js
persist(localStorage, userStore, {
  key: "user-data",
  denyList: ["tempData"],
  sensitiveKeys: ["authToken", "password", "sessionId"],
});
```

#### Dynamic Property Selection

Use `persistenceFilter` to decide per property (supports nested paths):

```js
persist(localStorage, stateStore, {
  key: "app-state",
  persistenceFilter: (key, value, path) => {
    // Only persist properties that:
    // - Don't start with underscore (private)
    // - Aren't functions
    // - Aren't sensitive data
    return (
      !key.startsWith("_") &&
      typeof value !== "function" &&
      !["password", "token"].includes(key)
    );
  },
});
```

Nested keys work the same way in every option, including inside arrays:

- `"token"` in `sensitiveKeys` or `denyList` matches that key at any depth.
- `"user.token"` matches one path. For an array, `"users.token"` and `"users.*.token"` both mean the token of every item. `*` stands for one level: an array index or any object key. You can't pick out a single item.
- `allowList: ["user"]` keeps everything in `user`. `allowList: ["user.name"]` keeps only the name.
- `persistenceFilter` runs for every key, including keys inside array items. `path` leaves out array indexes. If your filter lists what to keep, check `path[0]` first, or it drops the contents of the items.

### Versioning and Migrations

When your state schema changes, use versioning to migrate old data:

```js
persist(localStorage, appStore, {
  key: "app-state",
  version: 3, // Current schema version
  migrate: (oldState) => {
    let next = { ...oldState };
    let fromVersion = oldState.version;

    // Handle migrations for each version
    if (fromVersion === 1) {
      // Version 1 to 2 migration
      next = {
        ...next,
        theme: next.theme || "light", // Add missing field
        preferences: { fontSize: next.fontSize }, // Restructure
      };
      fromVersion = 2;
    }

    if (fromVersion === 2) {
      // Version 2 to 3 migration
      next = {
        ...next,
        preferences: {
          ...next.preferences,
          colorScheme: next.theme, // Move property
        },
      };
      delete next.theme; // Remove old property
    }

    return next;
  },
});
```

### Performance Tuning

Control how frequently state is persisted:

```js
persist(localStorage, myStore, {
  // Write at most once every 500ms
  debounceMs: 500,
});
```

### Load-Only Mode

Sometimes you only want to load state without persisting changes:

```js
// Load initial state but don't persist changes
persist(localStorage, initialState, {
  loadOnlyMode: true,
});
```

This is useful for:

- One-time imports of configuration
- Loading defaults that might be modified without saving
- Testing with persistent data

### Error Handling

Handle storage errors gracefully:

```js
persist(localStorage, myStore, {
  onError: (error, operation) => {
    if (operation === "load") {
      // Handle load errors (corrupt data, migration failures)
      console.error("Failed to load persisted state:", error);
      // Maybe show a notification to the user
      notifyUser("Could not restore your previous settings");
    } else if (operation === "save") {
      // Handle save errors (quota exceeded, permission denied)
      console.error("Failed to save state:", error);
      // Maybe show a notification
      notifyUser("Could not save your settings (storage full?)");
    }
  },
});
```

When a stored value can't be loaded (it is cut off, or `migrate` or `validate` fails), `persist` leaves it in storage and calls `onError` with `"load"`. The first write from the app then copies it to `<key>.backup` before saving. An existing backup is never replaced. `clearPersisted()` removes both. `jods/persist/local`, `jods/persist/session` and `jods/persist/indexeddb` keep the same backup, but have no `onError`. In those three, a new `version` with no `migrate` starts fresh and makes no backup.

If storage can't be read at all, for example because a server is down, nothing is saved until a read works. A store that has already read this key keeps saving. Custom adapters should return `null` only when nothing is stored, and throw on any other failure. They must also accept the `<key>.backup` key. `createFallbackStorage` saves to its next storage while one can't be read. Once the first storage can be read again, the next start loads its value, and what went to the other storage in the meantime is not merged in.

Nothing is written until the app changes the store. Loading a value that `migrate`, `sensitiveKeys` or another filter changes also saves the result.

The function that `persist` returns stops saving. It first saves a write that is still waiting, so calling `clearPersisted()` after it leaves the key empty.

With async storage, writes the app makes while the stored value is loading are put back on top of it. An object is merged key by key, and items added to the end of a list go after the stored ones. If the app changes a list in any other way, or replaces it, the stored list stays and that change is lost. The same goes for a new list in a key that was empty. For any other value the app's wins, also in storage. So don't put placeholder values such as "Loading…" into a persisted store: await `persist()` first, or keep them in another store. Only one save runs at a time, and the latest state is sent after it. A save that has not finished after 30 seconds no longer holds up the next one, but if it still finishes later, it can overwrite newer data. Give `createAPIStorage` a `timeout` to end it sooner.

When two tabs use the same storage key, full `jods/persist` overwrites: the last save replaces the whole stored value. `jods/persist/local` [keeps what the other tab changed](#two-tabs-with-jodspersistlocal). To keep open tabs the same with full `jods/persist`, also call `syncWithBroadcastChannel(store, "my-channel")` from [`jods/sync`](./sync/framework-integration.md).

With `history`, call `persist()` first, and `await` it when the storage is async. Otherwise loading counts as a change: undo can go back to the empty defaults, and they are saved.

## Multiple Stores

You can persist multiple stores under a single storage key:

```js
const userProfile = store({
  name: "User",
  avatar: "default.png",
});

const appSettings = store({
  theme: "dark",
  fontSize: 16,
});

// Persist both stores under one key
persist(localStorage, [userProfile, appSettings], {
  key: "app-data",
});

// Changes to either store will be persisted
userProfile.name = "New User";
appSettings.theme = "light";
```

This is useful for:

- Grouping related stores
- Ensuring atomic updates across stores
- Simplifying storage key management

## Helper Functions

jods provides additional utility functions for working with persisted state.

### Getting Persisted Data

```js
import { getPersisted } from "jods/persist";

// Get persisted data without affecting any store
const savedState = getPersisted(localStorage, "app-state");
console.log("Saved state:", savedState);
```

### Clearing Persisted Data

```js
import { clearPersisted } from "jods/persist";

// Clear persisted data
clearPersisted(localStorage, "app-state");
```

### Checking Persistence Status

```js
import { isPersisted, isPersistAvailable } from "jods/persist";

// Check if a store is being persisted
if (isPersisted(myStore)) {
  console.log("Store is persisted");
}

// Check if persistence is available in this environment
if (isPersistAvailable()) {
  // Safe to use persistence
  setupPersistence();
} else {
  // Fall back to non-persistent mode
  setupNonPersistentMode();
}
```

## Framework Integration

### React

```jsx
import { store } from "jods";
import { useJods, usePersist } from "jods/react";

// Create a store
const settings = store({
  theme: "light",
  fontSize: 16,
});

function SettingsComponent() {
  // Use the store
  const state = useJods(settings);

  // Persist with localStorage - only runs once when component mounts
  usePersist(localStorage, settings, {
    key: "user-settings",
  });

  return (
    <div>
      <select
        value={state.theme}
        onChange={(e) => (settings.theme = e.target.value)}
      >
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </div>
  );
}
```

The value from `useJods` is for reading. Write to the store itself: `settings.theme = "dark"`.

Call `usePersist` in a component that stays on the page, such as the app root. Changes made after it is removed are not saved, and when it comes back it loads the older stored value over them.

### Preact

```jsx
import { store } from "jods";
import { useJods, usePersist } from "jods/preact";

// Create a store
const settings = store({
  theme: "light",
  fontSize: 16,
});

function SettingsComponent() {
  // Use the store
  const state = useJods(settings);

  // Persist with localStorage
  usePersist(localStorage, settings, {
    key: "user-settings",
  });

  return (
    <div>
      <select
        value={state.theme}
        onChange={(e) => (settings.theme = e.target.value)}
      >
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </div>
  );
}
```

### Server-Side Rendering (SSR)

When using persistence with SSR frameworks like Next.js or Remix, follow these patterns:

```jsx
import { useEffect } from "react";
import { store } from "jods";
import { useJods, usePersist } from "jods/react";

// Create store outside component
const appStore = store({ count: 0 });

export default function Page({ initialData }) {
  // First hydrate from SSR data
  useEffect(() => {
    if (initialData) {
      Object.assign(appStore, initialData);
    }
  }, [initialData]);

  // Then set up client-side persistence
  usePersist(
    // Only use localStorage in browser
    typeof window !== "undefined" ? localStorage : null,
    appStore,
    { key: "app-data" }
  );

  return <div>{/* Your component */}</div>;
}
```

For Remix-specific persistence patterns, see the [Remix Integration Guide](/remix).

## Security Considerations

### Sensitive Data

Never store sensitive data like authentication tokens in localStorage or sessionStorage:

```js
// BAD: storing sensitive data in localStorage
persist(localStorage, userStore);

// GOOD: excluding sensitive data
persist(localStorage, userStore, {
  sensitiveKeys: ["authToken", "password", "personalInfo"],
});
```

### Data Validation

Always validate loaded data before using it:

```js
import { z } from "zod";
// Or use jods' aliases
// import { j, jod } from "jods/zod";

// Define a schema for your data
const SettingsSchema = z.object({
  theme: z.enum(["light", "dark", "system"]),
  fontSize: z.number().min(8).max(32),
  notifications: z.boolean(),
});

// Use with persistence
persist(localStorage, settingsStore, {
  onError: (error, operation) => {
    console.error(`Persistence error: ${error}`);
  },
  // Reject invalid persisted data on load
  validate: (state) => {
    const result = SettingsSchema.safeParse(state);
    if (!result.success) {
      console.error("Invalid persisted data:", result.error);
      return { valid: false, message: "Invalid persisted settings" };
    }
    return true;
  },
});
```

## Best Practices

1. **Selective Persistence**: Only persist what's needed using `allowList`, `denyList`, `sensitiveKeys`, or `partial`.

2. **Version Your State**: Always include a `version` option for future-proofing your state schema.

3. **Handle Errors**: Provide an `onError` handler to gracefully handle storage failures.

4. **Security First**: Exclude sensitive data from persistence, especially with localStorage.

5. **Use Debouncing**: For frequently changing state, use `debounceMs` to prevent excessive writes.

6. **Clean Up**: Always store and use the cleanup function to prevent memory leaks:

   ```js
   const cleanup = persist(localStorage, myStore);

   // Later when component unmounts or when no longer needed
   cleanup();
   ```

7. **SSR Compatibility**: When using with SSR, always check for browser environment:

   ```js
   // Only use browser storage on the client
   const storage = typeof window !== "undefined" ? localStorage : null;
   persist(storage, myStore);
   ```

8. **Test Resilience**: Test your application with corrupt or missing persistence data to ensure it recovers gracefully.

## Use Cases

### User Preferences

```js
const preferences = store({
  theme: "light",
  fontSize: 16,
  notifications: true,
  lastVisitedPage: "/home",
});

persist(localStorage, preferences, {
  key: "user-prefs",
});
```

### Form State

```js
const formState = store({
  values: {
    name: "",
    email: "",
    message: "",
  },
  dirty: false,
  submitted: false,
});

// Save draft as user types
persist(localStorage, formState, {
  key: "contact-form-draft",
  // Don't persist submission status
  denyList: ["submitted", "errors"],
});
```

### Shopping Cart

```js
const cart = store({
  items: [],
  total: 0,
  currency: "USD",
});

persist(localStorage, cart, {
  key: "shopping-cart",
});

// Computed properties are skipped on save and ignored on load
cart.itemCount = computed(() => cart.items.length);
```

### Multi-App State

```js
const userProfile = store({
  id: null,
  name: "",
  preferences: {},
});

const orderHistory = store({
  orders: [],
  lastOrderDate: null,
});

const uiState = store({
  sidebarOpen: true,
  activeTab: "profile",
});

// Group related stores under one key
persist(localStorage, [userProfile, orderHistory], {
  key: "user-data",
});

// Keep UI state separate
persist(localStorage, uiState, {
  key: "ui-state",
});
```
