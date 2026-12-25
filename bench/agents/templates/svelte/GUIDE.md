# Guide: Svelte 5

A component is a `.svelte` file with a script, HTML and styles. State lives in variables made with `$state()`. When state changes, only what uses it changes in the page.

## Start

```svelte
<script lang="ts">
  let count = $state(0);
</script>

<button onclick={() => count++}>Clicked {count} times</button>
```

`src/main.ts` puts `App.svelte` into the page. Import other components into it.

## State

Change state like any variable. Objects and arrays are followed deeply, so nested changes and array methods count too: `todos.push(todo)`, `todo.done = true`. The next line already sees the new value. Several changes in one event update the page once. To wait for the page, use `await tick()` from `svelte`.

```ts
let todos = $state<Todo[]>([]);
```

State that several components share goes into a file that ends in `.svelte.ts`. Export an object and change what is in it. A variable that is set to a new value cannot be exported:

```ts
// todos.svelte.ts
export const todos = $state({ items: [] as Todo[] });
```

## Derived values

`$derived` makes a value that follows from others. With more than one expression, use `$derived.by(() => { ... })`:

```ts
const open = $derived(todos.items.filter((todo) => !todo.done).length);
```

## Templates

| You write | It does |
| --- | --- |
| `{value}` | Shows text. `null` and `undefined` show nothing |
| `onclick={fn}` | Listens for an event |
| `bind:value={text}` | Connects a field with state, in both directions |
| `class={["card", { done }]}` | Sets an attribute. Classes can be a string, a list or an object |
| `disabled={busy}` | Adds or removes an attribute |

Text is always shown as text, never as HTML. For conditions there are blocks:

```svelte
{#if user}
  <b>{user.name}</b>
{:else}
  <p>Nobody</p>
{/if}
```

## Components and props

```svelte
<!-- TodoRow.svelte -->
<script lang="ts">
  import type { Todo } from "./todos.svelte";
  let { todo, ontoggle, onremove }: { todo: Todo; ontoggle: () => void; onremove: () => void } = $props();
</script>

<button onclick={ontoggle}>{todo.text}</button>
<button onclick={onremove}>Remove</button>
```

```svelte
<TodoRow {todo} ontoggle={() => (todo.done = !todo.done)} onremove={() => remove(todo.id)} />
```

`{todo}` is short for `todo={todo}`. Do not change a prop in the component: call a function from the parent or from the shared file. Copy a prop into state only for a draft, for example in a form with a "Save" button. Import types with `import type`.

## Lists

Use `{#each}`, and give each row a key that stays the same, in brackets:

```svelte
<ul>
  {#each todos.items as todo (todo.id)}
    <li>{todo.text}</li>
  {/each}
</ul>
```

With a key, a row keeps its elements and its state when others are added, removed or moved. Do not use the index as the key. `{#each items as item, index (item.id)}` gives the index too. Fields in a row can use `bind:value={todo.text}` directly.

## Forms

```svelte
<script lang="ts">
  import { todos } from "./todos.svelte";
  let text = $state("");

  function add(event: SubmitEvent) {
    event.preventDefault();
    todos.items.push({ id: crypto.randomUUID(), text, done: false });
    text = "";
  }
</script>

<form onsubmit={add}>
  <input bind:value={text} />
  <button>Add</button>
</form>
```

Without `preventDefault()`, the page reloads. A button that should not send the form needs `type="button"`. For a checkbox, use `bind:checked`. `bind:value` on a number field gives a number, or `null` when it is empty. To do more than follow the text, use `value={text}` and `oninput={(event) => (text = event.currentTarget.value)}`.

To reach an element: `let input: HTMLInputElement`, then `<input bind:this={input} />` and `input.focus()`.

## Timers and other things outside

Start them in `$effect`, and return a function that stops them. It runs when the component is in the page, and again when state changes that it has read before its first `await`:

```svelte
<script lang="ts">
  let now = $state(new Date());

  $effect(() => {
    const timer = setInterval(() => (now = new Date()), 1000);
    return () => clearInterval(timer);
  });
</script>

<svelte:window onfocus={() => (now = new Date())} />
<time>{now.toLocaleTimeString()}</time>
```

`<svelte:window>` listens for events of the window, and stops with the component. Do not use `$effect` to calculate state from other state. That is what `$derived` is for. Outside of a component, an effect needs `$effect.root(() => { $effect(...) })`.

## Load data

Use `fetch` in an effect. The function that it returns runs before the next request starts:

```ts
let user = $state<User>();
let loading = $state(false);
let error = $state("");

$effect(() => {
  const stop = new AbortController();
  loading = true;
  error = "";
  fetch(`/api/users/${id}`, { signal: stop.signal })
    .then((response) => {
      if (!response.ok) throw new Error("Could not load the user");
      return response.json();
    })
    .then((data) => {
      user = data;
      loading = false;
    })
    .catch((problem) => {
      if (stop.signal.aborted) return;
      error = problem.message;
      loading = false;
    });
  return () => stop.abort();
});
```

Without `abort()`, a slow answer for an older `id` can replace the newer one.

## Save and undo

Svelte has nothing of its own for this. Use `localStorage`, and check what you read. The `storage` event tells about changes from other tabs:

```svelte
<script lang="ts">
  function load(): Todo[] {
    try {
      const saved = JSON.parse(localStorage.getItem("todos") ?? "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return []; // damaged
    }
  }

  let todos = $state(load());

  $effect(() => {
    const text = JSON.stringify(todos);
    try {
      localStorage.setItem("todos", text);
    } catch {
      // the storage is full
    }
  });
</script>

<svelte:window onstorage={(event) => event.key === "todos" && (todos = load())} />
```

For undo, keep two lists, `past` and `future`. Before each change, put a copy made with `$state.snapshot(todos)` into `past`, and empty `future`.
