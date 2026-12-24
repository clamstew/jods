# Construye un portal de chat LLM

> Construye un portal al estilo ChatGPT con stores, static props, jods/list, streaming simulado y persist en unos 30 minutos

# 🧠 Construye un portal de chat LLM (~30 min)

Construye un shell de chat al estilo ChatGPT en TypeScript. Las respuestas se simulan y se transmiten en local, así que no necesitas claves de API.

**Ejemplo ejecutable:** [`examples/tutorials/llm-portal`](https://github.com/clamstew/jods/tree/main/examples/tutorials/llm-portal) · [Abrir en StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/llm-portal)

Este tutorial enseña construyendo. Enlaza a páginas de referencia en lugar de repetir sus tablas.

## 📋 Aprenderás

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

Copia el CSS terminado desde [`examples/tutorials/llm-portal/src/style.css`](https://github.com/clamstew/jods/blob/main/examples/tutorials/llm-portal/src/style.css) para que el shell se vea bien mientras construyes. Este tutorial se queda en Light DOM con una hoja de estilos estándar (sin librería de estilos). Para widgets con Shadow DOM y patrones Vite `?inline` / `?url`, consulta [Estilos](https://jods.run/es/guides/web-components.md#styling).

**Punto de control:** Vite sirve una página en blanco que alojará `<chat-app>`.

## 2. Store de dominio

👉 Crea `src/stores/chat.ts` con hilos, selección, filtro, bandera de generación y funciones de acción.

Hoja de ruta de este archivo:

1. Tipos para mensajes e hilos
2. El store `chat` más `persist`
3. Campos derivados vía `export const x = computed(...)` independiente
4. Ayudantes de acción (`createThread`, `selectThread`, `deleteThread`, `sendPrompt`)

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

persist(localStorage, chat, {
  key: "jods-llm-portal",
  denyList: ["generating"],
});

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

  thread.messages.push(userMessage, assistantMessage);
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

Los datos de lista viven en el store de dominio. Las filas hijas reciben props de presentación planas más adelante.

**Punto de control:** este módulo pasa el type-check. La persistencia ya está cableada con `persist(localStorage, chat)`. `denyList` deja `generating` fuera de los datos guardados, así que recargar en mitad de una respuesta no deja la app esperando para siempre.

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

Un backend real puede sustituir `streamMockReply` por `jods/stream` sobre SSE o un `ReadableStream` de `fetch`. Consulta [Streaming](https://jods.run/es/streaming.md).

**Punto de control:** importar `streamMockReply` y registrar algunos tokens emitidos funciona en la consola del navegador.

## 4. Componentes hijos con `static props`

Las `static props` primitivas se convierten en atributos HTML observados. Los valores por defecto de tipo objeto, `null`, `undefined` y función se quedan solo en JS. Las props no se reflejan de vuelta a atributos por defecto. Asignar `el.content = "..."` actualiza la instancia y programa `render()`, pero no llama a `setAttribute`.

### Props de array: reemplaza, no mutes

```ts
// Avoid: mutates the shared default and skips update()
this.items.push(item);

// Prefer: immutable replace triggers update()
this.items = [...this.items, item];
```

Para colecciones mutables o estado reactivo por instancia, prefiere `store()` en el elemento o mantén los datos de lista en `src/stores/chat.ts`. Cada fila recibe props de presentación planas.

### `message-bubble`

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

### `thread-row`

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
  };

  declare threadId: string;
  declare title: string;
  declare active: boolean;
  declare messageCount: number;

  declare titleEl: HTMLElement;
  declare metaEl: HTMLElement;

  build(root: ParentNode) {
    this.titleEl = h("strong", { class: "thread-title" });
    this.metaEl = h("span", { class: "thread-meta" });

    const open = h(
      "button",
      {
        type: "button",
        class: "thread-open",
        onclick: () => selectThread(this.threadId),
      },
      this.titleEl,
      this.metaEl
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
  }
}

ThreadRow.define("thread-row");
```

También puedes fijar primitivas desde HTML, por ejemplo `<message-bubble role="user" content="Hi">`. Esos atributos se observan y se parsean. Las escrituras de propiedades JS siguen sin reflejarse de vuelta a atributos por defecto.

**Punto de control:** los archivos hijos se definen limpiamente. Los padres pasarán props en los siguientes pasos.

**Más información:** [Guía de Web Components](https://jods.run/es/guides/web-components.md)

## 5. Shell de la app, barra lateral y compositor

Cablea el compositor, la lista de la barra lateral y el shell. Cada archivo de abajo es una clase `JodsElement`.

### `chat-composer`

Input de borrador y botón de envío. Lee `chat.draft` / `chat.generating` en `render()`.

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
    });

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
    );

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
    this.sendBtn.disabled = chat.generating || !chat.draft.trim();
    this.sendBtn.textContent = chat.generating ? "Thinking..." : "Send";
  }
}

ChatComposer.define("chat-composer");
```

### `thread-sidebar`

Filtro de búsqueda más lista con clave de `thread-row` vía `jods/list`.

👉 `src/components/thread-sidebar.ts`:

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
        };
        const row = (node ?? h("thread-row")) as RowEl;
        row.threadId = thread.id;
        row.title = thread.title;
        row.active = thread.id === chat.activeThreadId;
        row.messageCount = thread.messages.length;
        return row;
      }
    );
  }
}

