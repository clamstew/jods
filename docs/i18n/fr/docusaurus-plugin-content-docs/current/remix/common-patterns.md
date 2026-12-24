---
sidebar_position: 3
title: Motifs courants
description: Erreurs, vérification de formulaires, états d'attente et étapes avec jods et Remix
---

# 🧩 Motifs courants avec jods et Remix

Ils marchent aussi dans React Router, avec `jods/react-router`.

Pour rester courts, les exemples montrent le store en un seul morceau. Dans votre app, `loader` et `handlers` vont dans un fichier `.server`, comme à [l'étape 1](/remix#define). Si le store n'a pas de `loader`, écrivez `loader: undefined` après la ligne avec `...`. Sinon, le store du serveur reprend le loader déjà terminé de l'autre, et les types ne correspondent pas.

## ✅ Vérifier un formulaire et afficher les erreurs {#-form-validation}

Les erreurs appartiennent au formulaire envoyé, pas au store de la page. Lisez-les donc dans `fetcher.data`. Le schéma du store doit les accepter, car le gestionnaire les retourne :

```tsx
import { defineStore, useJodsForm } from "jods/remix";
import { j } from "jods/zod";

const Contact = j.object({
  email: j.email("Saisissez une adresse e-mail"),
  message: j.string().min(10, "Écrivez au moins 10 caractères"),
});

const State = j.object({
  errors: j.record(j.string(), j.array(j.string())),
  sent: j.boolean(),
});

export const contact = defineStore({
  name: "contact",
  schema: State,
  defaults: { errors: {}, sent: false },
  handlers: {
    async submit({ form }) {
      const result = Contact.safeParse(Object.fromEntries(form));
      if (!result.success) {
        return { errors: j.flattenError(result.error).fieldErrors, sent: false };
      }
      await sendMail(result.data);
      return { errors: {}, sent: true };
    },
  },
});

export function ContactForm() {
  const { Form, fetcher } = useJodsForm(contact, "submit");
  const data = fetcher.data as { contact: j.infer<typeof State> } | undefined;
  const result = data?.contact;
  return (
    <Form>
      <input name="email" />
      {result?.errors.email && <p>{result.errors.email[0]}</p>}
      <textarea name="message" />
      {result?.errors.message && <p>{result.errors.message[0]}</p>}
      <button type="submit">Envoyer</button>
      {result?.sent && <p>Merci !</p>}
    </Form>
  );
}
```

En cas d'erreur, la page est rendue de nouveau et les champs sont vides. Pour garder le texte, utilisez `<fetcher.Form>` de `useFetcher()`, comme à [l'étape 2](/remix#use). Son `fetcher.data` contient les mêmes erreurs.

Si un gestionnaire retourne quelque chose qui ne correspond pas au schéma, ou lève une erreur, Remix affiche la page d'erreur de la route.

## 🔄 Montrer qu'un formulaire est en cours d'envoi {#-tracking-loadingsubmission-state}

```tsx
function SaveButton() {
  const { Form, fetcher } = useJodsForm(user, "updateProfile");
  const busy = fetcher.state !== "idle";
  return (
    <Form>
      <button disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</button>
    </Form>
  );
}
```

## ⚡ Montrer le résultat avant la réponse du serveur {#-optimistic-ui-updates}

Le formulaire contient déjà la nouvelle valeur : utilisez-la pendant l'envoi :

```tsx
function Todo({ item }: { item: { id: string; done: boolean } }) {
  const { Form, fetcher } = useJodsForm(todos, "setDone");
  const sent = fetcher.formData?.get("done");
  const done = sent ? sent === "true" : item.done;
  return (
    <Form>
      <input type="hidden" name="id" value={item.id} />
      <input type="hidden" name="done" value={String(!done)} />
      <button type="submit">{done ? "✅" : "⬜"}</button>
    </Form>
  );
}
```

Si le serveur refuse, `fetcher.formData` disparaît et l'ancienne valeur revient.

## 🔗 Un store a besoin des données d'un autre {#-dependent-data-loading}

Un loader ne reçoit que `{ request }`. Appelez la fonction qui charge les autres données :

```ts
export const posts = defineStore({
  name: "posts",
  schema: Posts,
  defaults: { items: [] },
  loader: async ({ request }) => {
    const user = await getUser(request);
    return { items: user ? await getPosts(user.id) : [] };
  },
});
```

## 📋 Données imbriquées {#-nested-forms}

```tsx
export const profile = defineStore({
  name: "profile",
  schema: Profile,
  defaults: { name: "", address: { street: "", city: "" } },
  loader: async ({ request }) => getProfile(request),
  handlers: {
    async moveHouse({ current, form, request }) {
      const next = {
        ...current,
        address: {
          street: String(form.get("street")),
          city: String(form.get("city")),
        },
      };
      await saveProfile(request, next);
      return next;
    },
  },
});
```

## 📝 Un formulaire en plusieurs étapes {#-sequential-form-submissions}

Gardez toutes les étapes dans un seul `<Form>` de Remix, pas de jods, et masquez celles qui ne sont pas ouvertes. Le navigateur retient ce qui a été saisi, et vous l'envoyez une seule fois. `disabled` évite que la touche Entrée envoie le formulaire trop tôt à la première étape :

```tsx
import { Form } from "@remix-run/react";

function SignUp() {
  const [step, setStep] = useState(1);
  return (
    <Form method="post">
      <input type="hidden" name="_jods_handler" value="create" />
      <fieldset hidden={step !== 1}>
        <input name="name" />
        <button type="button" onClick={() => setStep(2)}>Suivant</button>
      </fieldset>
      <fieldset hidden={step !== 2} disabled={step !== 2}>
        <input name="email" type="email" />
        <button type="button" onClick={() => setStep(1)}>Retour</button>
        <button type="submit">Créer le compte</button>
      </fieldset>
    </Form>
  );
}
```

Si les gens doivent pouvoir continuer un autre jour, enregistrez chaque étape dans son gestionnaire, et relisez-la dans le `loader`.
