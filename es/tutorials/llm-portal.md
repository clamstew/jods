# Construye un portal de chat LLM

> Construye un chat al estilo ChatGPT con un store, cinco componentes pequeños, respuestas en streaming y guardado, en unos 30 minutos

# 🧠 Construye un portal de chat LLM (~30 min)

Construye en TypeScript una aplicación de chat como ChatGPT: varios chats, respuestas que llegan palabra por palabra, y todo sigue ahí al recargar. Las respuestas se inventan en tu equipo, así que no necesitas ninguna clave de API.

**La aplicación terminada:** [`examples/tutorials/llm-portal`](https://github.com/clamstew/jods/tree/main/examples/tutorials/llm-portal) · [Abrir en StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/llm-portal)

Harás un store para todos los datos, un sustituto de la IA y cinco componentes pequeños. Los componentes solo dicen cómo es la página. jods la mantiene al día.

Este tutorial usa `jods/html` para que el marcado se lea con facilidad. Los agentes de código que escriban apps nuevas deberían usar `jods/h` por defecto (paquete más pequeño) y dejar los elementos interactivos en `build()`. Consulta [Cuándo usar cuál](https://jods.run/es/guides/web-components.md#when-to-use-which).

## 1. Preparación

```bash
pnpm create vite@latest llm-portal --template vanilla-ts
cd llm-portal
pnpm add jods
pnpm dev
```

Crearás estos archivos en `src`:

```text
src/
├── main.ts
├── style.css
├── mock-llm.ts
├── stores/
│   └── chat.ts
└── components/
    ├── message-bubble.ts
    ├── thread-row.ts
    ├── thread-sidebar.ts
    ├── chat-composer.ts
    └── chat-app.ts
```

Reemplaza `index.html`:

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

Copia [`style.css`](https://github.com/clamstew/jods/blob/main/examples/tutorials/llm-portal/src/style.css) de la aplicación terminada y borra los demás archivos que Vite creó en `src`.

## 2. Todos los datos en un store

Crea `src/stores/chat.ts`. Tiene cuatro partes: los tipos, los stores, los valores que se deducen de ellos y las funciones que los cambian.

En el [inicio rápido](https://jods.run/es/tutorials/quickstart.md), los botones cambian el store directamente. Aquí un cambio tiene varios pasos, como recibir una respuesta poco a poco, así que cada uno es una función con nombre.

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
  draft: "",
  nextId: 1,
});

persist(localStorage, chat, { key: "jods-llm-portal" });

// Only true right now, so it is not saved with the chats
export const status = store({ generating: false });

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
  if (status.generating) return;
  const thread: ChatThread = {
    id: uid("thread"),
    title,
    createdAt: Date.now(),
    messages: [],
  };
  chat.threads = [thread, ...chat.threads];
  chat.activeThreadId = thread.id;
  chat.filter = "";
  chat.draft = "";
  return thread;
}

export function selectThread(threadId: string) {
  if (status.generating) return;
  chat.activeThreadId = threadId;
  chat.draft = "";
}

export function deleteThread(threadId: string) {
  if (status.generating) return;
  chat.threads = chat.threads.filter((thread) => thread.id !== threadId);
  if (chat.activeThreadId === threadId) {
    chat.activeThreadId = chat.threads[0]?.id ?? "";
  }
}

export async function sendPrompt(prompt: string) {
  const text = prompt.trim();
  if (!text || status.generating) return;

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
  status.generating = true;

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
    status.generating = false;
  }
}
```

- **`persist`** guarda el store después de cada cambio y lo carga al abrir la página. `status` es un store aparte, porque «hay una respuesta en camino» deja de ser cierto al recargar. Más en [Persistencia de estado](https://jods.run/es/state-persistence.md).
- **Los valores `computed`** se actualizan solos. Para leer uno, llámalo: `activeThread()`.
- **Para cambiar datos, cámbialos:** basta con `target.content += chunk` para mostrar la siguiente palabra.

## 3. Un sustituto de la IA

Crea `src/mock-llm.ts`. Devuelve una respuesta palabra por palabra:

```ts
// src/mock-llm.ts

