---
sidebar_position: 4
title: Conseils de performance
description: Optimisez votre application Remix avec jods
---

# 🚀 Optimisation des performances

Ce guide fournit des conseils et des techniques pour optimiser les performances lorsque vous utilisez jods avec des applications Remix.

## 💧 Hydratation sélective

N'hydratez que les stores nécessaires à la route actuelle :

```tsx
// Dans root.tsx
import { RehydrateJodsStores } from "jods/remix";

export default function App() {
  return (
    <html>
      <head>{/* ... */}</head>
      <body>
        {/* N'hydrater que les stores pertinents pour la route actuelle */}
        <RehydrateJodsStores hydrate={["user", "settings"]} />
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
```

Vous pouvez rendre l'hydratation dynamique selon la route :

```tsx
// Dans root.tsx
export default function App() {
  const location = useLocation();
  const storesForRoute = useCallback(() => {
    // Déterminer quels stores hydrater selon la route
    if (location.pathname.startsWith("/admin")) {
      return ["user", "adminSettings", "permissions"];
    } else if (location.pathname.startsWith("/shop")) {
      return ["user", "cart", "products"];
    }

    // Stores par défaut à hydrater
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

## 🦥 Chargement différé des stores

Importez les stores dynamiquement uniquement lorsqu'ils sont nécessaires :

```tsx
// Chargement différé des composants qui utilisent des stores jods
import { lazy, Suspense } from "react";

const AdminDashboard = lazy(() => import("./AdminDashboard"));

export default function AdminRoute() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <AdminDashboard />
    </Suspense>
  );
}

// Dans AdminDashboard.tsx, importer le store
import { adminStore } from "~/jods/admin.jods";
```

## 🗜️ Minimiser la taille de l'état

Gardez l'état de votre store léger pour optimiser les performances :

```typescript
export const userStore = defineStore({
  name: "user",
  schema: z.object({
    // Inclure uniquement ce dont vous avez besoin
    id: z.string(),
    name: z.string(),
    email: z.string().email(),
    // Éviter d'inclure de gros blocs de données
    // avatar: z.string(), // Ne pas inclure de grandes images encodées en base64
    // preferences: z.object({ ... }) // Séparer dans un store distinct si volumineux
  }),
  // ...
});

// Créer des stores séparés pour des données liées mais moins souvent utilisées
export const userPreferencesStore = defineStore({
  name: "userPreferences",
  schema: z.object({
    userId: z.string(),
    theme: z.enum(["light", "dark", "system"]),
    notifications: z.boolean(),
    // ... autres préférences
  }),
  // ...
});
```

## ⚡ Optimiser les valeurs calculées

Utilisez les valeurs calculées efficacement :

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

// Définir les valeurs calculées hors du composant pour éviter de les recréer
cart.itemCount = computed(() => cart.items.length);

// Pour les calculs coûteux, ajouter de la mémorisation
cart.totalPrice = computed(() => {
  // Ceci ne se recalculera que lorsque cart.items change
  return cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
});

// Dans votre composant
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

## 📦 Optimiser la taille du bundle

Découpez votre configuration jods pour minimiser la taille du bundle :

```typescript
// Au lieu d'un seul fichier volumineux avec tous les stores
// Découper en fichiers spécifiques au domaine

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

// N'importer que les stores dont vous avez besoin dans chaque route
import { user } from "~/jods/user.jods";
// Pas besoin d'importer le store cart dans la route du profil utilisateur
```

## 💾 Stratégies de cache

Implémentez un cache adapté à vos données :

```typescript
export const productCatalog = defineStore({
  name: "productCatalog",
  schema: productCatalogSchema,
  loader: async ({ request }) => {
    const url = new URL(request.url);
    const headers = new Headers();

    // Ajouter des en-têtes de cache pour des données statiques qui changent rarement
    setJodsCacheControl(headers, {
      maxAge: 3600, // 1 heure
      staleWhileRevalidate: 86400, // 1 jour
      private: false, // Peut être mis en cache par les CDN
    });

    return getProductCatalog();
  },
});

export const userCart = defineStore({
  name: "userCart",
  schema: userCartSchema,
  loader: async ({ request }) => {
    const headers = new Headers();

    // Pour des données dynamiques spécifiques à l'utilisateur
    setJodsCacheControl(headers, {
      maxAge: 0, // Ne pas mettre en cache
      private: true, // Données spécifiques à l'utilisateur
    });

    return getUserCart(request);
  },
});
```

## 🔮 Préchargement des données

Préchargez les données des routes que l'utilisateur visitera probablement ensuite :

```tsx
import { prefetchJodsRoutes } from "jods/remix";

function ProductPage() {
  const { products } = useJodsStore(productStore);

  // Précharger les données des pages de détail produit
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

## 📝 Optimiser les soumissions de formulaires

Réduisez les soumissions de formulaires inutiles :

```tsx
function ProfileForm() {
  const userData = useJodsStore(user);
  const { Form } = useJodsForm(user, "updateProfile");
  const { isSubmitting } = useJodsFetchers("user.updateProfile");

  // Suivre l'état du formulaire pour éviter les soumissions inutiles
  const [formState, setFormState] = useState({
    name: userData.name,
    email: userData.email,
  });

  // N'activer l'envoi que si les valeurs ont changé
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

## ⏱️ Debounce et throttle

Pour la recherche ou le filtrage en temps réel, implémentez le debounce :

```tsx
import { useCallback, useState } from "react";
import { useJodsStore } from "jods/remix";
import { debounce } from "~/utils/debounce";

function SearchBar() {
  const [searchTerm, setSearchTerm] = useState("");
  const searchStore = useJodsStore(search);

  // Appliquer un debounce à la fonction de recherche pour éviter trop de requêtes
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

## 📊 Surveillance des performances

Ajoutez de la surveillance pour identifier les goulots d'étranglement :

```tsx
import { onUpdate } from "jods/remix";

// Surveiller les performances des mises à jour du store
onUpdate(userStore, (newState, oldState) => {
  const updateTime = performance.now();

  // Journaliser les grands changements d'état
  const stateSize = JSON.stringify(newState).length;
  if (stateSize > 10000) {
    console.warn(`Large state update: ${stateSize} bytes`);
  }

  // Vérifier les mises à jour coûteuses
  const endTime = performance.now();
  const duration = endTime - updateTime;

  if (duration > 50) {
    console.warn(`Slow state update: ${duration}ms`);
  }
});
```

En appliquant ces techniques d'optimisation des performances, vous pouvez garantir que votre application Remix avec jods reste rapide et réactive, même lorsque votre application gagne en complexité.
