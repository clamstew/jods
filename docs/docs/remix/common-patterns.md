---
sidebar_position: 3
title: Common Patterns
description: Best practices and common patterns for using jods with Remix
---

# 🧩 Common Patterns with jods and Remix

This guide covers common patterns and best practices for using jods with Remix applications.

## 🚨 Error Handling

Handling errors gracefully in form submissions and loaders. Errors and success messages belong to one submission, so read them from the fetcher. The store's state on the next page load comes from its `loader`:

```tsx
export const user = defineStore({
  // ...
  handlers: {
    async updateProfile({ current, form }) {
      try {
        // Validate input
        const name = form.get("name");
        if (!name || typeof name !== "string") {
          return {
            ...current,
            error: "Name is required",
            formError: true,
          };
        }

        // Attempt update
        await updateUserInDb({ name });
        return {
          ...current,
          name,
          error: null,
          formError: false,
          updated: true,
        };
      } catch (error) {
        // Return error state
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

// In your component
function ProfileForm() {
  const userData = useJodsStore(user);
  const { Form, fetcher } = useJodsForm(user, "updateProfile");
  // What this submission returned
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

## 🔄 Dependent Data Loading

When one store depends on another:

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
    // Get data from another store
    const userData = getState("user");
    if (!userData?.id) {
      return [];
    }
    return getPostsForUser(userData.id);
  },
});

// Use both stores in your route
export const loader = withJods([user, posts]);
```

## ✅ Form Validation

Using Zod for form validation. The schema of the store also accepts invalid input, because the handler returns it with the errors:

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
    // Invalid input is accepted too
    name: z.string(),
    email: z.string(),
    message: z.string(),
    // Add additional fields for form state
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

      // Validate using Zod
      const result = contactSchema.safeParse(data);

      if (!result.success) {
        // Return validation errors
        return {
          ...data,
          errors: result.error.flatten().fieldErrors,
          success: false,
        };
      }

      // Process valid submission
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

// In your component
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

## ⚡ Optimistic UI Updates

Implementing optimistic UI for better user experience:

```tsx
import { useOptimisticUpdate, useJodsForm, useJodsStore } from "jods/remix";
import { todo } from "~/jods/todo.jods";

function TodoList() {
  const todoData = useJodsStore(todo);
  const { Form, fetcher } = useJodsForm(todo, "toggleComplete");

  // Create optimistic UI updates when toggling todo items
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

## 📋 Nested Forms

Handling nested data structures in forms:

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

// In your component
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

## 🔄 Tracking Loading/Submission State

Using `useJodsFetchers` and `useJodsTransition` to provide feedback:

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

## 💾 Caching Strategies

Using the cache control utilities:

```typescript
import { setJodsCacheControl } from "jods/remix";

export const products = defineStore({
  name: "products",
  schema: productsSchema,
  loader: async ({ request }) => {
    // Get headers from request
    const url = new URL(request.url);
    const headers = new Headers();

    // Get products data
    const products = await getProducts();

    // Set cache control headers - cache for 5 minutes
    setJodsCacheControl(headers, {
      maxAge: 300,
      staleWhileRevalidate: 600,
      private: false,
    });

    return products;
  },
});
```

## 📝 Sequential Form Submissions

Handling forms that should be submitted in a specific order. The server does not remember a step after the request, so each handler saves the draft and `loader` reads it back. `getDraft`, `saveDraft` and `deleteDraft` stand for your own storage, such as a database row for the session:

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

  // Different form for each step
  const step1Form = useJodsForm(formStore, "saveStep1");
  const step2Form = useJodsForm(formStore, "saveStep2");
  const submitForm = useJodsForm(formStore, "submit");

  // Track submission state
  const { isSubmitting } = useJodsFetchers("formStore.submit");

  // Remember which fetcher results already advanced the wizard so Back
  // does not immediately jump forward while fetcher.data is still set.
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
          {/* Step 1 fields */}
          <button type="submit">Next</button>
        </step1Form.Form>
      )}

      {step === 2 && (
        <step2Form.Form>
          {/* Step 2 fields */}
          <button type="button" onClick={() => setStep(1)}>
            Back
          </button>
          <button type="submit">Next</button>
        </step2Form.Form>
      )}

      {step === 3 && (
        <submitForm.Form>
          <div className="summary">{/* Show summary of entered data */}</div>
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
