---
sidebar_position: 1
title: Resumen de la integración con Remix
description: Guía completa para usar jods con Remix
---

# 💿 🐿️ 🦆 Guía de integración de Remix

## 🌟 Resumen

La integración de jods con Remix 💿 ofrece una forma fluida de gestionar el estado de tu aplicación entre servidor y cliente, sustituyendo los loaders y actions tradicionales por stores reactivos.

## 🚀 Primeros pasos

### 📦 Instalación

```bash
pnpm install jods zod
```

### 🔌 Configuración básica

1. Crea un directorio jods en la raíz de tu app
2. Define tus stores con `defineStore`
3. Usa el hook `useJods` en tus componentes

## 💭 Conceptos clave

### 📦 Definir stores

```typescript
// app/jods/user.jods.ts
import { defineStore } from "jods/remix";
import { j } from "jods/zod";

export const user = defineStore({
  name: "user",
  schema: j.object({
    name: j.string(),
    email: j.string().email(),
    preferences: j.object({
      theme: j.enum(["light", "dark", "system"]).default("system"),
    }),
  }),
  defaults: {
    name: "",
    email: "",
    preferences: { theme: "system" },
  },
  handlers: {
    async updateProfile({ current, form }) {
      return {
        ...current,
        name: form.get("name"),
        email: form.get("email"),
      };
    },
  },
  loader: async ({ request }) => {
    // Cargar datos de usuario desde la base de datos
    return {
      name: "Burt Macklin",
      email: "burt.macklin@fbi.pawnee.city",
      preferences: { theme: "light" },
    };
  },
});
```

### 🛣️ Uso en rutas

```tsx
// app/routes/profile.tsx
import { useJods } from "jods/remix";
import { user } from "~/jods/user.jods";

export default function Profile() {
  const { stores, actions } = useJods(user, ["updateProfile"]);

  return (
    <div>
      <h1>Profile</h1>
      <actions.updateProfile.Form>
        <div>
          <label htmlFor="name">Name</label>
          <input id="name" name="name" defaultValue={stores.name} />
        </div>
        <div>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" defaultValue={stores.email} />
        </div>
        <button type="submit">Update Profile</button>
      </actions.updateProfile.Form>
    </div>
  );
}
```

## 🔄 Mutaciones directas - El estilo jods

Una de las funciones más potentes de jods es la capacidad de mutar directamente las propiedades de tu store:

```tsx
import { useJods } from "jods/remix";
import { user } from "~/jods/user.jods";

function ThemeToggle() {
  const { stores } = useJods(user);

  return (
    <button
      onClick={() => {
        // ¡Mutación directa de propiedad! 🪄
        stores.preferences.theme =
          stores.preferences.theme === "dark" ? "light" : "dark";
      }}
    >
      Switch to {stores.preferences.theme === "dark" ? "Light" : "Dark"} mode
    </button>
  );
}
```

## 🔧 Uso avanzado

### ⚡ UI optimista

```tsx
import { useOptimisticUpdate, useJods } from "jods/remix";
import { cart } from "~/jods/cart.jods";

export function AddToCartButton({ productId, productName }) {
  const optimisticCart = useOptimisticUpdate(
    cart,
    "addItem",
    (currentCart) => ({
      items: [
        ...currentCart.items,
        { id: productId, name: productName, quantity: 1 },
      ],
    })
  );

  const { actions } = useJods(cart, ["addItem"]);

  return (
    <>
      <div className="cart-preview">
        {optimisticCart.items.length} items in cart
      </div>
      <actions.addItem.Form>
        <input type="hidden" name="productId" value={productId} />
        <button type="submit">Add to Cart</button>
      </actions.addItem.Form>
    </>
  );
}
```

### 📊 Seguir el estado de envío

```tsx
import { useJodsFetchers } from "jods/remix";

function SubmitButton() {
  const { isSubmitting } = useJodsFetchers("cart.addItem");

  return (
    <button type="submit" disabled={isSubmitting}>
      {isSubmitting ? "Adding..." : "Add to Cart"}
    </button>
  );
}
```

### 🔄 Estados de transición de formularios

```tsx
import { useJodsTransition } from "jods/remix";

function FormStatus() {
  const { isPending } = useJodsTransition("user.updateProfile");

  if (isPending) {
    return <div className="status">Saving changes...</div>;
  }

  return null;
}
```

### 👴 Hooks individuales (enfoque legado)

