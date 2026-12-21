# Flujo de actualización de estado

> Guía visual para entender cómo jods gestiona las actualizaciones de estado

Esta guía ofrece una explicación visual de cómo jods procesa las actualizaciones de estado, para ayudarte a entender la mecánica interna de la biblioteca.

## Flujo básico de actualización de estado

Cuando actualizas un valor en un store de jods, ocurren varios pasos en secuencia:

```
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│                 │         │                 │         │                 │
│  Asignación     │         │  El manejador   │         │  Procesamiento  │
│  de propiedad   │────────▶│  de proxy       │────────▶│  de la          │
│                 │         │  intercepta     │         │  actualización  │
└─────────────────┘         └─────────────────┘         └─────────────────┘
                                                                │
                                                                │
                                                                ▼
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│                 │         │                 │         │                 │
│  Notificaciones │◀────────│  Seguimiento    │◀────────│  Detección de   │
│  a suscriptores │         │  de dependencias│         │  cambio de valor│
│                 │         │                 │         │                 │
└─────────────────┘         └─────────────────┘         └─────────────────┘
```

### 1. Asignación de propiedad

Todo empieza cuando asignas un valor a una propiedad de tu store:

```js
store.user.name = "Alice";
```

### 2. El manejador de proxy intercepta

El manejador de proxy de jods intercepta esta operación de asignación:

```js
// Dentro del manejador de proxy de jods
set(target, prop, value, receiver) {
  // Comprobar si el valor realmente cambia
  const currentVal = Reflect.get(target, prop, receiver);
  const valueActuallyChanged = !Object.is(currentVal, value);

  // Continuar con la actualización si el valor cambia
  if (valueActuallyChanged) {
    // ...el procesamiento continúa
  }

  return true;
}
```

### 3. Procesamiento de la actualización de estado

jods procesa la actualización y gestiona casos especiales como:

- Propiedades calculadas
- Referencias circulares
- Cambios de tipo (por ejemplo, de objeto a primitivo)

### 4. Detección de cambio de valor

La biblioteca determina si el valor realmente cambió:

```js
// Solo si el valor realmente cambió (y no es solo la misma referencia)
// se procede a notificar a los suscriptores
if (valueActuallyChanged) {
  notifySubscribers(path);
}
```

### 5. Seguimiento de dependencias

jods identifica qué propiedades calculadas y qué suscriptores dependen del valor que cambió:

```
┌───────────────────┐
│ store.user.name   │──────┐
└───────────────────┘      │
                           │  depende de
┌───────────────────┐      │
│ store.displayName │◀─────┘
└───────────────────┘
```

### 6. Notificaciones a suscriptores

Por último, se notifica el cambio a todos los suscriptores afectados:

```js
// Pseudocódigo de la notificación
function notifySubscribers(path) {
  for (const subscriber of subscribers) {
    if (subscriber.watchesPath(path)) {
      subscriber.callback(currentState);
    }
  }
}
```

## Flujo de las propiedades calculadas

Las propiedades calculadas añaden otra capa al flujo de actualización:

```
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│                 │         │                 │         │                 │
│  El valor de    │         │  Se dispara la  │         │  Sistema de     │
│  estado cambia  │────────▶│  propiedad      │────────▶│  seguimiento de │
│                 │         │  calculada      │         │  dependencias   │
└─────────────────┘         └─────────────────┘         └─────────────────┘
                                                                │
                                                                │
                                                                ▼
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│                 │         │                 │         │                 │
│  Notificaciones │◀────────│  Caché del      │◀────────│  Recálculo del  │
│  a suscriptores │         │  valor calculado│         │  valor calculado│
│                 │         │                 │         │                 │
└─────────────────┘         └─────────────────┘         └─────────────────┘
```

Cuando cambian las dependencias de una propiedad calculada:

1. El sistema de seguimiento de dependencias identifica las propiedades calculadas afectadas
2. jods recalcula el valor calculado solo si cambiaron las dependencias
3. El nuevo valor calculado se guarda en caché
4. Se notifica a los suscriptores de la propiedad calculada

## Actualizaciones anidadas

En las actualizaciones anidadas, el flujo es similar, pero incluye el seguimiento de la ruta:

```
store.user.contact.address.city = 'New York';

Ruta: ['user', 'contact', 'address', 'city']
```

Esto genera varias rutas de actualización:

```
['user', 'contact', 'address', 'city']
['user', 'contact', 'address']
['user', 'contact']
['user']
```

Cada ruta se procesa para el seguimiento de dependencias.

## Gestión de referencias circulares

jods gestiona las referencias circulares con un seguimiento especial:

```
┌─────────────────┐                  ┌─────────────────┐
│                 │                  │                 │
│  Objeto A       │                  │  Objeto B       │
│                 │──────────────────▶                 │
│                 │                  │                 │
└─────────────────┘                  └─────────────────┘
         ▲                                    │
         │                                    │
         └────────────────────────────────────┘
```

Durante operaciones como `json()` o `diff()`, jods detecta ciclos. `diff()`
recorre pares de ancestros, así que una propiedad circular se informa como
`{ __circular: true }` bajo cualquier nombre de clave, mientras que las
referencias compartidas no cíclicas siguen comparándose en cada ruta:

