# 🧪 Zod integration

> [Zod](https://zod.dev) checks that data has the shape you expect. `jods/zod` gives you Zod under a name that fits jods: **`j` is Zod's `z`**, with everything it can do. `jod` is the same object.

```bash
npm install zod
```

Zod 4 is recommended. Zod 3 works too, but `j.email()` and `j.flattenError()` below are Zod 4. You can also `import { z } from "zod"` and use it with jods; there is no difference.

## Check a store

```ts
import { json, store } from "jods";
import { j } from "jods/zod";

const Todo = j.object({
  title: j.string().min(3),
  done: j.boolean(),
});
type Todo = j.infer<typeof Todo>;

const todo = store<Todo>({ title: "Learn jods", done: false });

const result = Todo.safeParse(json(todo));
if (!result.success) console.log(result.error.issues);
```

## Show form errors while typing

A `computed()` checks again only when a field changes.

```ts
import { computed, store } from "jods";
import { j } from "jods/zod";

const SignUp = j.object({ email: j.email(), age: j.number().min(18) });

const form = store({ email: "", age: 0 });
const errors = computed(() => {
  const result = SignUp.safeParse({ email: form.email, age: form.age });
  return result.success ? {} : j.flattenError(result.error).fieldErrors;
});

form.email = "pip@example.com";
errors(); // { age: ["Too small: expected number to be >=18"] }
```

## Check data from other people

`sync` refuses a change that would leave the store in a wrong shape:

```ts
import { sync } from "jods/sync";

sync(socket, todo, { validateSchema: Todo, onError: console.error });
```

## Check form posts on the server

In Remix and React Router, `defineStore` checks what a handler returns before it stores it. Wrong data throws a `ZodError`, and the store keeps its old state.

```ts
import { defineStore } from "jods/react-router"; // or "jods/remix"
import { j } from "jods/zod";

export const todos = defineStore({
  name: "todos",
  schema: j.object({ items: j.array(j.string()) }),
  defaults: { items: [] as string[] },
  handlers: {
    add: ({ current, form }) => ({
      items: [...current.items, String(form.get("text"))],
    }),
  },
});
```

## When to check

Check data where it **enters** your app: forms, network, storage, URLs. Inside the app, TypeScript already knows the shape, so you do not need to check on every write.
