---
sidebar_position: 3
title: Motifs courants
description: Bonnes pratiques et motifs courants pour utiliser jods avec Remix
---

# 🧩 Motifs courants avec jods et Remix

Ce guide couvre les motifs courants et les bonnes pratiques pour utiliser jods avec des applications Remix.

## 🚨 Gestion des erreurs

Gérer les erreurs avec élégance dans les soumissions de formulaires et les loaders. Les erreurs et messages de succès appartiennent à une seule soumission : lisez-les depuis le fetcher. L'état du store au prochain chargement de page vient de son `loader` :

```tsx
export const user = defineStore({
  // ...
  handlers: {
    async updateProfile({ current, form }) {
      try {
        // Valider la saisie
        const name = form.get("name");
        if (!name || typeof name !== "string") {
          return {
            ...current,
            error: "Name is required",
            formError: true,
          };
        }

        // Tenter la mise à jour
        await updateUserInDb({ name });
        return {
          ...current,
          name,
          error: null,
          formError: false,
          updated: true,
        };
      } catch (error) {
        // Retourner un état d'erreur
        return {
          ...current,
          error: error.message,
          formError: true,
          updated: false,
        };
      }
    },
  },
});

// Dans votre composant
function ProfileForm() {
  const userData = useJodsStore(user);
  const { Form, fetcher } = useJodsForm(user, "updateProfile");
  // Ce que cette soumission a renvoyé
  const result = fetcher.data?.user;

  return (
    <Form>
      {result?.formError && <div className="error">{result.error}</div>}
      <input name="name" defaultValue={userData.name} />
      <button type="submit">Update Profile</button>
      {result?.updated && <div className="success">Profile updated!</div>}
    </Form>
  );
}
```

## 🔄 Chargement de données dépendantes

Lorsqu'un store dépend d'un autre :

```typescript
export const user = defineStore({
  name: "user",
  schema: userSchema,
  loader: async () => getUserFromDb(),
});

export const posts = defineStore({
  name: "posts",
  schema: postsSchema,
  loader: async ({ getState }) => {
    // Obtenir les données d'un autre store
    const userData = getState("user");
    if (!userData?.id) {
      return [];
    }
    return getPostsForUser(userData.id);
  },
});

// Utiliser les deux stores dans votre route
export const loader = withJods([user, posts]);
```

## ✅ Validation de formulaires

Utiliser Zod pour la validation de formulaires. Le schema du store accepte aussi les données invalides, car le handler les renvoie avec les erreurs :

```tsx
import { z } from "zod";

const contactSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Please enter a valid email"),
  message: z.string().min(10, "Message must be at least 10 characters"),
});

export const contact = defineStore({
  name: "contact",
  schema: z.object({
    // Les données invalides sont aussi acceptées
    name: z.string(),
    email: z.string(),
    message: z.string(),
    // Ajouter des champs supplémentaires pour l'état du formulaire
    errors: z.record(z.array(z.string())).optional(),
    success: z.boolean().optional(),
  }),
  defaults: {
    name: "",
    email: "",
    message: "",
  },
  handlers: {
    async submit({ form }) {
      const data = {
        name: form.get("name"),
        email: form.get("email"),
        message: form.get("message"),
      };

      // Valider avec Zod
      const result = contactSchema.safeParse(data);

      if (!result.success) {
        // Retourner les erreurs de validation
        return {
          ...data,
          errors: result.error.flatten().fieldErrors,
          success: false,
        };
      }

      // Traiter une soumission valide
      await sendContactForm(result.data);

      return {
        name: "",
        email: "",
        message: "",
        errors: {},
        success: true,
      };
    },
  },
});

// Dans votre composant
function ContactForm() {
  const { Form, fetcher } = useJodsForm(contact, "submit");
  const result = fetcher.data?.contact;

  return (
    <Form>
      <input name="name" />
      {result?.errors?.name && <p className="error">{result.errors.name[0]}</p>}
      <input name="email" />
      {result?.errors?.email && (
        <p className="error">{result.errors.email[0]}</p>
      )}
      <textarea name="message" />
      <button type="submit">Send</button>
      {result?.success && <p className="success">Message sent!</p>}
    </Form>
  );
}
```

## ⚡ Mises à jour d'UI optimistes

Implémenter une UI optimiste pour une meilleure expérience utilisateur :

```tsx
import { useOptimisticUpdate, useJodsForm, useJodsStore } from "jods/remix";
import { todo } from "~/jods/todo.jods";

function TodoList() {
  const todoData = useJodsStore(todo);
  const { Form, fetcher } = useJodsForm(todo, "toggleComplete");

  // Créer des mises à jour d'UI optimistes lors du basculement des éléments todo
  const optimisticTodos = useOptimisticUpdate(
    todo,
    "toggleComplete",
    (currentState) => {
      const todoId = fetcher.formData?.get("id") as string;
      if (!todoId) return currentState;

      return {
        items: currentState.items.map((item) =>
          item.id === todoId ? { ...item, completed: !item.completed } : item
        ),
      };
    }
  );

  return (
    <div>
      <h1>Todo List</h1>
      <ul>
        {optimisticTodos.items.map((item) => (
          <li key={item.id} className={item.completed ? "completed" : ""}>
            <Form>
              <input type="hidden" name="id" value={item.id} />
              <button type="submit">
                {item.completed ? "Mark Incomplete" : "Mark Complete"}
              </button>
            </Form>
            {item.text}
          </li>
        ))}
      </ul>
    </div>
  );
}
```

## 📋 Formulaires imbriqués

Gérer des structures de données imbriquées dans les formulaires :

