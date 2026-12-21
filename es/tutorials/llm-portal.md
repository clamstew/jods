# Construye un portal de chat LLM

> Construye un portal al estilo ChatGPT con stores, static props, jods/list, streaming simulado y persist en unos 30 minutos

# 🧠 Construye un portal de chat LLM (~30 min)

Construye un shell de chat al estilo ChatGPT en TypeScript. Las respuestas están simuladas y se transmiten en local, así que no necesitas claves de API.

**Ejemplo ejecutable:** [`examples/tutorials/llm-portal`](https://github.com/clamstew/jods/tree/main/examples/tutorials/llm-portal) · [Abrir en StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/llm-portal)

Este tutorial enseña construyendo. Enlaza a páginas de referencia en lugar de repetir sus tablas.

## 📋 Qué aprenderás

1. Diseño del store de dominio bajo `src/stores/`
2. Shell de la app y compositor con `jods/h`
3. Estado derivado con `computed()`
4. Componentes hijos con `static props`
5. Listas con clave con `jods/list`
6. Respuestas del asistente con streaming simulado
7. Autoguardado con `jods/persist`
8. Undo/redo opcional con `jods/history`

## 1. Configuración y árbol de archivos objetivo

```bash
pnpm create vite@latest llm-portal --template vanilla-ts
cd llm-portal
pnpm add jods
pnpm dev
```

Árbol objetivo:

```text
llm-portal/
├── index.html
├── package.json
└── src/
    ├── main.ts
    ├── style.css
    ├── mock-llm.ts
    ├── stores/
    │   └── chat.ts
    └── components/
        ├── chat-app.ts
        ├── thread-sidebar.ts
        ├── thread-row.ts
        ├── message-bubble.ts
        └── chat-composer.ts
```

`index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>LLM Portal</title>
    <link rel="stylesheet" href="/src/style.css" />
  </head>
  <body>
    <chat-app></chat-app>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

Copia el CSS final desde [`examples/tutorials/llm-portal/src/style.css`](https://github.com/clamstew/jods/blob/main/examples/tutorials/llm-portal/src/style.css) para que el shell se vea bien mientras construyes. Este tutorial se queda en DOM ligero con una hoja de estilo estándar (**0 B** de runtime de estilos). Para widgets con Shadow DOM y los patrones Vite `?inline` / `?url`, consulta [Estilos](https://jods.run/es/guides/web-components.md#styling).

**Punto de control:** Vite sirve una página en blanco que alojará `<chat-app>`.

## 2. Store de dominio

👉 Crea `src/stores/chat.ts` con hilos, selección, filtro, bandera de generación y funciones de acción.

```ts
// src/stores/chat.ts
import { store, computed } from "jods";
import { persist } from "jods/persist";
import { streamMockReply } from "../mock-llm";

export type ChatRole = "user" | "assistant" | "system";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
};

export type ChatThread = {
  id: string;
  title: string;
  createdAt: number;
  messages: ChatMessage[];
};

export const chat = store({
  threads: [] as ChatThread[],
  activeThreadId: "" as string,
  filter: "",
  generating: false,
  draft: "",
  nextId: 1,
});

persist(localStorage, chat, { key: "jods-llm-portal" });

export const activeThread = computed(
  () => chat.threads.find((thread) => thread.id === chat.activeThreadId) ?? null
);

export const filteredThreads = computed(() => {
  const query = chat.filter.trim().toLowerCase();
  if (!query) return chat.threads;
  return chat.threads.filter((thread) =>
    thread.title.toLowerCase().includes(query)
  );
});

export const messageCount = computed(
  () => activeThread()?.messages.length ?? 0
);

export const estimatedTokens = computed(() => {
  const thread = activeThread();
  if (!thread) return 0;
  const chars = thread.messages.reduce(
    (sum, message) => sum + message.content.length,
    0
  );
  return Math.ceil(chars / 4);
});

function uid(prefix: string) {
  const id = chat.nextId++;
  return `${prefix}-${id}`;
}

export function createThread(title = "New chat"): ChatThread | undefined {
  if (chat.generating) return;
  const thread: ChatThread = {
    id: uid("thread"),
    title,
    createdAt: Date.now(),
    messages: [],
  };
  chat.threads = [thread, ...chat.threads];
  chat.activeThreadId = thread.id;
  chat.draft = "";
  return thread;
}

