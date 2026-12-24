---
sidebar_position: 4
title: Consejos de rendimiento
description: Mantén rápida una app de Remix con jods
---

# 🚀 Consejos de rendimiento

**Envía menos.** Todo lo que hay en un store va en la página como texto. Carga una lista por partes, y deja fuera los campos que la página no muestra.

**Haz varios stores pequeños.** Un componente con `useJods(store)` se renderiza con cada cambio de ese store. Pon en un store propio lo que cambia a menudo, como un texto de búsqueda.

**Carga un store donde se usa.** Ponlo en el `withJods([...])` de esa ruta, no en el de la raíz. Así las demás páginas no lo esperan.

**Calcula los valores donde los muestras.** Un store de `defineStore()` contiene datos del servidor, así que calcula en el componente o en una función:

```tsx
export function CartTotal() {
  const { items } = useJodsStore<CartState>(cart);
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return <b>{total.toFixed(2)}</b>;
}
```

Más en [Qué herramienta usar en cada caso](../guides/performance-best-practices.md).
