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

On your server, `canWrite` hears of each change before it counts: a changed field with its new value, a new row as a whole.

```js
import { j } from "jods/zod";
import { serve } from "jods/live/server";

const Todo = j.object({ id: j.string(), text: j.string().max(200), done: j.boolean() }).strict();

serve(board, socket, {
  canWrite([list, id, field], value) {
    if (list !== "todos" || !id) return false;
    if (field) return Todo.shape[field]?.safeParse(value).success;
    return value === undefined || Todo.safeParse(value).success; // undefined: deleted
  },
});
```

[More about `canWrite`](https://jods.run/guides/save-and-share.md#who-may)

## Check form posts on the server {#server}

In the `action` of a React Router or Remix route, check the form before you save it, and return what is wrong:

```ts
import { j } from "jods/zod";
import { saveTodo } from "../db.server";

const Todo = j.object({ text: j.string().min(1, "Write something") });

export async function action({ request }: { request: Request }) {
  const form = Object.fromEntries(await request.formData());
  const result = Todo.safeParse(form);
  if (!result.success) return { error: result.error.issues[0].message };
  await saveTodo(result.data);
  return { error: "" };
}
```

The page reads it with `useActionData()`. [A whole form](https://jods.run/guides/remix-react-router.md#draft)

## When to check

Check data where it **enters** your app: forms, network, storage, URLs. Inside the app, TypeScript already knows the shape, so you do not need to check on every write.