export function selectThread(threadId: string) {
  if (chat.generating) return;
  chat.activeThreadId = threadId;
  chat.draft = "";
}

export function deleteThread(threadId: string) {
  if (chat.generating) return;
  chat.threads = chat.threads.filter((thread) => thread.id !== threadId);
  if (chat.activeThreadId === threadId) {
    chat.activeThreadId = chat.threads[0]?.id ?? "";
  }
}

export async function sendPrompt(prompt: string) {
  const text = prompt.trim();
  if (!text || chat.generating) return;

  let thread = activeThread();
  if (!thread) {
    const created = createThread(text.slice(0, 42) || "New chat");
    if (!created) return;
    thread = created;
  } else if (thread.messages.length === 0) {
    thread.title = text.slice(0, 42) || thread.title;
  }

  const userMessage: ChatMessage = {
    id: uid("msg"),
    role: "user",
    content: text,
  };
  const assistantMessage: ChatMessage = {
    id: uid("msg"),
    role: "assistant",
    content: "",
  };

  thread.messages = [...thread.messages, userMessage, assistantMessage];
  chat.draft = "";
  chat.generating = true;

  try {
    for await (const chunk of streamMockReply(text)) {
      const current = activeThread();
      if (!current) break;
      const target = current.messages.find(
        (message) => message.id === assistantMessage.id
      );
      if (!target) break;
      target.content += chunk;
    }
  } finally {
    chat.generating = false;
  }
}
```

Los datos de lista viven en el store de dominio. Las filas hijas recibirán props de visualización simples más adelante.

**Punto de control:** este módulo pasa el type-check. La persistencia ya está conectada con `persist(localStorage, chat)`.

**Más información:** [Referencia de la API](https://jods.run/es/api-reference.md), [Patrones de estado complejo](https://jods.run/es/guides/complex-state-patterns.md), [Persistencia de estado](https://jods.run/es/state-persistence.md)

## 3. Respuestas con streaming simulado

👉 Crea `src/mock-llm.ts`:

```ts
// src/mock-llm.ts

const REPLIES = [
  "Jods keeps shared state in a store and lets Web Components paint from it.",
  "Build the DOM once in build(root). Update text and lists in render().",
  "Use reconcileList so message rows keep focus while tokens stream in.",
  "Persist saves through the proxy. You do not call save after every edit.",
];

function pickReply(prompt: string) {
  const index = Math.abs(hash(prompt)) % REPLIES.length;
  return `You asked about "${prompt.slice(0, 48)}". ${REPLIES[index]}`;
}

