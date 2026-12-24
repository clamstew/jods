---
sidebar_position: 3
title: Common Patterns
description: Errors, form checks, waiting states and steps with jods and Remix
---

# 🧩 Common Patterns with jods and Remix

These also work in React Router, with `jods/react-router`.

To keep them short, the examples show a store in one piece. In your app, `loader` and `handlers` go into a `.server` file, as in [step 1](/remix#define). If the store has no `loader`, write `loader: undefined` after the `...` line. Otherwise the server store takes over the finished loader of the other one, and the types do not fit.

## ✅ Check a form and show errors {#-form-validation}

Errors belong to one form that was sent, not to the store of the page. So read them from `fetcher.data`. The schema of the store must allow them, because the handler returns them:

```tsx
import { defineStore, useJodsForm } from "jods/remix";
import { j } from "jods/zod";

const Contact = j.object({
  email: j.email("Enter an email address"),
  message: j.string().min(10, "Write at least 10 characters"),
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
      <button type="submit">Send</button>
      {result?.sent && <p>Thank you!</p>}
    </Form>
  );
}
```

If there is an error, the page renders again and the fields are empty. To keep the text, use `<fetcher.Form>` from `useFetcher()`, as in [step 2](/remix#use). Its `fetcher.data` has the same errors.

If a handler returns something that does not fit the schema, or throws, Remix shows the error page of the route.

## 🔄 Show that a form is being sent {#-tracking-loadingsubmission-state}

```tsx
function SaveButton() {
  const { Form, fetcher } = useJodsForm(user, "updateProfile");
  const busy = fetcher.state !== "idle";
  return (
    <Form>
      <button disabled={busy}>{busy ? "Saving…" : "Save"}</button>
    </Form>
  );
}
```

## ⚡ Show the result before the server answers {#-optimistic-ui-updates}

The form already holds the new value, so use it while it is being sent:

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

If the server says no, `fetcher.formData` is gone and the old value is back.

## 🔗 One store needs data of another {#-dependent-data-loading}

A loader gets only `{ request }`. Call the function that loads the other data:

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

## 📋 Nested data {#-nested-forms}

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

## 📝 A form in several steps {#-sequential-form-submissions}

Keep all steps in one `<Form>` of Remix itself, not of jods, and hide the ones that are not open. The browser remembers what was typed, and you send it once. `disabled` stops the Enter key in the first step from sending the form too early:

```tsx
import { Form } from "@remix-run/react";

function SignUp() {
  const [step, setStep] = useState(1);
  return (
    <Form method="post">
      <input type="hidden" name="_jods_handler" value="create" />
      <fieldset hidden={step !== 1}>
        <input name="name" />
        <button type="button" onClick={() => setStep(2)}>Next</button>
      </fieldset>
      <fieldset hidden={step !== 2} disabled={step !== 2}>
        <input name="email" type="email" />
        <button type="button" onClick={() => setStep(1)}>Back</button>
        <button type="submit">Create account</button>
      </fieldset>
    </Form>
  );
}
```

If people should be able to continue on another day, save each step in its handler, and read it back in the `loader`.