```js
// Pseudocódigo simplificado para diff()
function walk(a, b, ancestorsA = new WeakMap(), ancestorsB = new WeakSet()) {
  if (a === b) return undefined;
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) {
    return { __old: a, __new: b };
  }

  // Ciclo por pares de ancestros: detener bajo cualquier nombre de clave
  if (ancestorsA.has(a) || ancestorsB.has(b)) {
    return { __circular: true };
  }

  ancestorsA.set(a, b);
  ancestorsB.add(b);

  // Comparar claves / construir el objeto diff
  // ...

  ancestorsA.delete(a);
  ancestorsB.delete(b);
}
```

## Flujo de actualización agrupada (próximamente)

La función de agrupación que llegará cambiará un poco el flujo:

```
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│                 │         │                 │         │                 │
│  Varias         │         │  Contexto       │         │  Recoger todos  │
│  actualizaciones│────────▶│  de agrupación  │────────▶│  los cambios    │
│  de estado      │         │                 │         │                 │
└─────────────────┘         └─────────────────┘         └─────────────────┘
                                                                │
                                                                │
                                                                ▼
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│                 │         │                 │         │                 │
│  Notificaciones │◀────────│  Aplicar todos  │◀────────│  Optimizar      │
│  a suscriptores │         │  los cambios    │         │  los cambios    │
│  (una sola vez) │         │  de una vez     │         │                 │
└─────────────────┘         └─────────────────┘         └─────────────────┘
```

Este patrón:

1. Recogerá varios cambios en una cola
2. Optimizará los cambios (por ejemplo, eliminará operaciones redundantes)
3. Aplicará todos los cambios en una sola operación
4. Notificará a los suscriptores una sola vez, después de aplicar todos los cambios

## Diagrama completo del flujo interno

Este diagrama más detallado muestra el flujo interno completo:

```
┌───────────────────────────────────────────────────────────────┐
│                                                               │
│                      Código de usuario                        │
│                                                               │
│   store.user.name = 'Alice';     console.log(store.fullName)  │
│         │                                  │                  │
└─────────┼──────────────────────────────────┼──────────────────┘
          ▼                                  ▼
┌─────────────────────┐             ┌──────────────────────┐
│                     │             │                      │
│  Manejador set      │             │  Manejador get       │
│  del proxy          │             │  del proxy           │
│                     │             │                      │
└─────────┬───────────┘             └──────────┬───────────┘
          │                                    │
          ▼                                    ▼
┌─────────────────────┐             ┌──────────────────────┐
│                     │             │                      │
│  Detección de       │             │  Rastreador de       │
│  cambio de valor    │             │  señales             │
│                     │             │                      │
└─────────┬───────────┘             └──────────┬───────────┘
          │                                    │
          ▼                                    │
┌─────────────────────┐                        │
│                     │                        │
│  Sistema de         │◀───────────────────────┘
│  seguimiento de     │
│  dependencias       │
└─────────┬───────────┘
          │
          ▼
┌─────────────────────┐             ┌──────────────────────┐
│                     │             │                      │
│  Propiedades        │────────────▶│  Calcular valor      │
│  calculadas         │             │                      │
│  afectadas          │             │                      │
└─────────┬───────────┘             └──────────┬───────────┘
          │                                    │
          ▼                                    │
┌─────────────────────┐                        │
│                     │◀───────────────────────┘
│  Sistema de         │
│  suscripciones      │
│                     │
└─────────┬───────────┘
          │
          ▼
┌───────────────────────────────────────────────────────────────┐
│                                                               │
│                 Devoluciones de llamada de suscriptores       │
│                                                               │
│   Actualizaciones   Efectos secundarios   Otros cálculos      │
│   de UI                                                       │
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

## Ideas clave

Entender este flujo te ayuda a optimizar el uso de jods:

1. **Detección de cambio de valor**: jods solo dispara actualizaciones cuando los valores realmente cambian
2. **Eficiencia de las propiedades calculadas**: las propiedades calculadas solo se recalculan cuando cambian las dependencias
3. **Suscripciones basadas en rutas**: suscríbete a rutas concretas para actualizaciones más eficientes
4. **Seguridad ante referencias circulares**: las referencias circulares se gestionan con elegancia
5. **Actualizaciones agrupadas (próximamente)**: agruparán cambios para un procesamiento más eficiente

## Flujo de integración con frameworks

Al usar jods con React, Preact u otros frameworks, el flujo de actualización se extiende:

```
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│                 │         │                 │         │                 │
│  Actualización  │         │  Hook de        │         │  Re-renderizado │
│  del store      │────────▶│  integración    │────────▶│  del componente │
│  jods           │         │  del framework  │         │                 │
└─────────────────┘         └─────────────────┘         └─────────────────┘
```

Por ejemplo, con React:

```jsx
import { useStore } from "jods/react";

function UserProfile() {
  // Suscribir el componente a los cambios del store
  const store = useStore(userStore);

  // El componente se vuelve a renderizar cuando cambian las partes relevantes del store
  return <div>{store.user.name}</div>;
}
```

## Lectura adicional

Para entender más sobre los internos de jods:

- [Referencia de la API](https://jods.run/es/api-reference.md)
- [Mejores prácticas de rendimiento](https://jods.run/es/guides/performance-best-practices.md)
- [Patrones de estado complejo](https://jods.run/es/guides/complex-state-patterns.md)
- [Reactividad de grano fino](https://jods.run/es/fine-grained-reactivity.md)
