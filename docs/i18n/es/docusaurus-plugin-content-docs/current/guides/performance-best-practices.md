---
sidebar_position: 2
title: Mejores prácticas de rendimiento
description: Optimiza tu implementación de jods para el máximo rendimiento
---

# Mejores prácticas de rendimiento

## Introducción

jods está diseñado para ser ligero y eficiente, pero, como en cualquier sistema de gestión de estado reactivo, un uso inadecuado puede provocar problemas de rendimiento. Esta guía cubre las mejores prácticas para que tu implementación de jods siga siendo eficiente, incluso con estructuras de estado complejas.

## Entender la reactividad en jods

jods usa un sistema de reactividad basado en proxies para rastrear el acceso y las mutaciones de propiedades. Cuando actualizas una propiedad, jods:

1. Detecta el cambio a través de su manejador de proxy
2. Compara el valor nuevo con el valor anterior
3. Actualiza el estado interno
4. Notifica a los suscriptores del cambio

Entender este flujo ayuda a optimizar tus patrones de uso.

## Principios clave de rendimiento

### 1. Minimiza las suscripciones innecesarias

Cada suscripción añade sobrecarga a las actualizaciones de estado. Ten en cuenta estas prácticas:

```js
// ❌ Suscribirse a todo
store.subscribe(() => {
  // Se vuelve a ejecutar ante CUALQUIER cambio de estado
  doSomething();
});

// ✅ Suscribirse a rutas concretas
store.subscribe(() => {
  // Solo se ejecuta cuando cambia user.preferences
  doSomething();
}, [["user", "preferences"]]);
```

### 2. Usa las propiedades calculadas de forma eficaz

Las propiedades calculadas solo se recalculan cuando cambian sus dependencias:

```js
// ❌ Recalcular en un suscriptor
store.subscribe(() => {
  const total = store.items.reduce((sum, item) => sum + item.price, 0);
  updateTotal(total);
});

// ✅ Usar propiedades calculadas
store.total = computed(() => {
  return store.items.reduce((sum, item) => sum + item.price, 0);
});
store.subscribe(() => {
  updateTotal(store.total);
}, [["total"]]);
```

### 3. Evita el anidamiento profundo cuando sea posible

Un estado muy anidado puede causar problemas de rendimiento:

```js
// ❌ Anidamiento muy profundo
store.level1.level2.level3.level4.level5.value = newValue;

// ✅ Estructuras más planas
store.settings = {
  ui: {
    /* Ajustes de UI */
  },
  data: {
    /* Ajustes de datos */
  },
  permissions: {
    /* Ajustes de permisos */
  },
};
```

### 4. Gestiona correctamente las estructuras de datos complejas

jods tiene un manejo optimizado de referencias circulares y objetos complejos:

```js
// ✅ jods gestiona las referencias circulares con elegancia
const user = { name: "Alice" };
user.self = user; // Referencia circular
store.user = user; // Esto funciona bien en jods
```

Aun así, evita crear referencias circulares sin necesidad, porque añaden complejidad.

### 5. Agrupa las actualizaciones cuando sea posible

Cuando hagas varias actualizaciones relacionadas, agruparlas puede mejorar el rendimiento:

```js
// ❌ Varias actualizaciones individuales
store.user.firstName = "John";
store.user.lastName = "Doe";
store.user.email = "john@example.com";

// ✅ Una sola actualización agrupada (mejora futura)
// API de agrupación próximamente:
// batch(() => {
//   store.user.firstName = 'John';
//   store.user.lastName = 'Doe';
//   store.user.email = 'john@example.com';
// });

// ✅ Enfoque alternativo con asignación de objeto
store.user = {
  ...store.user,
  firstName: "John",
  lastName: "Doe",
  email: "john@example.com",
};
```

### 6. Optimiza la estructura del estado según los patrones de acceso

Estructura el estado según cómo se accede a él:

```js
// ❌ Estructura desalineada con los patrones de acceso
// Si accedes a menudo a los permisos de usuario pero rara vez a sus preferencias
store.user = {
  info: {
    /* ... */
  },
  preferences: {
    /* ... */
  },
  permissions: {
    /* ... */
  },
};

// ✅ Estructura alineada con los patrones de acceso
store.userInfo = {
  /* ... */
};
store.userPreferences = {
  /* ... */
}; // Acceso poco frecuente
store.userPermissions = {
  /* ... */
}; // Acceso frecuente
```

## Técnicas avanzadas de rendimiento

### Usa funciones selectoras para suscripciones precisas

Crea funciones selectoras para apuntar a partes concretas de tu estado:

```js
const selectActiveUsers = (store) =>
  store.users.filter((user) => user.status === "active");

// En un componente React:
const activeUsers = useSelector(store, selectActiveUsers);
```

### Memoriza cálculos costosos

Para cálculos que son costosos pero no cambian a menudo:

```js
let lastInputs = null;
let lastResult = null;

store.expensiveComputation = computed(() => {
  const inputs = [store.data1, store.data2];

  // Si las entradas no han cambiado, devolver el resultado en caché
  if (
    lastInputs &&
    lastInputs[0] === inputs[0] &&
    lastInputs[1] === inputs[1]
  ) {
    return lastResult;
  }

  // Calcular el resultado nuevo
  lastInputs = [...inputs];
  lastResult = performExpensiveCalculation(inputs);
  return lastResult;
});
```

### Ten en cuenta el tamaño de las estructuras de datos

Los arrays grandes o los objetos muy anidados pueden afectar al rendimiento:

```js
// ❌ Guardar demasiado en un solo store
store.allItems = [...thousandsOfItems];

// ✅ Paginación o virtualización
store.currentPageItems = items.slice(pageStart, pageEnd);
store.pagination = {
  currentPage: 1,
  totalPages: Math.ceil(items.length / pageSize),
  pageSize: 20,
};
```

## Funciones de rendimiento próximas

El equipo de jods trabaja en varias mejoras centradas en el rendimiento:

1. **API de actualizaciones agrupadas**: agrupa varias actualizaciones para reducir la sobrecarga de notificaciones
2. **Soporte de middleware**: intercepta operaciones del store para optimizaciones personalizadas
3. **API de selectores mejorada**: suscripciones más específicas para una reactividad precisa

## Depuración de rendimiento

Si encuentras problemas de rendimiento:

1. Revisa el número y el alcance de tus suscripciones
2. Revisa la estructura de tu objeto de estado
3. Busca anidamiento profundo innecesario o referencias circulares
4. Considera usar propiedades calculadas más granulares
5. Verifica que no estés ejecutando cálculos costosos en las devoluciones de llamada de las suscripciones

## Lectura adicional

- [Referencia de la API](../api-reference.md) - Información detallada de la API
- [Reactividad de grano fino](../fine-grained-reactivity.md) - Análisis en profundidad del sistema de reactividad
- [Ejemplos](../examples.md) - Ejemplos de código que muestran las mejores prácticas
