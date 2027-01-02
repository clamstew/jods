# 🧪 Intégration Zod

> [Zod](https://zod.dev) vérifie que les données ont la forme attendue. `jods/zod` vous donne Zod sous un nom assorti à jods : **`j` est le `z` de Zod**, avec tout ce qu'il sait faire. `jod` est le même objet.

```bash
npm install zod
```

Zod 4 est recommandé. Zod 3 fonctionne aussi, mais `j.email()` et `j.flattenError()` ci-dessous viennent de Zod 4. Vous pouvez aussi utiliser `import { z } from "zod"` avec jods ; il n'y a aucune différence.

## Vérifier un store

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

## Afficher les erreurs d'un formulaire pendant la saisie

Un `computed()` ne vérifie de nouveau que lorsqu'un champ change.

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

## Vérifier les données d'autres personnes

Sur votre serveur, `canWrite` entend chaque changement avant qu'il ne compte : un champ changé avec sa nouvelle valeur, une nouvelle ligne tout entière.

```js
import { j } from "jods/zod";
import { serve } from "jods/live/server";

const Todo = j.object({ id: j.string(), text: j.string().max(200), done: j.boolean() }).strict();

serve(board, socket, {
  canWrite([list, id, field], value) {
    if (list !== "todos" || !id) return false;
    if (field) return Todo.shape[field]?.safeParse(value).success;
    return value === undefined || Todo.safeParse(value).success; // undefined : supprimée
  },
});
```

[Plus sur `canWrite`](https://jods.run/fr/guides/save-and-share.md#who-may)

## Vérifier les formulaires sur le serveur {#server}

Dans l'`action` d'une route React Router ou Remix, vérifiez le formulaire avant de l'enregistrer, et renvoyez ce qui ne va pas :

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

La page le lit avec `useActionData()`. [Un formulaire entier](https://jods.run/fr/guides/remix-react-router.md#draft)

## Quand vérifier

Vérifiez les données là où elles **entrent** dans votre application : formulaires, réseau, stockage, URL. À l'intérieur, TypeScript connaît déjà la forme, inutile de vérifier à chaque écriture.