```tsx
export const profile = defineStore({
  name: "profile",
  schema: z.object({
    name: z.string(),
    address: z.object({
      street: z.string(),
      city: z.string(),
      zipCode: z.string(),
    }),
  }),
  handlers: {
    async updateAddress({ current, form }) {
      return {
        ...current,
        address: {
          street: form.get("street"),
          city: form.get("city"),
          zipCode: form.get("zipCode"),
        },
      };
    },
  },
});

// Dans votre composant
function AddressForm() {
  const profileData = useJodsStore(profile);
  const { Form } = useJodsForm(profile, "updateAddress");

  return (
    <Form>
      <input name="street" defaultValue={profileData.address.street} />
      <input name="city" defaultValue={profileData.address.city} />
      <input name="zipCode" defaultValue={profileData.address.zipCode} />
      <button type="submit">Update Address</button>
    </Form>
  );
}
```

## 🔄 Suivre l'état de chargement/soumission

Utiliser `useJodsFetchers` et `useJodsTransition` pour fournir un retour visuel :

```tsx
import { useJodsFetchers, useJodsTransition } from "jods/remix";

function SubmitButton() {
  const { isSubmitting } = useJodsFetchers("profile.updateProfile");
  const { isPending } = useJodsTransition("profile.updateProfile");

  const isBusy = isSubmitting || isPending;

  return (
    <>
      <button type="submit" disabled={isBusy}>
        {isBusy ? "Saving..." : "Save Profile"}
      </button>
      {isBusy && <div className="spinner" />}
    </>
  );
}
```

## 💾 Stratégies de cache

Utiliser les utilitaires de contrôle de cache :

```typescript
import { setJodsCacheControl } from "jods/remix";

export const products = defineStore({
  name: "products",
  schema: productsSchema,
  loader: async ({ request }) => {
    // Obtenir les en-têtes de la requête
    const url = new URL(request.url);
    const headers = new Headers();

    // Obtenir les données produits
    const products = await getProducts();

    // Définir les en-têtes de contrôle de cache - cache pendant 5 minutes
    setJodsCacheControl(headers, {
      maxAge: 300,
      staleWhileRevalidate: 600,
      private: false,
    });

    return products;
  },
});
```

## 📝 Soumissions séquentielles de formulaires

Gérer des formulaires qui doivent être soumis dans un ordre précis. Le serveur ne se souvient pas d'une étape après la requête : chaque handler enregistre donc le brouillon et `loader` le relit. `getDraft`, `saveDraft` et `deleteDraft` représentent votre propre stockage, par exemple une ligne de base de données pour la session :

```typescript
export const formStore = defineStore({
  name: "formStore",
  schema: z.object({ name: z.string(), email: z.string() }),
  defaults: { name: "", email: "" },
  loader: async ({ request }) => (await getDraft(request)) ?? {},
  handlers: {
    async saveStep1({ current, form, request }) {
      const draft = { ...current, name: String(form.get("name")) };
      await saveDraft(request, draft);
      return draft;
    },
    async saveStep2({ current, form, request }) {
      const draft = { ...current, email: String(form.get("email")) };
      await saveDraft(request, draft);
      return draft;
    },
    async submit({ current, request }) {
      await sendForm(current);
      await deleteDraft(request);
      return { name: "", email: "" };
    },
  },
});
```

```tsx
import { useEffect, useRef, useState } from "react";
import {
  useJodsFetchers,
  useJodsForm,
  useJodsStore,
} from "jods/remix";

function MultiStepForm() {
  const [step, setStep] = useState(1);
  const formData = useJodsStore(formStore);

  // Un formulaire différent pour chaque étape
  const step1Form = useJodsForm(formStore, "saveStep1");
  const step2Form = useJodsForm(formStore, "saveStep2");
  const submitForm = useJodsForm(formStore, "submit");

  // Suivre l'état de soumission
  const { isSubmitting } = useJodsFetchers("formStore.submit");

  // Se souvenir quels résultats de fetcher ont déjà avancé l'assistant pour que Back
  // ne saute pas immédiatement en avant tant que fetcher.data est encore défini.
  const advancedForStep1Data = useRef<unknown>(undefined);
  const advancedForStep2Data = useRef<unknown>(undefined);

  useEffect(() => {
    if (
      step === 1 &&
      step1Form.fetcher.state === "idle" &&
      step1Form.fetcher.data &&
      step1Form.fetcher.data !== advancedForStep1Data.current
    ) {
      advancedForStep1Data.current = step1Form.fetcher.data;
      setStep(2);
    }
    if (
      step === 2 &&
      step2Form.fetcher.state === "idle" &&
      step2Form.fetcher.data &&
      step2Form.fetcher.data !== advancedForStep2Data.current
    ) {
      advancedForStep2Data.current = step2Form.fetcher.data;
      setStep(3);
    }
  }, [
    step,
    step1Form.fetcher.state,
    step1Form.fetcher.data,
    step2Form.fetcher.state,
    step2Form.fetcher.data,
  ]);

  return (
    <div>
      {step === 1 && (
        <step1Form.Form>
          {/* Champs de l'étape 1 */}
          <button type="submit">Next</button>
        </step1Form.Form>
      )}

      {step === 2 && (
        <step2Form.Form>
          {/* Champs de l'étape 2 */}
          <button type="button" onClick={() => setStep(1)}>
            Back
          </button>
          <button type="submit">Next</button>
        </step2Form.Form>
      )}

      {step === 3 && (
        <submitForm.Form>
          <div className="summary">{/* Afficher un résumé des données saisies */}</div>
          <button type="button" onClick={() => setStep(2)}>
            Back
          </button>
          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Submitting..." : "Submit"}
          </button>
        </submitForm.Form>
      )}
    </div>
  );
}
```
