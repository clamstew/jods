# Integración de Zod con jods

> jods ofrece una integración ligera con [Zod](https://github.com/colinhacks/zod), la biblioteca de validación de esquemas pensada primero para TypeScript. Esto te permite validar los datos de tu store con esquemas potentes.

## Instalación

Para usar Zod con jods, debes instalar Zod como dependencia:

```bash
npm install zod
# o
yarn add zod
# o
pnpm add zod
```

### Versiones de Zod compatibles

Este paquete se desarrolla y prueba con **Zod 4**. `jods` declara una dependencia peer opcional de **`zod >= 3.0.0`**.

`j` / `jod` reenvían a través de la exportación `z` de Zod. Prefiere importar el `z` propio de Zod para las APIs que jods no reexporta.

Diferencias notables de Zod 4 que afectan a los esquemas usados con jods:

- El `.deepPartial()` de objetos se eliminó; usa `z.deepPartial(schema)` (Zod 4.6+) o las alternativas recomendadas por Zod.
- Algunos helpers de cadena se prefieren como APIs de nivel superior (`z.email()`, `z.uuid()`, …). Las formas de método como `z.string().email()` siguen funcionando, pero están deprecadas en Zod 4.
- Las APIs de personalización de errores se unificaron bajo `error` (consulta la [guía de migración a Zod 4](https://zod.dev/v4/changelog)).
- Zod 4 publica puntos de entrada duales `.d.ts` / `.d.cts`. Con TypeScript `moduleResolution: "bundler"`, `"node16"` o `"nodenext"`, `import { z } from "zod"` comprueba tipos sin problemas. La resolución clásica `"node"` puede tener dificultades con las exportaciones tipadas de Zod 4; prefiere un `moduleResolution` moderno en las apps, o importa mediante `j`/`jod` de jods / la ruta de runtime `getZ()`.

## Uso básico

Hay dos formas de usar Zod con jods:

### 1. Importación estándar de Zod

La forma más directa y **recomendada para la funcionalidad completa** es importar el `z` de Zod directamente:

```typescript
import { json, store } from "jods";
import { z } from "zod";

// Define tu esquema con Zod
const TodoSchema = z.object({
  id: z.string(),
  title: z.string().min(3),
  completed: z.boolean().default(false),
});

// Crear un store
const todoStore = store({
  id: "1",
  title: "Learn jods",
  completed: false,
});

// Validar los datos cuando haga falta
function validateTodo() {
  const todoData = json(todoStore);
  return TodoSchema.parse(todoData);
}
```

### 2. Uso de los alias j/jod (subconjunto seleccionado)

jods proporciona las exportaciones `j` y `jod`, que son alias de un **subconjunto seleccionado** de la API `z` de Zod. Es una función juguetona que hace que el nombre jods tenga más sentido (j/jod es a jods como z es a zod). Estos alias ofrecen un acceso cómodo a las funcionalidades de Zod más usadas directamente a través de jods.

```typescript
import { store } from "jods";
// Actualizado: importa j/jod desde jods/zod
import { j } from "jods/zod";
// O
import { jod } from "jods/zod";
import { z } from "zod"; // ¡Aún tienes que instalar e importar Zod!

// Define el esquema con j (accede a un subconjunto de la API z de Zod)
const TodoSchema = j.object({
  id: j.string(),
  title: j.string().min(3), // .min() es un ejemplo de método expuesto
  completed: j.boolean().default(false),
});

// O usando jod
const TodoSchemaJod = jod.object({
  id: jod.string(),
  title: jod.string().min(3),
  completed: jod.boolean().default(false),
});

// El resto de tu código permanece igual
const todoStore = store({
  id: "1",
  title: "Learn jods",
  completed: false,
});
```

**Importante**:

- Las exportaciones `j` y `jod` son proxies que reenvían al `z` de Zod cuando Zod está instalado y el método/propiedad accedido forma parte del conjunto expuesto.
- **Aun así debes instalar Zod por separado** como dependencia (`pnpm install zod`).
- **Para funciones avanzadas o menos comunes de Zod que `j`/`jod` no exponen, debes importar y usar `z` directamente desde Zod.**
- Si intentas acceder a un método o propiedad de Zod mediante `j` o `jod` que no forma parte del conjunto seleccionado, jods lanzará un error. Este mensaje de error enumerará todas las propiedades/métodos disponibles a través del alias y te guiará a usar Zod directamente para la funcionalidad solicitada.

Este enfoque ayuda a mantener el envoltorio de jods ligero y enfocado, reduce el mantenimiento y anima a usar Zod directamente cuando se necesita toda su potencia.

## Con la integración de Remix

La integración de Remix de jods funciona sin problemas con los esquemas de Zod. Puedes usar Zod directamente o los alias `j`/`jod` (teniendo en cuenta la API seleccionada) al definir esquemas para `defineStore`.

```typescript
import { defineStore } from "jods/remix";
import { z } from "zod";
// O usa los alias (ruta de importación actualizada)
import { j, jod } from "jods/zod";

// Definir el esquema con Zod
const todoSchema = z.object({
  id: z.string(),
  title: z.string().min(3),
  completed: z.boolean().default(false),
});

// Crear un store con validación de esquema
const todoStore = defineStore({
  name: "todos",
  schema: todoSchema, // Usar el esquema de Zod para la validación
  defaults: {
    id: "",
    title: "",
    completed: false,
  },
  handlers: {
    create: ({ form }) => {
      // Los datos de retorno se validarán contra el esquema
      return {
        id: crypto.randomUUID(),
        title: form.get("title"),
        completed: false,
      };
    },
  },
});
```

## Cómo funciona

Las exportaciones `j` y `jod` de jods están diseñadas para ofrecer un acceso cómodo, aunque limitado, a la API de Zod:

1.  Buscan Zod en tu entorno.
2.  Si Zod está disponible y accedes a un método o propiedad **expuesto** (por ejemplo, `j.string()`, `j.object()`, `j.optional()`), reenvían la llamada al `z` de Zod.
3.  Si Zod está disponible pero intentas acceder a un método o propiedad **no expuesto** a través del alias `j`/`jod`, se lanza un error. El mensaje de error enumerará las funcionalidades disponibles y recomendará usar Zod directamente.
4.  Si Zod **no está disponible**:
    - Acceder a un método **expuesto** produce una advertencia en la consola y un objeto de fallback encadenable (donde las llamadas encadenadas posteriores permitidas también usan este comportamiento de fallback).
    - Intentar acceder a un método o propiedad **no expuesto** lanza un error de inmediato.

Esta implementación garantiza que:

- Obtienes un acceso fácil a las funciones comunes de Zod a través de `j`/`jod`.
- Recibes mensajes de error claros si falta Zod o si intentas usar una función no expuesta mediante el alias.
- Se te guía a usar Zod directamente (`import { z } from 'zod';`) para toda la gama de capacidades de Zod y para cualquier función que no forme parte de la API seleccionada `j`/`jod`.

## Inferencia de tipos

La potente inferencia de tipos de Zod también funciona con los alias `j` y `jod`, siempre que uses métodos y propiedades expuestos. Como `j` y `jod` hacen de proxy a objetos Zod reales (cuando Zod está presente), y de forma crítica exponen la propiedad `_def`, la inferencia de tipos con `z.infer` debería funcionar como se espera para esquemas construidos con `j` o `jod`.

```typescript
import { j } from "jods/zod";

const UserSchema = j.object({
  id: j.string(),
  name: j.string(),
  email: j.string().email(),
  role: j.enum(["user", "admin"]),
});

// Inferir el tipo a partir del esquema
type User = z.infer<typeof UserSchema>;
// Equivalente a:
// type User = {
//   id: string;
//   name: string;
//   email: string;
//   role: 'user' | 'admin';
// };
```

## Notas importantes

- `j` y `jod` ofrecen acceso a un **subconjunto seleccionado** de la API `z` de Zod.
- **Para la funcionalidad completa de Zod, usa siempre la exportación principal `z` de Zod directamente.**
- Debes instalar Zod como dependencia: `npm install zod`.
- Si Zod no está instalado, `j`/`jod` emitirán advertencias para los métodos permitidos y devolverán objetos de fallback; se lanzarán errores para los métodos no permitidos.
- Si Zod está instalado, intentar usar una función de Zod no expuesta mediante `j`/`jod` producirá un error que te guiará a usar `z` directamente. El mensaje de error enumerará la API expuesta.
- Esta función es principalmente un homenaje juguetón a la convención de nombres de Zod, y ofrece un envoltorio cómodo pero limitado a propósito.
