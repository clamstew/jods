# 🧪 Integración con Zod

> [Zod](https://zod.dev) comprueba que los datos tienen la forma que esperas. `jods/zod` te da Zod con un nombre a juego con jods: **`j` es el `z` de Zod**, con todo lo que sabe hacer. `jod` es el mismo objeto.

```bash
npm install zod
```

Se recomienda Zod 4. Zod 3 también funciona, pero `j.email()` y `j.flattenError()` son de Zod 4. También puedes usar `import { z } from "zod"` con jods; no hay diferencia.

## Comprobar un store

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

## Mostrar errores de un formulario al escribir

Un `computed()` solo comprueba de nuevo cuando cambia un campo.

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

## Comprobar datos de otras personas

En tu servidor, `canWrite` se entera de cada cambio antes de que cuente: un campo cambiado con su nuevo valor, una fila nueva entera.

```js
import { j } from "jods/zod";
import { serve } from "jods/live/server";

const Todo = j.object({ id: j.string(), text: j.string().max(200), done: j.boolean() }).strict();

serve(board, socket, {
  canWrite([list, id, field], value) {
    if (list !== "todos" || !id) return false;
    if (field) return Todo.shape[field]?.safeParse(value).success;
    return value === undefined || Todo.safeParse(value).success; // undefined: eliminada
  },
});
```

[Más sobre `canWrite`](https://jods.run/es/guides/save-and-share.md#who-may)

## Comprobar formularios en el servidor {#server}

En la `action` de una ruta de React Router o Remix, comprueba el formulario antes de guardarlo y devuelve lo que está mal:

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

La página lo lee con `useActionData()`. [Un formulario completo](https://jods.run/es/guides/remix-react-router.md#draft)

## Cuándo comprobar

Comprueba los datos donde **entran** en tu aplicación: formularios, red, almacenamiento, URL. Dentro de la aplicación TypeScript ya conoce la forma, así que no hace falta comprobar en cada escritura.