ThreadSidebar.define("thread-sidebar");
```

### `chat-app`

Layout del shell: barra lateral, estadísticas del encabezado, feed de mensajes con clave y compositor.

👉 `src/components/chat-app.ts`:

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

### `main.ts`

Importa el shell para que se registren los custom elements.

👉 `src/main.ts`:

```ts
// src/main.ts
import "./components/chat-app";
```

**Punto de control:** crea un chat, envía un prompt y observa cómo el mensaje del asistente llega token a token. Recarga la página y confirma que los hilos vuelven desde `localStorage`.

**Más información:** [Guía de Web Components](https://jods.run/es/guides/web-components.md), [Persistencia de estado](https://jods.run/es/state-persistence.md), [Adaptadores de almacenamiento](https://jods.run/es/storage-adapters.md)

## 6. Por qué importa `jods/list` aquí

`reconcileList(parent, items, keyOf, render)` reutiliza nodos de fila ante inserción, reordenación y borrado. Así se mantiene la identidad DOM de los mensajes (y lo que tenga el foco dentro de una fila) mientras los tokens entran en la burbuja activa del asistente.

Sin reconcile con clave, un rebuild completo puede robar el foco y remontar cada burbuja en cada chunk.

**Más información:** [Listas e inputs](https://jods.run/es/guides/web-components.md#lists-and-inputs)

## 7. Objetivo opcional: undo/redo con `jods/history`

Añade esto junto al store si quieres undo y redo para ediciones de prompt o de hilos:

```ts
// optional addition in src/stores/chat.ts
import { history } from "jods/history";

export const chatHistory = history(chat, { throttleMs: 300 });

// later, from toolbar buttons:
// chatHistory.back();
// chatHistory.forward();
```

`throttleMs: 300` fusiona pulsaciones rápidas en una entrada de historial trailing por ventana.

**Más información:** [Depuración con viaje en el tiempo](https://jods.run/es/time-travel-debugging.md)

## 8. Opciones de markup

Este portal lidera con `jods/h` para que el shell se quede pequeño. Las tres rutas funcionan; elige según el compromiso:

1. `jods/h` - el que se usa aquí (el ayudante de markup más pequeño). Crea los elementos una vez en `build(root)` y cámbialos en `render()`, como hacen todos los componentes de este tutorial. `render()` también puede devolver un árbol `h(...)` nuevo, pero entonces los elementos del componente se reemplazan en cada actualización: un input o un botón pierde el foco, y el texto escrito se pierde. Devuelve un árbol solo cuando el componente no tiene nada que conservar.
2. `jods/html` - plantillas etiquetadas familiares al estilo Lit cuando prefieres HTML en `render()`
3. `jods/element` plano - enlaces DOM manuales, sin ayudante de markup

El inicio rápido, la guía de Web Components y el README lideran con `jods/html` para humanos. Tamaños exactos: [Cuándo usar cuál](https://jods.run/es/guides/web-components.md#when-to-use-which) y [Tamaño del bundle](https://jods.run/es/bundle-size.md).

`jods/list` es un ayudante de listas, no de markup. No cambia ese orden.

Comparación breve de `message-bubble`:

```ts
// jods/h: a returned tree is replaced on every update
render() {
  return h(
    "article",
    { class: "bubble", "data-role": this.role },
    h("span", { class: "bubble-role" }, this.role),
    h(
      "div",
      { class: "bubble-body" },
      this.content || (this.role === "assistant" ? "..." : "")
    )
  );
}
```

```ts
// jods/html (tagged HTML in render)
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

