---
sidebar_position: 4
title: Consejos de rendimiento
description: Optimiza tu aplicación Remix con jods
---

# 🚀 Optimización del rendimiento

Esta guía ofrece consejos y técnicas para optimizar el rendimiento al usar jods con aplicaciones Remix.

## 🗜️ Minimizar el tamaño del estado

Mantén el estado del store ligero para optimizar el rendimiento:

```typescript
export const userStore = defineStore({
  name: "user",
  schema: z.object({
    // Incluir solo lo que necesitas
    id: z.string(),
    name: z.string(),
    email: z.string().email(),
    // Evitar incluir grandes bloques de datos
    // avatar: z.string(), // No incluir imágenes grandes codificadas en base64
    // preferences: z.object({ ... }) // Separar en un store aparte si es grande
  }),
  // ...
});

// Crear stores separados para datos relacionados pero menos usados
export const userPreferencesStore = defineStore({
  name: "userPreferences",
  schema: z.object({
    userId: z.string(),
    theme: z.enum(["light", "dark", "system"]),
    notifications: z.boolean(),
    // ... otras preferencias
  }),
  // ...
});
```

## ⚡ Optimizar valores calculados

Usa los valores calculados de forma eficiente:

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

// Definir valores calculados fuera del componente para evitar recrearlos
cart.itemCount = computed(() => cart.items.length);

// Para cálculos costosos, añadir memoización
cart.totalPrice = computed(() => {
  // Esto solo se recalculará cuando cambie cart.items
  return cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
});

// En tu componente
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

## 📦 Optimizar el tamaño del bundle

Divide tu configuración de jods para minimizar el tamaño del bundle:

```typescript
// En lugar de un archivo grande con todos los stores
// Dividir en archivos específicos por dominio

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

// Importar solo los stores que necesitas en cada ruta
import { user } from "~/jods/user.jods";
// No hace falta importar el store cart en la ruta del perfil de usuario
```

## 📝 Optimizar envíos de formularios

Reduce envíos innecesarios de formularios:

```tsx
function ProfileForm() {
  const userData = useJodsStore(user);
  const { Form } = useJodsForm(user, "updateProfile");
  const { isSubmitting } = useJodsFetchers("user.updateProfile");

  // Seguir el estado del formulario para evitar envíos innecesarios
  const [formState, setFormState] = useState({
    name: userData.name,
    email: userData.email,
  });

  // Habilitar el envío solo si los valores han cambiado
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
