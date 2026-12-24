---
sidebar_position: 4
title: Performance Tips
description: Optimize your Remix application with jods
---

# 🚀 Performance Optimization

This guide provides tips and techniques for optimizing performance when using jods with Remix applications.

## 🗜️ Minimizing State Size

Keep your store state lean to optimize performance:

```typescript
export const userStore = defineStore({
  name: "user",
  schema: z.object({
    // Include only what you need
    id: z.string(),
    name: z.string(),
    email: z.string().email(),
    // Avoid including large blobs of data
    // avatar: z.string(), // Don't include large base64 encoded images
    // preferences: z.object({ ... }) // Split into separate store if large
  }),
  // ...
});

// Create separate stores for related but less frequently used data
export const userPreferencesStore = defineStore({
  name: "userPreferences",
  schema: z.object({
    userId: z.string(),
    theme: z.enum(["light", "dark", "system"]),
    notifications: z.boolean(),
    // ... other preferences
  }),
  // ...
});
```

## ⚡ Optimizing Computed Values

Use computed values efficiently:

```typescript
export const cart = defineStore({
  name: "cart",
  schema: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        price: z.number(),
        quantity: z.number(),
      })
    ),
  }),
  // ...
});

// Define computed values outside the component to avoid recreation
cart.itemCount = computed(() => cart.items.length);

// For expensive calculations, add memoization
cart.totalPrice = computed(() => {
  return cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
});

// In your component
function CartSummary() {
  const cartData = useJodsStore(cart);

  return (
    <div>
      <span>{cartData.itemCount} items</span>
      <span>Total: ${cartData.totalPrice.toFixed(2)}</span>
    </div>
  );
}
```

## 📦 Optimizing Bundle Size

Split your jods configuration to minimize bundle size:

```typescript
// Instead of one large file with all stores
// Split into domain-specific files

// user.jods.ts
export const user = defineStore({
  name: "user",
  // ...
});

// cart.jods.ts
export const cart = defineStore({
  name: "cart",
  // ...
});

// Only import the stores you need in each route
import { user } from "~/jods/user.jods";
// No need to import cart store in user profile route
```

## 📝 Optimizing Form Submissions

Reduce unnecessary form submissions:

```tsx
function ProfileForm() {
  const userData = useJodsStore(user);
  const { Form } = useJodsForm(user, "updateProfile");
  const { isSubmitting } = useJodsFetchers("user.updateProfile");

  // Track form state to prevent unnecessary submissions
  const [formState, setFormState] = useState({
    name: userData.name,
    email: userData.email,
  });

  // Only enable submit if values have changed
  const hasChanges =
    formState.name !== userData.name || formState.email !== userData.email;

  return (
    <Form>
      <input
        name="name"
        value={formState.name}
        onChange={(e) => setFormState({ ...formState, name: e.target.value })}
      />
      <input
        name="email"
        value={formState.email}
        onChange={(e) => setFormState({ ...formState, email: e.target.value })}
      />
      <button type="submit" disabled={isSubmitting || !hasChanges}>
        Update Profile
      </button>
    </Form>
  );
}
```