Aunque `useJods` es la forma recomendada de acceder a los datos y actions de jods, aún puedes usar los hooks individuales para casos especializados:

```tsx
// Enfoque legado con hooks separados
import { useJodsStore, useJodsForm } from "jods/remix";
import { user } from "~/jods/user.jods";

export default function ProfileLegacy() {
  const userData = useJodsStore(user);
  const form = useJodsForm(user, "updateProfile");

  return (
    <div>
      <h1>Profile</h1>
      <form.Form>
        <div>
          <label htmlFor="name">Name</label>
          <input id="name" name="name" defaultValue={userData.name} />
        </div>
        <div>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" defaultValue={userData.email} />
        </div>
        <button type="submit">Update Profile</button>
      </form.Form>
    </div>
  );
}
```

## ✨ Características clave

- **🔄 Sincronización servidor-cliente**: El estado se hidrata automáticamente del servidor al cliente
- **📝 Manejo de formularios**: Utilidades de formulario integradas con validación
- **🛡️ Seguridad de tipos**: Soporte completo de TypeScript y esquemas con los alias `j`/`jod`
- **⚡ Actualizaciones optimistas**: Gestiona el estado pendiente con useJodsFetchers
- **✏️ Mutaciones directas**: Actualiza tu estado de forma natural con asignaciones directas de propiedades

## 🔐 Consideraciones de privacidad

Al usar jods con Remix, es importante entender cómo fluyen los datos entre servidor y cliente:

```typescript
// app/jods/user.jods.ts
import { defineStore } from "jods/remix";
import { j } from "jods/zod";

export const user = defineStore({
  name: "user",
  schema: j.object({
    name: j.string(),
    email: j.string().email(),
    // Datos sensibles que no deben exponerse al cliente
    role: j.string(),
    securityKey: j.string().optional(),
  }),
  // ...
});
```

:::danger Advertencia de seguridad
Por defecto, todos los datos del store cargados en el servidor se hidratan al cliente. Esto significa que cualquier dato sensible de tu store estará disponible en el JavaScript del lado del cliente.
:::

### Manejo de datos sensibles

Para proteger la información sensible:

1. **Propiedades solo del servidor**: Considera usar un store aparte para datos exclusivos del servidor
2. **Filtrado de datos**: Filtra los datos sensibles antes de devolverlos desde los loaders
3. **Usar jods persist** (próximamente en una versión futura, ver el issue #57): Permitirá especificar qué propiedades deben persistirse en el cliente

```typescript
// Ejemplo: filtrar datos sensibles en el loader
loader: async ({ request }) => {
  const userData = await getUserData();

  // No enviar campos sensibles al cliente
  const { securityKey, internalNotes, ...safeUserData } = userData;

  return safeUserData;
};
```

## 📚 Referencia de la API

### 🔌 `useJods`

El hook unificado recomendado para acceder tanto a los datos del store como a las actions. [Leer más](/remix/useJods)

### 📦 `defineStore`

Crea un store de jods con handlers y loaders del lado del servidor. [Leer más](/remix/api-reference#definestoreoptions)

### 🔗 `withJods`

Función de orden superior para integrar jods con los loaders y actions de Remix 💿. [Leer más](/remix/api-reference#withjodsstores-loaderfn)

### 💧 `rehydrateClient`

Componente para rehidratar stores de jods en el cliente a partir del estado del servidor. [Leer más](/remix/api-reference#rehydrateclientjodssnapshot-stores)

### 🏪 `useJodsStore`

Hook de React para acceder al estado actual de un store de jods. [Leer más](/remix/api-reference#usejodsstorestore)

### 📋 `useJodsForm`

Hook de React para crear enlaces de formulario para una action de un store de jods. [Leer más](/remix/api-reference#usejodsformstore-handlername)

### 🔍 `useJodsFetchers`

Hook de React para seguir el estado de todos los fetchers de una action concreta de un store de jods. [Leer más](/remix/api-reference#usejodsfetchersactionid)

### 🚦 `useJodsTransition`

Hook de React para seguir el estado de transición de los envíos de actions de jods. [Leer más](/remix/api-reference#usejodstransitionactionid)

### 🚀 `useOptimisticUpdate`

Hook de React para implementar actualizaciones de UI optimistas con stores de jods. [Leer más](/remix/api-reference#useoptimisticupdatestore-actionname-optimisticdatafn)