## 9. Convenciones de jods

Reglas de alto valor. Seguras para citar en `llms.txt` / `llms-full.txt`.

- Pon el estado compartido en `src/stores/`. Pon cada clase `JodsElement` en su propio archivo bajo `src/components/`.
- Lee stores de jods en `render()`. `JodsElement` hace auto-seguimiento de esas lecturas y vuelve a pintar al cambiar. Las declaraciones explícitas `store = myStore` / `stores` siguen admitidas.
- Con `jods/h`, crea los elementos en `build(root)` y cámbialos en `render()`, que no devuelve nada. Si `render()` devuelve `h(...)` o un `Node[]`, el contenido del componente se reemplaza en cada actualización, y los inputs y botones pierden el foco. Para devolver markup desde `render()`, usa `jods/html`: solo cambia lo que es distinto.
- Construye el DOM una vez en `build(root)`. Actualiza en `render()`.
- Prefiere `MyEl.define(tag)` después del cuerpo de la clase. Notas completas sobre el orden de `define`: [Convenciones compartidas](https://jods.run/es/guides/web-components-reference.md#shared-idioms).
- Este tutorial prefiere `jods/h`. Usa `jods/html` cuando quieras HTML etiquetado. `jods/element` plano vale para nodos pequeños. Tamaños: [Cuándo usar cuál](https://jods.run/es/guides/web-components.md#when-to-use-which).
- Las `static props` primitivas son atributos observados. Las props no se reflejan de vuelta a atributos por defecto.
- Reemplaza arrays y objetos pasados por `static props`. No los mutes in situ.
- Usa `store()` para colecciones mutables y estado por instancia.
- Usa `reconcileList` de `jods/list` cuando las filas contienen inputs o deben conservar el foco.
- Añade `jods/persist` (**4.50 kB**) para autoguardado, `jods/persist/local` cuando solo necesitas `localStorage`, o `jods/persist/indexeddb` para persistencia IndexedDB ligera. Añade `jods/history` (**3.36 kB**) para undo y redo.

## 🔌 Servidor MCP local (`jods-mcp`) {#jods-mcp}

Los agentes de código pueden usar el servidor MCP stdio local en [`packages/mcp`](https://github.com/clamstew/jods/tree/main/packages/mcp) (bin `jods-mcp`). Lee las declaraciones instaladas de `jods` y los archivos de `dist/` y devuelve respuestas estructuradas concisas. Es un paquete aparte, así que nunca forma parte de tu app.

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

Todavía no está en npm. Apunta el cliente a `packages/mcp/dist/index.js`.

| Herramienta | Propósito |
| --- | --- |
| `get_jods_api` | Exportaciones TypeScript exactas desde `dist/*.d.ts` |
| `get_jods_example` | Ejemplos cortos de jods 4 |
| `recommend_jods_pattern` | Elección de ayudante según el rol e impacto en el bundle |
| `plan_jods_setup` | Preguntas de configuración, imports, presupuesto gzip, snippet de inicio |
| `check_jods_usage` | Hallazgos estructurados en snippets |
| `estimate_bundle_size` | Estimaciones gzip de `dist/` sin bundlear más cifras de producción de size-limit |
| `compare_migration_size` | Antes/después de gzip + LOC, tamaños jods, baseline de producción versionada opcional |

Recurso: `jods://llms.txt` devuelve el `llms.txt` del repositorio cuando está presente (también publicado en https://jods.run/llms.txt).

Este tutorial usa `jods/h` para ocupar poco. En tu aplicación, empieza con `jods/html`: conserva el foco cuando la página se actualiza.

Consulta [`packages/mcp/README.md`](https://github.com/clamstew/jods/blob/main/packages/mcp/README.md) para notas completas de configuración.

## Siguientes pasos

- Revisa el [Inicio rápido](https://jods.run/es/tutorials/quickstart.md)
- Profundiza en [Web Components](https://jods.run/es/guides/web-components.md), [Referencia de la API](https://jods.run/es/api-reference.md) y [Streaming](https://jods.run/es/streaming.md)
- Compara tamaños de entrada en [Tamaño del bundle](https://jods.run/es/bundle-size.md)
- Conecta [`jods-mcp`](https://github.com/clamstew/jods/tree/main/packages/mcp) para tooling de agentes
