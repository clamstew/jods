---
sidebar_position: 3
title: Patrones habituales
description: Buenas prácticas y patrones habituales para usar jods con Remix
---

# 🧩 Patrones habituales con jods y Remix

Esta guía cubre patrones habituales y buenas prácticas para usar jods con aplicaciones Remix.

## 🚨 Manejo de errores

Manejar errores de forma elegante en envíos de formularios y loaders. Los errores y mensajes de éxito pertenecen a un solo envío, así que léelos del fetcher. El estado del store en la siguiente carga de página viene de su `loader`:

```tsx
export const user = defineStore({
  // ...
  handlers: {
    async updateProfile({ current, form }) {
      try {
        // Validar la entrada
        const name = form.get("name");
        if (!name || typeof name !== "string") {
          return {
            ...current,
            error: "Name is required",
            formError: true,
          };
        }

        // Intentar la actualización
        await updateUserInDb({ name });
        return {
          ...current,
          name,
          error: null,
          formError: false,
          updated: true,
        };
      } catch (error) {
        // Devolver estado de error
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

// En tu componente
function ProfileForm() {
  const userData = useJodsStore(user);
  const { Form, fetcher } = useJodsForm(user, "updateProfile");
  // Lo que devolvió este envío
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

## 🔄 Carga de datos dependientes

Cuando un store depende de otro:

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
    // Obtener datos de otro store
    const userData = getState("user");
    if (!userData?.id) {
      return [];
    }
    return getPostsForUser(userData.id);
  },
});

// Usar ambos stores en tu ruta
export const loader = withJods([user, posts]);
```

## ✅ Validación de formularios

Usar Zod para la validación de formularios. El schema del store también acepta datos no válidos, porque el handler los devuelve junto con los errores:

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
    // También se aceptan datos no válidos
    name: z.string(),
    email: z.string(),
    message: z.string(),
    // Añadir campos adicionales para el estado del formulario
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

      // Validar con Zod
      const result = contactSchema.safeParse(data);

      if (!result.success) {
        // Devolver errores de validación
        return {
          ...data,
          errors: result.error.flatten().fieldErrors,
          success: false,
        };
      }

      // Procesar un envío válido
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

// En tu componente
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

## ⚡ Actualizaciones de UI optimistas

Implementar UI optimista para una mejor experiencia de usuario:

```tsx
import { useOptimisticUpdate, useJodsForm, useJodsStore } from "jods/remix";
import { todo } from "~/jods/todo.jods";

function TodoList() {
  const todoData = useJodsStore(todo);
  const { Form, fetcher } = useJodsForm(todo, "toggleComplete");

  // Crear actualizaciones de UI optimistas al alternar ítems de todo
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

## 📋 Formularios anidados

Manejar estructuras de datos anidadas en formularios:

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

// En tu componente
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

## 🔄 Seguir el estado de carga/envío

Usar `useJodsFetchers` y `useJodsTransition` para dar retroalimentación:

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

## 💾 Estrategias de caché

Usar las utilidades de control de caché:

```typescript
import { setJodsCacheControl } from "jods/remix";

export const products = defineStore({
  name: "products",
  schema: productsSchema,
  loader: async ({ request }) => {
    // Obtener cabeceras de la petición
    const url = new URL(request.url);
    const headers = new Headers();

    // Obtener datos de productos
    const products = await getProducts();

    // Establecer cabeceras de control de caché - caché de 5 minutos
    setJodsCacheControl(headers, {
      maxAge: 300,
      staleWhileRevalidate: 600,
      private: false,
    });

    return products;
  },
});
```

## 📝 Envíos secuenciales de formularios

Manejar formularios que deben enviarse en un orden concreto. El servidor no recuerda un paso después de la petición, así que cada handler guarda el borrador y `loader` vuelve a leerlo. `getDraft`, `saveDraft` y `deleteDraft` representan tu propio almacenamiento, por ejemplo una fila de base de datos para la sesión:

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

  // Un formulario distinto para cada paso
  const step1Form = useJodsForm(formStore, "saveStep1");
  const step2Form = useJodsForm(formStore, "saveStep2");
  const submitForm = useJodsForm(formStore, "submit");

  // Seguir el estado de envío
  const { isSubmitting } = useJodsFetchers("formStore.submit");

  // Recordar qué resultados de fetcher ya avanzaron el asistente para que Back
  // no salte de inmediato hacia delante mientras fetcher.data sigue definido.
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
          {/* Campos del paso 1 */}
          <button type="submit">Next</button>
        </step1Form.Form>
      )}

      {step === 2 && (
        <step2Form.Form>
          {/* Campos del paso 2 */}
          <button type="button" onClick={() => setStep(1)}>
            Back
          </button>
          <button type="submit">Next</button>
        </step2Form.Form>
      )}

      {step === 3 && (
        <submitForm.Form>
          <div className="summary">{/* Mostrar resumen de los datos introducidos */}</div>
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