const REPLIES = [
  "Jods keeps shared state in a store and lets Web Components paint from it.",
  "Write render(). Only what changed on the page is touched.",
  "Give each row a key, and it keeps its element and its focus.",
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

Para usar un modelo real, reemplaza `streamMockReply` por tu propia API. [Streaming](https://jods.run/es/streaming.md) explica cómo.

## 4. Los dos componentes más pequeños

Estos componentes leen el store compartido del chat. Cuando un componente necesita estado de UI propio, como abierto o un borrador local, hazlo un campo de clase con `state = store({ ... })`. Un campo normal como `open = false` no es reactivo. Para temporizadores y nodos en caché que no deben volver a renderizar, usa `_field` o `#field`. Los agentes de código que escriben apps nuevas deberían preferir `jods/h` y dejar los controles en `build()`; este tutorial se queda en `jods/html` para que el markup sea fácil de seguir.

Un mensaje. Crea `src/components/message-bubble.ts`:

```ts
// src/components/message-bubble.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { status, type ChatMessage } from "../stores/chat";

class MessageBubble extends JodsElement {
  static props = { message: null as ChatMessage | null };

  render({ message }: typeof MessageBubble.props) {
    if (!message) return null;
    const text = message.content || (status.generating ? "..." : "No answer");
    return html`
      <article class="bubble" data-role=${message.role}>
        <span class="bubble-role">${message.role}</span>
        <div class="bubble-body">${text}</div>
      </article>
    `;
  }
}

MessageBubble.define("message-bubble");
```

- `static props` enumera lo que recibe el componente, con su valor inicial. En TypeScript, `typeof MessageBubble.props` convierte esa misma lista en los tipos.
- `render()` devuelve el HTML. Cuando el mensaje crece, en la página solo cambia su texto.

Un chat en la barra lateral. Crea `src/components/thread-row.ts`:

```ts
// src/components/thread-row.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { chat, deleteThread, selectThread, status, type ChatThread } from "../stores/chat";

class ThreadRow extends JodsElement {
  static props = { thread: null as ChatThread | null };

  render({ thread }: typeof ThreadRow.props) {
    if (!thread) return null;
    const { id, title, messages } = thread;
    return html`
      <div class=${id === chat.activeThreadId ? "thread-row is-active" : "thread-row"}>
        <button
          class="thread-open"
          ?disabled=${status.generating}
          @click=${() => selectThread(id)}
        >
          <strong class="thread-title">${title}</strong>
          <span class="thread-meta">${messages.length} messages</span>
        </button>
        <button
          class="thread-delete"
          ?disabled=${status.generating}
          @click=${() => deleteThread(id)}
        >
          Delete
        </button>
      </div>
    `;
  }
}

ThreadRow.define("thread-row");
```

La fila lee `chat.activeThreadId` directamente del store, así que sabe cuándo es la que está abierta. Nadie tiene que decírselo.

## 5. La barra lateral y el cuadro de texto

Crea `src/components/thread-sidebar.ts`:

```ts
// src/components/thread-sidebar.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { chat, createThread, filteredThreads, status } from "../stores/chat";
import "./thread-row";

class ThreadSidebar extends JodsElement {
  render() {
    return html`
      <aside class="sidebar">
        <div class="sidebar-toolbar">
          <button
            class="new-thread"
            ?disabled=${status.generating}
            @click=${() => createThread()}
          >
            New chat
          </button>
          <input
            type="search"
            class="sidebar-filter"
            placeholder="Search threads"
            .value=${chat.filter}
            @input=${(event) => (chat.filter = event.target.value)}
          />
        </div>
        <div class="thread-list">
          ${filteredThreads().map(
            (thread) => html`<thread-row key=${thread.id} .thread=${thread}></thread-row>`
          )}
        </div>
      </aside>
    `;
  }
}

ThreadSidebar.define("thread-sidebar");
```

- `.thread=${thread}` entrega el chat completo a la fila. El punto significa «pasa este objeto», no texto.
- `key` le dice a jods qué fila es cuál, así que una fila conserva su elemento cuando la lista cambia.

Crea `src/components/chat-composer.ts`:

```ts
// src/components/chat-composer.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { chat, sendPrompt, status } from "../stores/chat";

class ChatComposer extends JodsElement {
  render() {
    return html`
      <form class="composer" @submit=${() => sendPrompt(chat.draft)}>
        <textarea
          class="composer-input"
          rows="3"
          placeholder="Ask the mock assistant..."
          .value=${chat.draft}
          @input=${(event) => (chat.draft = event.target.value)}
          @keydown=${(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
            event.preventDefault();
            sendPrompt(chat.draft);
          }}
        ></textarea>
        <button class="composer-send" ?disabled=${status.generating || !chat.draft.trim()}>
          ${status.generating ? "Thinking..." : "Send"}
        </button>
      </form>
    `;
  }
}

ChatComposer.define("chat-composer");
```

Puedes seguir escribiendo mientras llega una respuesta. El cuadro de texto conserva el foco y lo que has escrito.

## 6. Júntalo todo

Crea `src/components/chat-app.ts`:

```ts
// src/components/chat-app.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { activeThread, estimatedTokens, messageCount } from "../stores/chat";
import "./thread-sidebar";
import "./message-bubble";
import "./chat-composer";

class ChatApp extends JodsElement {
  render() {
    const thread = activeThread();
    return html`
      <div class="app-shell">
        <thread-sidebar></thread-sidebar>
        <section class="chat-pane">
          <header class="chat-header">
            <h1 class="chat-title">${thread?.title ?? "LLM Portal"}</h1>
            <p class="chat-stats">
              ${thread
                ? `${messageCount()} messages · ~${estimatedTokens()} tokens`
                : "No active thread"}
            </p>
          </header>
          <div class="message-feed">
            <div class="messages">
              ${thread
                ? thread.messages.map(
                    (message) =>
                      html`<message-bubble key=${message.id} .message=${message}></message-bubble>`
                  )
                : html`<p class="empty-state">Send a prompt. Replies are mocked locally.</p>`}
            </div>
          </div>
          <chat-composer></chat-composer>
        </section>
      </div>
    `;
  }
}

ChatApp.define("chat-app");
```

Y `src/main.ts`:

```ts
// src/main.ts
import "./components/chat-app";
```

**Pruébalo.** Envía un mensaje y mira cómo llega la respuesta. Empieza un segundo chat, busca el primero y recarga la página: todo sigue ahí.

## 7. Un paso más: deshacer

Añade esto a `src/stores/chat.ts`:

```ts
import { history } from "jods/history";

export const chatHistory = history(chat, { throttleMs: 300 });

// desde un botón:
// chatHistory.undo();
// chatHistory.redo();
```

La respuesta llega por partes. `throttleMs: 300` las convierte en unos pocos pasos, en vez de uno por parte. `status` no está en este historial, así que retroceder nunca hace volver «Thinking...». Más en [Depuración con viaje en el tiempo](https://jods.run/es/time-travel-debugging.md).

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
| `get_jods_example` | Ejemplos cortos de jods |
| `recommend_jods_pattern` | Elección de ayudante según el rol e impacto en el bundle |
| `plan_jods_setup` | Preguntas de configuración, imports, presupuesto gzip, snippet de inicio |
| `check_jods_usage` | Hallazgos estructurados en snippets |
| `estimate_bundle_size` | Estimaciones gzip de `dist/` sin bundlear más cifras de producción de size-limit |
| `compare_migration_size` | Antes/después de gzip + LOC, tamaños jods, baseline de producción versionada opcional |

Recurso: `jods://llms.txt` devuelve el `llms.txt` del repositorio cuando está presente (también publicado en https://jods.run/llms.txt).

Consulta [`packages/mcp/README.md`](https://github.com/clamstew/jods/blob/main/packages/mcp/README.md) para notas completas de configuración.

## Siguientes pasos

- Revisa el [Inicio rápido](https://jods.run/es/tutorials/quickstart.md)
- Profundiza en [Web Components](https://jods.run/es/guides/web-components.md), [Referencia de la API](https://jods.run/es/api-reference.md) y [Streaming](https://jods.run/es/streaming.md)
- Compara tamaños de entrada en [Tamaño del bundle](https://jods.run/es/bundle-size.md)
- Conecta [`jods-mcp`](https://github.com/clamstew/jods/tree/main/packages/mcp) para tooling de agentes
