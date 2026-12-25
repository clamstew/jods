# Guide: Vue 3.5

A component is a `.vue` file with a script, a template and styles. State lives in refs. When a ref changes, the components that use it draw again.

## Start

```vue
<script setup lang="ts">
import { ref } from "vue";

const count = ref(0);
</script>

<template>
  <button @click="count++">Clicked {{ count }} times</button>
</template>
```

`src/main.ts` puts `App.vue` into the page. Import other components into it.

## State

A ref holds a value in `.value`. In the template you leave `.value` out. Objects and arrays are followed deeply, so nested changes and array methods count too: `todos.value.push(todo)`, `todo.done = true`. The next line already sees the new value. Several changes in one event draw the page once. To wait for the page, use `await nextTick()`.

```ts
const todos = ref<Todo[]>([]);
```

`reactive({ ... })` does the same for an object, without `.value`. State that several components share goes into a normal `.ts` file. Export the ref and import it anywhere.

## Derived values

`computed()` makes a value that follows from others. It is read like a ref:

```ts
export const open = computed(() => todos.value.filter((todo) => !todo.done).length);
```

## Templates

| You write | It does |
| --- | --- |
| `{{ value }}` | Shows text. `null` and `undefined` show nothing |
| `@click="fn"` or `@click="count++"` | Listens for an event |
| `v-model="text"` | Connects a field with a ref, in both directions |
| `:class="['card', { done }]"` | Sets an attribute. Classes can be a string, a list or an object |
| `:disabled="busy"` | Adds or removes an attribute |

Text is always shown as text, never as HTML. Conditions are attributes too:

```vue
<b v-if="user">{{ user.name }}</b>
<p v-else>Nobody</p>
```

`<template v-if="...">` holds several elements without one of its own.

## Components and props

```vue
<!-- TodoRow.vue -->
<script setup lang="ts">
import type { Todo } from "./todos";

defineProps<{ todo: Todo }>();
const emit = defineEmits<{ toggle: []; remove: [id: string] }>();
</script>

<template>
  <button @click="emit('toggle')">{{ todo.text }}</button>
  <button @click="emit('remove', todo.id)">Remove</button>
</template>
```

```vue
<TodoRow :todo="todo" @toggle="todo.done = !todo.done" @remove="remove" />
```

In the script, props come from `const { todo } = defineProps<...>()`. Do not set a prop in the component: tell the parent with an event, or call a function from the shared file. Copy a prop into a ref only for a draft, for example in a form with a "Save" button. Import types with `import type`.

## Lists

Use `v-for`, and give each row a `:key` that stays the same:

```vue
<ul>
  <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
</ul>
```

With a `:key`, a row keeps its elements and its state when others are added, removed or moved. Do not use the index as the key. `v-for="(todo, index) in todos"` gives the index too.

## Forms

```vue
<script setup lang="ts">
import { ref } from "vue";
import { todos } from "./todos";

const text = ref("");

function add() {
  todos.value.push({ id: crypto.randomUUID(), text: text.value, done: false });
  text.value = "";
}
</script>

<template>
  <form @submit.prevent="add">
    <input v-model="text" />
    <button>Add</button>
  </form>
</template>
```

Without `.prevent`, the page reloads. A button that should not send the form needs `type="button"`. `v-model` works for checkboxes and `<textarea>` too. On a number field it gives a number, or `""` when it is empty. `v-model.trim` removes spaces around the text. To do more than follow the text, use `:value` and `@input`.

To reach an element, use `const input = useTemplateRef<HTMLInputElement>("field")`, then `<input ref="field" />` and `input.value?.focus()`.

## Timers and other things outside

Start them in `onMounted`, and stop them in `onUnmounted`:

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";

const now = ref(new Date());
let timer = 0;

onMounted(() => {
  timer = window.setInterval(() => (now.value = new Date()), 1000);
});
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <time>{{ now.toLocaleTimeString() }}</time>
</template>
```

To run code when state changes, use `watch(source, (value, old) => { ... })`. The source is a ref or a function such as `() => props.id`. With `{ deep: true }` it also notices changes inside of objects, and with `{ immediate: true }` it runs at once too. Do not use it to calculate state from other state. That is what `computed()` is for.

## Load data

Use `fetch` in a watcher. The clean-up runs before the next request starts:

```ts
const user = ref<User>();
const loading = ref(false);
const error = ref("");

watch(
  id,
  async (id, _old, onCleanup) => {
    const stop = new AbortController();
    onCleanup(() => stop.abort());
    loading.value = true;
    error.value = "";
    try {
      const response = await fetch(`/api/users/${id}`, { signal: stop.signal });
      if (!response.ok) throw new Error("Could not load the user");
      user.value = await response.json();
    } catch (problem) {
      if (!stop.signal.aborted) error.value = (problem as Error).message;
    } finally {
      if (!stop.signal.aborted) loading.value = false;
    }
  },
  { immediate: true }
);
```

Without `abort()`, a slow answer for an older `id` can replace the newer one.

## Save and undo

Vue has nothing of its own for this. Use `localStorage`, and check what you read. The `storage` event tells about changes from other tabs:

```ts
function load(): Todo[] {
  try {
    const saved = JSON.parse(localStorage.getItem("todos") ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return []; // damaged
  }
}

export const todos = ref(load());

watch(
  todos,
  () => {
    try {
      localStorage.setItem("todos", JSON.stringify(todos.value));
    } catch {
      // the storage is full
    }
  },
  { deep: true }
);

window.addEventListener("storage", (event) => {
  if (event.key === "todos") todos.value = load();
});
```

For undo, keep two more refs, `past` and `future`. Before each change, put a copy into `past`, for example `JSON.stringify(todos.value)`, and empty `future`.