function hash(value: string) {
  let total = 0;
  for (let i = 0; i < value.length; i++) {
    total = (total + value.charCodeAt(i) * (i + 1)) | 0;
  }
  return total;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Simulated token stream. Swap this for jods/stream + SSE or fetch ReadableStream later. */
export async function* streamMockReply(
  prompt: string,
  delayMs = 28
): AsyncGenerator<string> {
  const reply = pickReply(prompt);
  const tokens = reply.split(/(\s+)/).filter(Boolean);
  for (const token of tokens) {
    await sleep(delayMs);
    yield token;
  }
}
```

Un backend real puede reemplazar `streamMockReply` con `jods/stream` sobre SSE o un `ReadableStream` de `fetch`. Consulta [Streaming](https://jods.run/es/streaming.md).

**Punto de control:** importar `streamMockReply` y registrar algunos tokens emitidos funciona en la consola del navegador.

## 4. Componentes hijos con `static props`

Las `static props` primitivas se convierten en atributos HTML observados. Los valores por defecto de objeto, `null`, `undefined` y función se quedan solo en JS. Por defecto, las props no se reflejan de vuelta a atributos. Asignar `el.content = "..."` actualiza la instancia y programa `render()`, pero no llama a `setAttribute`.

### Haz esto / No hagas esto

```ts
// Not that: mutates the shared default and skips update()
this.tags.push(tag);

// Do this: immutable replace triggers update()
this.tags = [...this.tags, tag];
```

Para colecciones mutables o estado reactivo por instancia, usa un store:

```ts
state = store({ tags: [] as string[] });
```

Regla práctica: los datos de lista se quedan en `src/stores/chat.ts`. Cada fila recibe props de visualización simples.

👉 `src/components/message-bubble.ts`:

```ts
// src/components/message-bubble.ts
import { JodsElement } from "jods/element";
import { h } from "jods/h";

class MessageBubble extends JodsElement {
  static props = {
    role: "assistant",
    content: "",
  };

  declare role: string;
  declare content: string;
  declare roleEl: HTMLElement;
  declare bodyEl: HTMLElement;

  build(root: ParentNode) {
    this.roleEl = h("span", { class: "bubble-role" });
    this.bodyEl = h("div", { class: "bubble-body" });
    root.append(h("article", { class: "bubble" }, this.roleEl, this.bodyEl));
  }

  render() {
    const article = this.root.querySelector(".bubble") as HTMLElement | null;
    article?.setAttribute("data-role", this.role);
    this.roleEl.textContent = this.role;
    this.bodyEl.textContent =
      this.content || (this.role === "assistant" ? "..." : "");
  }
}

MessageBubble.define("message-bubble");
```

👉 `src/components/thread-row.ts`:

```ts
// src/components/thread-row.ts
import { JodsElement } from "jods/element";
import { h } from "jods/h";
import { deleteThread, selectThread } from "../stores/chat";

class ThreadRow extends JodsElement {
  static props = {
    threadId: "",
    title: "",
    active: false,
    messageCount: 0,
    tags: [],
  };

  declare threadId: string;
  declare title: string;
  declare active: boolean;
  declare messageCount: number;
  declare tags: string[];

  declare titleEl: HTMLElement;
  declare metaEl: HTMLElement;
  declare tagsEl: HTMLElement;

  build(root: ParentNode) {
    this.titleEl = h("strong", { class: "thread-title" });
    this.metaEl = h("span", { class: "thread-meta" });
    this.tagsEl = h("div", { class: "thread-tags" });

    const open = h(
      "button",
      {
        type: "button",
        class: "thread-open",
        onclick: () => selectThread(this.threadId),
      },
      this.titleEl,
      this.metaEl,
      this.tagsEl
    );

    const remove = h(
      "button",
      {
        type: "button",
        class: "thread-delete",
        onclick: (event: Event) => {
          event.stopPropagation();
          deleteThread(this.threadId);
        },
      },
      "Delete"
    );

    root.append(h("div", { class: "thread-row" }, open, remove));
  }

  render() {
    const row = this.root.querySelector(".thread-row") as HTMLElement | null;
    row?.classList.toggle("is-active", this.active);
    this.titleEl.textContent = this.title || "Untitled";
    this.metaEl.textContent = `${this.messageCount} messages`;
    this.tagsEl.textContent = this.tags.length ? this.tags.join(" · ") : "";
  }
}

ThreadRow.define("thread-row");
```

También puedes fijar primitivos desde HTML, por ejemplo `<message-bubble role="user" content="Hi">`. Esos atributos se observan y se parsean. Las escrituras de propiedades en JS siguen sin reflejarse a atributos por defecto.

**Punto de control:** los archivos hijos se definen correctamente. Los padres pasarán props en los siguientes pasos.

**Más información:** [Guía de Web Components](https://jods.run/es/guides/web-components.md)

## 5. Shell de la app, barra lateral y compositor

👉 `src/components/chat-composer.ts`:

```ts
// src/components/chat-composer.ts
import { JodsElement } from "jods/element";
import { h } from "jods/h";
import { chat, sendPrompt } from "../stores/chat";

class ChatComposer extends JodsElement {
  declare textarea: HTMLTextAreaElement;
  declare sendBtn: HTMLButtonElement;

  build(root: ParentNode) {
    this.textarea = h("textarea", {
      class: "composer-input",
      rows: "3",
      placeholder: "Ask the mock assistant...",
      oninput: () => {
        chat.draft = this.textarea.value;
      },
      onkeydown: (event: KeyboardEvent) => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          void sendPrompt(chat.draft);
        }
      },
    }) as HTMLTextAreaElement;

    this.sendBtn = h(
      "button",
      {
        type: "button",
        class: "composer-send",
        onclick: () => {
          void sendPrompt(chat.draft);
        },
      },
      "Send"
    ) as HTMLButtonElement;

    root.append(
      h(
        "form",
        {
          class: "composer",
          onsubmit: (event: Event) => {
            event.preventDefault();
            void sendPrompt(chat.draft);
          },
        },
        this.textarea,
        this.sendBtn
      )
    );
  }

  render() {
    if (this.textarea.value !== chat.draft) {
      this.textarea.value = chat.draft;
    }
    this.textarea.disabled = chat.generating;
    this.sendBtn.disabled = chat.generating || !chat.draft.trim();
    this.sendBtn.textContent = chat.generating ? "Thinking..." : "Send";
  }
}

