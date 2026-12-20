---
sidebar_position: 4
title: Consejos de rendimiento
description: Optimiza tu aplicación Remix con jods
---

# 🚀 Optimización del rendimiento

Esta guía ofrece consejos y técnicas para optimizar el rendimiento al usar jods con aplicaciones Remix.

## 💧 Hidratación selectiva

Hidrata solo los stores necesarios para la ruta actual:

```tsx
// En root.tsx
import { RehydrateJodsStores } from "jods/remix";

export default function App() {
  return (
    <html>
      <head>{/* ... */}</head>
      <body>
        {/* Hidratar solo los stores relevantes para la ruta actual */}
        <RehydrateJodsStores hydrate={["user", "settings"]} />
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
```

Puedes hacer la hidratación dinámica según la ruta:

```tsx
// En root.tsx
export default function App() {
  const location = useLocation();
  const storesForRoute = useCallback(() => {
    // Determinar qué stores hidratar según la ruta
    if (location.pathname.startsWith("/admin")) {
      return ["user", "adminSettings", "permissions"];
    } else if (location.pathname.startsWith("/shop")) {
      return ["user", "cart", "products"];
    }

    // Stores por defecto a hidratar
    return ["user", "settings"];
  }, [location.pathname]);

  return (
    <html>
      <head>{/* ... */}</head>
      <body>
        <RehydrateJodsStores hydrate={storesForRoute()} />
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
```

## 🦥 Carga diferida de stores

Importa stores de forma dinámica solo cuando se necesiten:

```tsx
// Carga diferida de componentes que usan stores de jods
import { lazy, Suspense } from "react";

const AdminDashboard = lazy(() => import("./AdminDashboard"));

export default function AdminRoute() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <AdminDashboard />
    </Suspense>
  );
}

// En AdminDashboard.tsx, importar el store
import { adminStore } from "~/jods/admin.jods";
```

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

## 💾 Estrategias de caché

Implementa un caché adecuado para tus datos:

```typescript
export const productCatalog = defineStore({
  name: "productCatalog",
  schema: productCatalogSchema,
  loader: async ({ request }) => {
    const url = new URL(request.url);
    const headers = new Headers();

    // Añadir cabeceras de caché para datos estáticos que rara vez cambian
    setJodsCacheControl(headers, {
      maxAge: 3600, // 1 hora
      staleWhileRevalidate: 86400, // 1 día
      private: false, // Puede cachearse en CDNs
    });

    return getProductCatalog();
  },
});

export const userCart = defineStore({
  name: "userCart",
  schema: userCartSchema,
  loader: async ({ request }) => {
    const headers = new Headers();

    // Para datos dinámicos específicos del usuario
    setJodsCacheControl(headers, {
      maxAge: 0, // No cachear
      private: true, // Datos específicos del usuario
    });

    return getUserCart(request);
  },
});
```

## 🔮 Precarga de datos

Precarga datos de rutas que el usuario probablemente visitará a continuación:

```tsx
import { prefetchJodsRoutes } from "jods/remix";

function ProductPage() {
  const { products } = useJodsStore(productStore);

  // Precargar datos para páginas de detalle de producto
  const prefetchProduct = (productId) => {
    prefetchJodsRoutes(`/products/${productId}`);
  };

  return (
    <div>
      <h1>Products</h1>
      <ul>
        {products.map((product) => (
          <li key={product.id} onMouseEnter={() => prefetchProduct(product.id)}>
            <Link to={`/products/${product.id}`}>{product.name}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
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

## ⏱️ Debounce y throttle

Para búsqueda o filtrado en tiempo real, implementa debounce:

```tsx
import { useCallback, useState } from "react";
import { useJodsStore } from "jods/remix";
import { debounce } from "~/utils/debounce";

function SearchBar() {
  const [searchTerm, setSearchTerm] = useState("");
  const searchStore = useJodsStore(search);

  // Aplicar debounce a la función de búsqueda para evitar demasiadas peticiones
  const debouncedSearch = useCallback(
    debounce((term) => {
      search.actions.search(term);
    }, 300),
    []
  );

  const handleChange = (e) => {
    const term = e.target.value;
    setSearchTerm(term);
    debouncedSearch(term);
  };

  return (
    <div>
      <input
        type="search"
        value={searchTerm}
        onChange={handleChange}
        placeholder="Search..."
      />
      {searchStore.loading && <LoadingIndicator />}
      <SearchResults results={searchStore.results} />
    </div>
  );
}
```

## 📊 Monitorización del rendimiento

Añade monitorización para identificar cuellos de botella:

```tsx
import { onUpdate } from "jods/remix";

// Monitorizar el rendimiento de las actualizaciones del store
onUpdate(userStore, (newState, oldState) => {
  const updateTime = performance.now();

  // Registrar cambios de estado grandes
  const stateSize = JSON.stringify(newState).length;
  if (stateSize > 10000) {
    console.warn(`Large state update: ${stateSize} bytes`);
  }

  // Comprobar actualizaciones costosas
  const endTime = performance.now();
  const duration = endTime - updateTime;

  if (duration > 50) {
    console.warn(`Slow state update: ${duration}ms`);
  }
});
```

Al aplicar estas técnicas de optimización del rendimiento, puedes asegurar que tu aplicación Remix con jods siga siendo rápida y receptiva, incluso a medida que crece en complejidad.
