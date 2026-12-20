# Problema: propiedades calculadas perdidas durante el viaje en el tiempo del historial

## Estado: ✅ RESUELTO

## Prioridad: Media

## Descubierto: 2024-11-28

## Resuelto: 2024-11-28

---

## Resolución

Se implementó la **Opción 1** (Seguir y reaplicar las definiciones calculadas) con soporte completo de historial versionado.

### Archivos nuevos

- `src/core/computed-registry.ts` - Registro para seguir las definiciones calculadas por store

### Archivos modificados

- `src/core/store/traps/set.ts` - Registrar computed al asignar
- `src/core/history/core.ts` - Reaplicar computed tras el viaje en el tiempo

### Tests

- `src/__tests__/computed-history-integration.test.ts` - 5 casos de prueba que cubren:
  - Restauración básica tras goBack/forward
  - Varias propiedades calculadas
  - Computed anidados (computed que dependen de computed)
  - Métodos de array en arrays computed restaurados

---

## Descripción original del problema (archivada)

---

## Descripción del problema

Al usar `history()` para la depuración con viaje en el tiempo, las propiedades calculadas pasan a `undefined` después de restaurar una instantánea. Esto ocurre porque:

1. `json()` serializa los stores a datos planos (los valores calculados se convierten en sus resultados evaluados)
2. `history()` guarda esas instantáneas JSON
3. Al restaurar o viajar a una instantánea, se pierden las **funciones** calculadas: solo existen los valores de datos serializados

## Reproducción

```typescript
import { store, computed, json } from "jods";
import { history } from "jods/history";

interface AppState {
  count: number;
  doubled?: ComputedValue<number>;
}

const appState = store<AppState>({ count: 5 });
appState.doubled = computed(() => appState.count * 2);

const appHistory = history(appState);

// Funciona bien:
console.log(appState.doubled); // 10

// Hacer algunos cambios
appState.count = 10;
appState.count = 15;

// Viajar hacia atrás
appHistory.goBack();
appHistory.goBack();

// ROTO: ¡la propiedad calculada ahora es undefined!
console.log(appState.doubled); // undefined ❌
```

## Solución temporal actual

Los usuarios deben calcular los valores derivados directamente a partir de los datos de origen en lugar de depender de propiedades calculadas después del viaje en el tiempo:

```typescript
// En lugar de:
console.log(appState.stats.total); // undefined tras el viaje en el tiempo

// Haz esto:
const total = appState.todos.length; // Siempre funciona
```

## Soluciones propuestas

### Opción 1: Seguir y reaplicar las definiciones calculadas (recomendada)

Guardar las definiciones de propiedades calculadas por separado y reaplicarlas tras la restauración del historial:

```typescript
// Seguimiento interno
const computedDefinitions = new Map<string, ComputeFunction>();

// Cuando se asigna computed:
computedDefinitions.set("doubled", () => appState.count * 2);

// Tras la restauración del historial:
for (const [key, fn] of computedDefinitions) {
  if (appState[key] === undefined) {
    appState[key] = computed(fn);
  }
}
```

**Ventajas:**

- Transparente para los usuarios
- Las propiedades calculadas "simplemente funcionan" tras el viaje en el tiempo
- No hace falta cambiar la API

**Inconvenientes:**

- Seguimiento interno más complejo
- Hay que manejar propiedades calculadas anidadas
- Sobrecarga de memoria por guardar las definiciones

### Opción 2: Propiedades calculadas conscientes del historial

Crear un nuevo `persistentComputed()` que sobreviva al viaje en el tiempo:

```typescript
appState.doubled = persistentComputed(() => appState.count * 2);
```

**Ventajas:**

- Comportamiento opt-in
- Distinción clara entre computed regulares y persistentes

**Inconvenientes:**

- Nueva API que aprender
- Los usuarios deben recordar usar la función correcta

### Opción 3: Metadatos de la instantánea

Incluir metadatos de propiedades calculadas en las instantáneas:

```typescript
// Formato de la instantánea:
{
  data: { count: 5, doubled: 10 },
  computed: ['doubled'], // Seguir qué props eran computed
  computedDefinitions: { doubled: '() => this.count * 2' } // Opcional: guardar como cadena
}
```

**Ventajas:**

- Es posible una reconstrucción completa
- Instantáneas autodocumentadas

**Inconvenientes:**

- Mayor tamaño de la instantánea
- Serializar funciones es frágil
- Problemas de seguridad con una reconstrucción tipo eval

### Opción 4: Solo documentación

Documentar esto como comportamiento esperado y recomendar la solución temporal.

**Ventajas:**

- Sin cambios de código
- Simple

**Inconvenientes:**

- Mala DX
- Comportamiento inesperado para los usuarios

## Plan de implementación (Opción 1)

1. **Fase 1: Seguimiento**

   - Añadir un WeakMap interno `computedDefinitions` con el store como clave
   - Seguir cuándo se asignan valores `computed()` a los stores
   - Guardar la referencia a la función de cálculo

2. **Fase 2: Integración con el historial**

   - Modificar `history()` para que conozca las definiciones calculadas
   - Tras `goBack()`/`goForward()`/`goTo()`, reaplicar las funciones computed

3. **Fase 3: Tests**

   - Añadir tests de restauración de propiedades calculadas
   - Probar propiedades calculadas anidadas
   - Probar propiedades calculadas que dependen de otras propiedades calculadas

4. **Fase 4: Documentación**
   - Documentar el comportamiento
   - Añadir ejemplos que muestren el viaje en el tiempo con propiedades calculadas

## Archivos relacionados

- `src/core/computed.ts` - Implementación de propiedades calculadas
- `src/core/history/core.ts` - Implementación de historial/viaje en el tiempo
- `src/core/json.ts` - Serialización JSON

## Notas

- Este problema se descubrió al construir un ejemplo de app de tareas con depuración con viaje en el tiempo
- La solución temporal de calcular directamente a partir de los datos de origen es válida, pero no es la DX ideal
- Esto afecta a cualquier uso de `history()` con stores que tengan propiedades calculadas