ChatComposer.define("chat-composer");
```

👉 `src/components/thread-sidebar.ts` usa `jods/list` para filas con clave:

```ts
// src/components/thread-sidebar.ts
import { JodsElement } from "jods/element";
import { h } from "jods/h";
import { reconcileList } from "jods/list";
import { chat, createThread, filteredThreads } from "../stores/chat";

class ThreadSidebar extends JodsElement {
  declare filterInput: HTMLInputElement;
  declare listEl: HTMLElement;

  build(root: ParentNode) {
    this.filterInput = h("input", {
      type: "search",
      class: "sidebar-filter",
      placeholder: "Search threads",
      oninput: () => {
        chat.filter = this.filterInput.value;
      },
    });

    this.listEl = h("div", { class: "thread-list" });

    root.append(
      h(
        "aside",
        { class: "sidebar" },
        h(
          "div",
          { class: "sidebar-toolbar" },
          h(
            "button",
            {
              type: "button",
              class: "new-thread",
              onclick: () => createThread(),
            },
            "New chat"
          ),
          this.filterInput
        ),
        this.listEl
      )
    );
  }

  render() {
    if (this.filterInput.value !== chat.filter) {
      this.filterInput.value = chat.filter;
    }

    const threads = filteredThreads();
    reconcileList(
      this.listEl,
      threads,
      (thread) => thread.id,
      (thread, _index, node: HTMLElement | undefined) => {
        type RowEl = HTMLElement & {
          threadId: string;
          title: string;
          active: boolean;
          messageCount: number;
          tags: string[];
        };
        const row = (node ?? h("thread-row")) as RowEl;
        row.threadId = thread.id;
        row.title = thread.title;
        row.active = thread.id === chat.activeThreadId;
        row.messageCount = thread.messages.length;
        // Replace tags immutably. Do not push onto the shared default array.
        row.tags = thread.messages.length
          ? [`${thread.messages.length} msgs`]
          : [];
        return row;
      }
    );
  }
}

ThreadSidebar.define("thread-sidebar");
```

👉 `src/components/chat-app.ts` es el shell y el feed de mensajes:

```ts
// src/components/chat-app.ts
import { JodsElement } from "jods/element";
import { h } from "jods/h";
import { reconcileList } from "jods/list";
import {
  activeThread,
  chat,
  estimatedTokens,
  messageCount,
} from "../stores/chat";
import "./thread-sidebar";
import "./thread-row";
import "./message-bubble";
import "./chat-composer";

class ChatApp extends JodsElement {
  declare titleEl: HTMLElement;
  declare statsEl: HTMLElement;
  declare feedEl: HTMLElement;
  declare emptyEl: HTMLElement;

  build(root: ParentNode) {
    this.titleEl = h("h1", { class: "chat-title" }, "LLM Portal");
    this.statsEl = h("p", { class: "chat-stats" });
    this.feedEl = h("div", { class: "message-feed" });
    this.emptyEl = h(
      "p",
      { class: "empty-state" },
      "Start a chat from the sidebar, then send a prompt. Replies are mocked locally."
    );

    root.append(
      h(
        "div",
        { class: "app-shell" },
        h("thread-sidebar"),
        h(
          "section",
          { class: "chat-pane" },
          h("header", { class: "chat-header" }, this.titleEl, this.statsEl),
          this.emptyEl,
          this.feedEl,
          h("chat-composer")
        )
      )
    );
  }

  render() {
    const thread = activeThread();
    this.titleEl.textContent = thread?.title || "LLM Portal";
    this.statsEl.textContent = thread
      ? `${messageCount()} messages · ~${estimatedTokens()} tokens${
          chat.generating ? " · streaming" : ""
        }`
      : "No active thread";

    this.emptyEl.hidden = Boolean(thread);
    this.feedEl.hidden = !thread;

    reconcileList(
      this.feedEl,
      thread?.messages ?? [],
      (message) => message.id,
      (message, _index, node: HTMLElement | undefined) => {
        type BubbleEl = HTMLElement & { role: string; content: string };
        const bubble = (node ?? h("message-bubble")) as BubbleEl;
        bubble.role = message.role;
        bubble.content = message.content;
        return bubble;
      }
    );

    if (chat.generating) {
      this.feedEl.lastElementChild?.scrollIntoView({ block: "end" });
    }
  }
}

