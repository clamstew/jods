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

## Vérifier les données des autres

`sync` refuse une modification qui donnerait au store une mauvaise forme :

```ts
import { sync } from "jods/sync";

sync(socket, todo, { validateSchema: Todo, onError: console.error });
```

## Vérifier les formulaires sur le serveur

Dans Remix et React Router, `defineStore` vérifie ce que renvoie un handler avant de l'enregistrer. Des données incorrectes lèvent une `ZodError`, et le store garde son ancien état.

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

## Quand vérifier

Vérifiez les données là où elles **entrent** dans votre application : formulaires, réseau, stockage, URL. À l'intérieur, TypeScript connaît déjà la forme, inutile de vérifier à chaque écriture.
