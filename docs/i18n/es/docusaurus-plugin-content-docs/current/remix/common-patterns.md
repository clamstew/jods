---
sidebar_position: 3
title: Patrones habituales
description: Errores, comprobación de formularios, estados de espera y pasos con jods y Remix
---

# 🧩 Patrones habituales con jods y Remix

También funcionan en React Router, con `jods/react-router`.

Para que sean cortos, los ejemplos muestran el store en una sola pieza. En tu app, `loader` y `handlers` van en un archivo `.server`, como en [el paso 1](/remix#define). Si el store no tiene `loader`, escribe `loader: undefined` después de la línea con `...`. Si no, el store del servidor toma el loader ya terminado del otro, y los tipos no encajan.

## ✅ Comprobar un formulario y mostrar errores {#-form-validation}

Los errores pertenecen al formulario que se envió, no al store de la página. Por eso se leen de `fetcher.data`. El esquema del store tiene que permitirlos, porque el manejador los devuelve:

```tsx
import { defineStore, useJodsForm } from "jods/remix";
import { j } from "jods/zod";

const Contact = j.object({
  email: j.email("Escribe una dirección de correo"),
  message: j.string().min(10, "Escribe al menos 10 caracteres"),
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
      <button type="submit">Enviar</button>
      {result?.sent && <p>¡Gracias!</p>}
    </Form>
  );
}
```

Si hay un error, la página se renderiza de nuevo y los campos quedan vacíos. Para conservar el texto, usa `<fetcher.Form>` de `useFetcher()`, como en el [paso 2](/remix#use). Su `fetcher.data` tiene los mismos errores.

Si un manejador devuelve algo que no encaja en el esquema, o lanza un error, Remix muestra la página de error de la ruta.

## 🔄 Mostrar que se está enviando un formulario {#-tracking-loadingsubmission-state}

```tsx
function SaveButton() {
  const { Form, fetcher } = useJodsForm(user, "updateProfile");
  const busy = fetcher.state !== "idle";
  return (
    <Form>
      <button disabled={busy}>{busy ? "Guardando…" : "Guardar"}</button>
    </Form>
  );
}
```

## ⚡ Mostrar el resultado antes de que responda el servidor {#-optimistic-ui-updates}

El formulario ya tiene el valor nuevo, así que úsalo mientras se envía:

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

Si el servidor dice que no, `fetcher.formData` desaparece y vuelve el valor anterior.

## 🔗 Un store necesita datos de otro {#-dependent-data-loading}

Un loader recibe solo `{ request }`. Llama a la función que carga los otros datos:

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

## 📋 Datos anidados {#-nested-forms}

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

## 📝 Un formulario en varios pasos {#-sequential-form-submissions}

Mantén todos los pasos en un solo `<Form>` del propio Remix, no de jods, y oculta los que no están abiertos. El navegador recuerda lo que se escribió, y lo envías una sola vez. `disabled` evita que la tecla Intro envíe el formulario demasiado pronto en el primer paso:

```tsx
import { Form } from "@remix-run/react";

function SignUp() {
  const [step, setStep] = useState(1);
  return (
    <Form method="post">
      <input type="hidden" name="_jods_handler" value="create" />
      <fieldset hidden={step !== 1}>
        <input name="name" />
        <button type="button" onClick={() => setStep(2)}>Siguiente</button>
      </fieldset>
      <fieldset hidden={step !== 2} disabled={step !== 2}>
        <input name="email" type="email" />
        <button type="button" onClick={() => setStep(1)}>Atrás</button>
        <button type="submit">Crear cuenta</button>
      </fieldset>
    </Form>
  );
}
```

Si la gente debe poder seguir otro día, guarda cada paso en su manejador y vuelve a leerlo en el `loader`.
