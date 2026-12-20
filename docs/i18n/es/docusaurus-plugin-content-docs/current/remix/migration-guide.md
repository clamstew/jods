---
sidebar_position: 3
title: Migrar a jods
description: Guía paso a paso para migrar de loaders/actions de Remix a jods
---

# 🚀 Migrar de loaders/actions a jods

Esta guía te ayuda a migrar de forma incremental tu aplicación Remix existente para usar stores de jods en la gestión de estado.

## 🛣️ Migración paso a paso

### 🔍 1. Identificar loaders a convertir

Busca loaders que obtienen y devuelven datos que se beneficiarían de la reactividad:

```typescript
// Antes: loader tradicional
export const loader = async ({ request }) => {
  const user = await getUserFromDatabase();
  return json({ user });
};
```

### 🏗️ 2. Crear un store de jods

```typescript
// Después: store de jods
import { defineStore } from "jods/remix";
import { z } from "zod";

export const user = defineStore({
  name: "user",
  schema: z.object({
    name: z.string(),
    email: z.string().email(),
    // otros campos
  }),
  loader: async ({ request }) => {
    return await getUserFromDatabase();
  },
});

// Loader simplificado
import { withJods } from "jods/remix";
export const loader = withJods([user]);
```

### 🔄 3. Convertir actions en handlers

```typescript
// Antes: action tradicional
export const action = async ({ request }) => {
  const form = await request.formData();
  const name = form.get("name");
  await updateUser({ name });
  return redirect("/profile");
};

// Después: handler de jods
export const user = defineStore({
  // ...configuración existente del store
  handlers: {
    async updateProfile({ current, form }) {
      const name = form.get("name");
      await updateUser({ name });
      return { ...current, name };
    },
  },
});
```

### 🧩 4. Actualizar componentes

```tsx
// Antes: usando useLoaderData
import { useLoaderData } from "@remix-run/react";

export default function Profile() {
  const { user } = useLoaderData<typeof loader>();

  return (
    <div>
      <h1>Hello, {user.name}</h1>
      <Form method="post">
        <input name="name" defaultValue={user.name} />
        <button type="submit">Update Profile</button>
      </Form>
    </div>
  );
}

// Después: usando jods con el hook recomendado useJods
import { useJods } from "jods/remix";
import { user } from "~/jods/user.jods";

export default function Profile() {
  const { stores, actions, loaderData } = useJods(user, ["updateProfile"]);

  return (
    <div>
      <h1>Hello, {stores.name}</h1>
      <actions.updateProfile.Form>
        <input name="name" defaultValue={stores.name} />
        <button type="submit">Update Profile</button>
      </actions.updateProfile.Form>
    </div>
  );
}
```

## 🔄 Adopción incremental con `connectActionToJods`

A veces no puedes migrar una action completa de una vez. Usa `connectActionToJods` para adoptar jods de forma gradual:

```typescript
import { connectActionToJods } from "jods/remix";
import { user } from "~/jods/user.jods";

// Conservar tu action existente
const existingAction = async ({ request }) => {
  const form = await request.formData();
  const name = form.get("name");
  const updatedUser = await updateUser({ name });
  return updatedUser;
};

// Conectarla a jods
export const action = connectActionToJods(user, existingAction);
```

## ✅ Lista de comprobación de la migración

- [x] 🔍 **Identificar el estado** que se beneficiaría de la reactividad
- [x] 📝 **Definir esquemas** con Zod para seguridad de tipos
- [x] 🏗️ **Crear stores de jods** para cada dominio de datos
- [x] 🔄 **Convertir loaders** para usar `withJods`
- [x] 🛠️ **Migrar actions** a handlers del store
- [x] 🧩 **Actualizar componentes** para usar el hook `useJods`

## 🔀 Manejo de redirecciones

Cuando necesitas redirigir después de un envío de formulario:

```typescript
import { redirect } from "@remix-run/node";

export const user = defineStore({
  // ...
  handlers: {
    async createUser({ current, form }) {
      const user = await createUserInDb({
        name: form.get("name"),
        email: form.get("email"),
      });

      // Lanzar una redirección en lugar de devolver el estado
      // Remix se encargará de gestionarla
      throw redirect(`/users/${user.id}`);
    },
  },
});
```

## 🔒 Manejo de autorización

Para rutas y datos protegidos:

```typescript
export const protectedData = defineStore({
  name: "protectedData",
  schema: z.object({
    /* ... */
  }),
  loader: async ({ request }) => {
    // Comprobar autenticación
    const user = await authenticateUser(request);
    if (!user) {
      throw redirect("/login");
    }

    // Obtener datos del usuario autenticado
    return getProtectedData(user.id);
  },
});
```

## 🔄 Migrar de hooks individuales a useJods

Si ya usas jods con los hooks individuales (`useJodsStore` y `useJodsForm`), así puedes migrar al nuevo hook unificado `useJods`:

### Antes: usando hooks individuales

```tsx
import { useJodsStore, useJodsForm } from "jods/remix";
import { user } from "~/jods/user.jods";
import { useLoaderData } from "@remix-run/react";

export default function Profile() {
  // Acceder a los datos del store
  const userData = useJodsStore(user);

  // Obtener los datos del loader por separado
  const loaderData = useLoaderData();

  // Acceder a los handlers de formulario por separado
  const updateProfileForm = useJodsForm(user, "updateProfile");
  const changePasswordForm = useJodsForm(user, "changePassword");

  return (
    <div>
      <h1>{loaderData.title}</h1>
      <p>Hello, {userData.name}</p>

      <updateProfileForm.Form>
        <input name="name" defaultValue={userData.name} />
        <button type="submit">Update Profile</button>
      </updateProfileForm.Form>

      <changePasswordForm.Form>
        <input type="password" name="password" />
        <button type="submit">Change Password</button>
      </changePasswordForm.Form>
    </div>
  );
}
```

### Después: usando el hook unificado useJods

```tsx
import { useJods } from "jods/remix";
import { user } from "~/jods/user.jods";

export default function Profile() {
  // Obtener todo en una sola llamada al hook
  const { stores, actions, loaderData } = useJods(user, [
    "updateProfile",
    "changePassword",
  ]);

  return (
    <div>
      <h1>{loaderData.title}</h1>
      <p>Hello, {stores.name}</p>

      <actions.updateProfile.Form>
        <input name="name" defaultValue={stores.name} />
        <button type="submit">Update Profile</button>
      </actions.updateProfile.Form>

      <actions.changePassword.Form>
        <input type="password" name="password" />
        <button type="submit">Change Password</button>
      </actions.changePassword.Form>
    </div>
  );
}
```

### Ventajas de usar el hook unificado

- ✅ **Menos código**: Menos imports y llamadas a hooks
- ✅ **Mejor organización**: Toda la funcionalidad relacionada agrupada
- ✅ **Mutaciones directas**: Capacidad de actualizar propiedades directamente (`stores.name = "New Name"`)
- ✅ **Acceso automático a los datos del loader**: Sin necesidad de un `useLoaderData` aparte
- ✅ **Mejor DX**: Actions organizadas por nombre para una mejor descubribilidad