ChatApp.define("chat-app");
```

👉 `src/main.ts`:

```ts
// src/main.ts
import "./components/chat-app";
```

**Punto de control:** crea un chat, envía un prompt y observa cómo el mensaje del asistente se transmite token a token. Recarga la página y confirma que los hilos vuelven desde `localStorage`.

**Más información:** [Guía de Web Components](https://jods.run/es/guides/web-components.md), [Persistencia de estado](https://jods.run/es/state-persistence.md), [Adaptadores de almacenamiento](https://jods.run/es/storage-adapters.md)

## 6. Por qué importa `jods/list` aquí

`reconcileList(parent, items, keyOf, render)` reutiliza nodos de fila al insertar, reordenar y borrar. Así se conserva el foco del compositor y la identidad del DOM de los mensajes mientras los tokens llegan a la burbuja activa del asistente.

Sin reconcile con clave, un rebuild completo puede robar el foco y remontar cada burbuja en cada chunk.

**Más información:** [Listas e inputs](https://jods.run/es/guides/web-components.md#lists-and-inputs)

## 7. Objetivo extra opcional: undo/redo con `jods/history`

Añade esto junto al store si quieres undo y redo para ediciones de prompt o de hilos:

```ts
// optional addition in src/stores/chat.ts
import { history } from "jods/history";

export const chatHistory = history(chat, { throttleMs: 300 });

