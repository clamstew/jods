---
sidebar_position: 4
title: Consejos de rendimiento
description: Mantén rápida una app de Remix con jods
---

# 🚀 Consejos de rendimiento

**Envía menos.** Todo lo que hay en un store va en la página como texto. Carga una lista por partes, y deja fuera los campos que la página no muestra.

**Haz varios stores pequeños.** Un componente con `useJods(store)` se renderiza con cada cambio de ese store. Pon en un store propio lo que cambia a menudo, como un texto de búsqueda.

**Haz que el loader raíz sea rápido.** Carga los stores para todas las páginas, y otra vez después de cada formulario. Los datos que muestra una sola página van en el loader de esa ruta, con `useLoaderData()` y sin store.

**Calcula los valores donde los muestras.** Un store de `defineStore()` contiene datos del servidor, así que calcula en el componente o en una función:

```tsx
export function CartTotal() {
  const { items } = useJodsStore<CartState>(cart);
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return <b>{total.toFixed(2)}</b>;
}
```

Más en [Qué herramienta usar en cada caso](../guides/performance-best-practices.md).
