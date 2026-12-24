---
sidebar_position: 4
title: Conseils de performance
description: Garder une app Remix avec jods rapide
---

# 🚀 Conseils de performance

**Envoyez moins.** Tout ce qui est dans un store va dans la page sous forme de texte. Chargez une liste par parties, et laissez de côté les champs que la page n'affiche pas.

**Faites plusieurs petits stores.** Un composant avec `useJods(store)` se rend à chaque changement de ce store. Mettez dans un store à part ce qui change souvent, comme un texte de recherche.

**Gardez le loader racine rapide.** Il charge les stores pour toutes les pages, et de nouveau après chaque formulaire. Les données qu'une seule page affiche vont dans le loader de cette route, avec `useLoaderData()` et sans store.

**Calculez les valeurs là où vous les affichez.** Un store de `defineStore()` contient des données du serveur : calculez dans le composant ou dans une fonction :

```tsx
export function CartTotal() {
  const { items } = useJodsStore<CartState>(cart);
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return <b>{total.toFixed(2)}</b>;
}
```

Plus de détails dans [Quel outil utiliser](../guides/performance-best-practices.md).