// later, from toolbar buttons:
// chatHistory.back();
// chatHistory.forward();
```

`throttleMs: 300` agrupa pulsaciones rápidas en una sola entrada de historial al final de la ventana.

**Más información:** [Depuración con viaje en el tiempo](https://jods.run/es/time-travel-debugging.md)

## 8. Opciones de markup

Este tutorial está orientado a agentes. Prefiere el valor predeterminado más pequeño y eficiente, y luego muestra la alternativa legible para humanos.

Orden recomendado para agentes de código con IA:

1. `jods/h` (**401 B** gzip standalone, **1.91 kB** con `jods/element`) - valor predeterminado recomendado aquí (ayudante de markup más pequeño)
2. `jods/html` (**2.93 kB** gzip standalone, **4.40 kB** con `jods/element`, **0 B** si no se usa) - cuando un humano prefiere HTML etiquetado familiar al estilo Lit
3. `jods/element` plano (**1.71 kB** gzip) - enlaces DOM manuales, sin ayudante de markup

La documentación orientada a humanos (Inicio rápido, guía de Web Components, README) empieza por `jods/html`. Los agentes pueden seguir sustituyendo por `jods/h` cuando cada byte cuenta.

`jods/list` (**522 B** gzip) es un ayudante de listas, no de markup. No cambia ese orden.

Comparación breve de `message-bubble`:

```ts
// jods/h (recommended for agents)
this.roleEl = h("span", { class: "bubble-role" });
this.bodyEl = h("div", { class: "bubble-body" });
root.append(h("article", { class: "bubble" }, this.roleEl, this.bodyEl));
```

```ts
// jods/html (when a human prefers tagged HTML)
import { html } from "jods/html";
render() {
  return html`<article class="bubble" data-role=${this.role}>
    <span class="bubble-role">${this.role}</span>
    <div class="bubble-body">${this.content}</div>
  </article>`;
}
```

```ts
// plain jods/element (manual DOM)
build(root) {
  this.roleEl = document.createElement("span");
  this.bodyEl = document.createElement("div");
  const article = document.createElement("article");
  article.append(this.roleEl, this.bodyEl);
  root.append(article);
}
```

**Más información:** [Tamaño del bundle](https://jods.run/es/bundle-size.md), [Guía de Web Components](https://jods.run/es/guides/web-components.md)

## 9. Convenciones de Jods

Reglas de alto valor para humanos y agentes de código con IA. Seguras para citar en `llms.txt` / `llms-full.txt`.

- Pon el estado compartido en `src/stores/`. Pon cada clase `JodsElement` en su propio archivo bajo `src/components/`.
- Lee stores de jods en `render()`. `JodsElement` hace auto-seguimiento de esas lecturas y se repinta ante cambios. Las formas explícitas `store = myStore` / `stores` siguen admitidas.
- Construye el DOM una vez en `build(root)`. Actualiza en `render()`.
- Prefiere `MyEl.define(tag)` después del cuerpo de la clase (cero riesgo de orden). `define(name, Class)` también funciona. `static { this.define(tag); }` debe ir debajo de `static props` y `static shadow`; en desarrollo se advierte si se invierte (**0 B** en producción). Las formas estáticas devuelven el constructor de la subclase y no hacen nada si la etiqueta ya está registrada.
- Para agentes, prefiere `jods/h` (**401 B** standalone / **1.91 kB** con `jods/element`). Usa `jods/html` (**2.93 kB** standalone / **4.40 kB** con `jods/element`) cuando un humano quiera HTML etiquetado. `jods/element` plano (**1.71 kB**) vale para nodos pequeños.
- Las `static props` primitivas son atributos observados. Por defecto, las props no se reflejan de vuelta a atributos.
- Sustituye arrays y objetos pasados por `static props`. No los mutes in place.
- Usa `store()` para colecciones mutables y estado por instancia.
- Usa `reconcileList` de `jods/list` (**522 B**) cuando las filas tengan inputs o deban conservar el foco.
- Añade `jods/persist` (**2.76 kB**) para autoguardado, `jods/persist/local` cuando solo necesites `localStorage`, o `jods/persist/indexeddb` para persistencia IndexedDB ligera. Añade `jods/history` (**2.79 kB**) para undo y redo. Las subrutas sin usar añaden **0 B**.

## 🔌 Servidor MCP local (`jods-mcp`)

Los agentes de código pueden usar el servidor MCP local por stdio en [`packages/mcp`](https://github.com/clamstew/jods/tree/main/packages/mcp) (bin `jods-mcp`). Lee las declaraciones de `jods` instaladas y los archivos `dist/`, devuelve respuestas estructuradas y concisas, y añade **0 B** a cada entrada de runtime de `jods`.

Compila y ejecuta desde este repositorio:

```bash
pnpm build
cd packages/mcp
pnpm install
pnpm build
node dist/index.js
```

Los clientes de editor (Cursor, Claude Desktop y otros) pueden lanzar el binario compilado:

```json
{
  "mcpServers": {
    "jods": {
      "command": "node",
      "args": ["/absolute/path/to/jods/packages/mcp/dist/index.js"]
    }
  }
}
```

Atajo CLI tras publicar: `npx jods-mcp`. Hasta entonces, apunta el cliente a `packages/mcp/dist/index.js`.

| Herramienta | Propósito |
| --- | --- |
| `get_jods_api` | Exports exactos de TypeScript desde `dist/*.d.ts` |
| `get_jods_example` | Ejemplos cortos de jods@3.2.0 |
| `recommend_jods_pattern` | Elección de ayudante según el rol e impacto en el bundle |
| `plan_jods_setup` | Preguntas de setup, imports, presupuesto gzip y snippet inicial |
| `check_jods_usage` | Hallazgos estructurados sobre un snippet |
| `estimate_bundle_size` | Estimaciones gzip de `dist/` sin bundlear más cifras de producción de size-limit |
| `compare_migration_size` | Gzip + LOC antes/después, tamaños de jods, baseline de producción versionada opcional |

Recurso: `jods://llms.txt` devuelve el `llms.txt` del repo cuando está presente (también publicado en https://jods.run/llms.txt).

La precedencia de renderizado para agentes sigue igual que arriba: `#1` `jods/h`, luego `jods/html`, luego `jods/element` plano.

Consulta [`packages/mcp/README.md`](https://github.com/clamstew/jods/blob/main/packages/mcp/README.md) para las notas completas de setup.

## Siguientes pasos

- Vuelve al [Inicio rápido](https://jods.run/es/tutorials/quickstart.md)
- Profundiza en [Web Components](https://jods.run/es/guides/web-components.md), [Referencia de la API](https://jods.run/es/api-reference.md) y [Streaming](https://jods.run/es/streaming.md)
- Compara tamaños de entrada en [Tamaño del bundle](https://jods.run/es/bundle-size.md)
- Configura [`jods-mcp`](https://github.com/clamstew/jods/tree/main/packages/mcp) para herramientas de agentes
