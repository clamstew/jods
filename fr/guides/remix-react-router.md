# React Router et Remix

> Utiliser un simple store jods dans une application React Router ou Remix

Les deux se partagent le travail. Ce qui est sur votre serveur passe par le `loader` et l'`action` d'une route. Ce qui appartient au navigateur, comme un brouillon ou un menu ouvert, est un [`store()`](https://jods.run/fr/api-reference.md#store), et un composant le lit avec [`useJods()`](https://jods.run/fr/guides/framework-integrations.md#react-integration) de `jods/react`.

```bash
npm install jods
```

Le code de cette page est pour React Router 7 et 8 avec des loaders et des actions. Dans Remix 2, importez `Form`, `useActionData` et `useNavigation` depuis `@remix-run/react`.

## Un brouillon qui survit à un rechargement {#draft}

```tsx
// app/routes/new-post.tsx
import { useEffect } from "react";
import { Form, useActionData, useNavigation } from "react-router";
import { store } from "jods";
import { persist } from "jods/persist/local";
import { useJods } from "jods/react";
import { createPost } from "../db.server";

const draft = store({ title: "", body: "" });

export async function action({ request }: { request: Request }) {
  const form = await request.formData();
  const title = String(form.get("title") ?? "").trim();
  if (!title) return { error: "Write a title first." };
  await createPost({ title, body: String(form.get("body") ?? "") });
  return { error: "" };
}

export default function NewPost() {
  const { title, body } = useJods(draft);
  const result = useActionData<typeof action>();
  const saving = useNavigation().state !== "idle";

  // Dans un effet : le premier rendu doit être le même que sur le serveur
  useEffect(() => persist(draft, "new-post"), []);

  useEffect(() => {
    if (result && !result.error) {
      Object.assign(draft, { title: "", body: "" });
    }
  }, [result]);

  return (
    <Form method="post">
      <fieldset disabled={saving}>
        <input
          name="title"
          required
          value={title}
          onChange={event => draft.title = event.target.value}
        />
        <textarea
          name="body"
          value={body}
          onChange={event => draft.body = event.target.value}
        />
        <button>{saving ? "Saving…" : "Save"}</button>
      </fieldset>
      {result?.error && <p role="alert">{result.error}</p>}
    </Form>
  );
}
```

- **Pendant l'enregistrement, le formulaire est désactivé,** donc personne ne saisit un texte qui est ensuite effacé. Après une erreur, le texte reste.
- **Sans JavaScript, le formulaire enregistre aussi.** Après une erreur de l'`action`, il revient alors vide.

## Un store pour plusieurs pages {#shared}

```ts
// app/ui.ts
import { store } from "jods";

export const ui = store({ sidebarOpen: false });
```

```tsx
// app/components/SidebarButton.tsx
import { useJods } from "jods/react";
import { ui } from "../ui";

export function SidebarButton() {
  const { sidebarOpen } = useJods(ui);
  return (
    <button onClick={() => ui.sidebarOpen = !sidebarOpen}>
      {sidebarOpen ? "Hide" : "Show"} the sidebar
    </button>
  );
}
```

Chaque page peut lire `ui` de la même façon. Il garde sa valeur quand vous passez à une autre page. Pour la garder après un rechargement, ajoutez `persist()` dans un effet, comme pour le brouillon.

## N'écrivez jamais dans un store sur le serveur {#server}

:::danger Un store placé dans un module d'un serveur est partagé par tous les visiteurs

Si un `loader`, une `action` ou un rendu y écrit, le visiteur suivant voit ces données. Renvoyez les données depuis le `loader`, et lisez-les avec `useLoaderData()`.

:::

Les deux stores ci-dessus sont sûrs. Seuls des gestionnaires d'événements et des effets y écrivent, et ils ne s'exécutent que dans le navigateur.

## Depuis `jods/react-router` et `jods/remix` {#from-version-4}

Les deux parties disparaissent dans la version 5. Elles marchent toujours dans la version 4 : [React Router](https://github.com/clamstew/jods/tree/v4.10.0/docs/docs/react-router), [Remix](https://github.com/clamstew/jods/tree/v4.10.0/docs/docs/remix).

| Avant | Maintenant |
| --- | --- |
| `loader` dans `defineStore()`, `withJods()` | Le `loader` de la route, et `useLoaderData()` |
| `rehydrateClient()`, `getJodsSnapshot()` | Rien. Le framework apporte au navigateur ce qu'un `loader` renvoie |
| `handlers` dans `defineStore()`, `useJodsForm()`, `connectActionToJods()` | L'`action` de la route, avec `<Form method="post">` ou `useFetcher()`. Pour plusieurs formulaires dans une route, mettez un champ caché dans chacun et lisez-le dans l'`action` |
| `schema` dans `defineStore()` | [Zod dans l'`action`](https://jods.run/fr/zod-integration.md#server) |
| `useJods()`, `useJodsStore()` | `useLoaderData()` pour les données du serveur, `useJods()` de `jods/react` pour un store dans le navigateur |
| `useJodsFetchers()`, `useJodsTransition()` | `useFetchers()`, `useNavigation()` |
| `useOptimisticUpdate()` | `fetcher.formData`, qui a la nouvelle valeur pendant l'envoi |
| `useClientPersist()` | [`usePersist()`](https://jods.run/fr/state-persistence.md#framework-integration) de `jods/react`, ou `persist()` comme pour le brouillon |
| `createCookieStorage()`, `createPersistedStore()` | `createCookie()` ou `createCookieSessionStorage()` du framework. Donnez un autre nom au nouveau cookie, car l'ancien a son propre format |
| `store`, `computed`, `json`, `diff` | Les mêmes noms depuis `jods` |
| `persist` et ce qui va avec | Les mêmes noms depuis `jods/persist` |

## Remix 3 {#remix-3}

Remix 3 n'utilise pas React, donc `jods/react` n'y marche pas. Utilisez `store()` avec [`jods/element` ou `jods/h`](https://jods.run/fr/guides/web-components.md).
