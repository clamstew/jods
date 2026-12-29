# Build an LLM Chat Portal

> Build a ChatGPT-style chat with a store, five small components, streamed replies and saving, in about 30 minutes

# 🧠 Build an LLM Chat Portal (~30 min)

Build a chat app like ChatGPT in TypeScript: several chats, answers that stream in word by word, and everything still there after a reload. The answers are made up on your machine, so you need no API key.

**The finished app:** [`examples/tutorials/llm-portal`](https://github.com/clamstew/jods/tree/main/examples/tutorials/llm-portal) · [Open in StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/llm-portal)

You will make one store for all the data, a stand-in for the AI, and five small components. The components only say what the page looks like. jods keeps it up to date.

This tutorial uses `jods/html` so the markup stays easy to read. Coding agents writing new apps should default to `jods/h` (smaller bundle), and keep interactive elements in `build()`. See [When to use which](https://jods.run/guides/web-components.md#when-to-use-which).

## 1. Set up

```bash
pnpm create vite@latest llm-portal --template vanilla-ts
cd llm-portal
pnpm add jods
pnpm dev
```

You will create these files in `src`:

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

Replace `index.html`:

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

Copy [`style.css`](https://github.com/clamstew/jods/blob/main/examples/tutorials/llm-portal/src/style.css) from the finished app, and delete the other files that Vite made in `src`.

## 2. All the data in one store

Create `src/stores/chat.ts`. It has four parts: the types, the stores, the values that follow from them, and the functions that change them.

In the [quickstart](https://jods.run/tutorials/quickstart.md), the buttons change the store directly. Here a change has several steps, such as streaming an answer, so each one is a function with a name.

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

- **`persist`** saves the store after each change and loads it when the page opens. `status` is a store of its own, because "an answer is on its way" is not true any more after a reload. More in [State Persistence](https://jods.run/state-persistence.md).
- **`computed`** values update by themselves. Read one by calling it: `activeThread()`.
- **To change data, just change it:** `target.content += chunk` is all it takes to show the next word.

## 3. A stand-in for the AI

Create `src/mock-llm.ts`. It gives back an answer one word at a time:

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

For a real model, replace `streamMockReply` with your own API. [Streaming](https://jods.run/streaming.md) shows how.

## 4. The two smallest components

These components read the shared chat store. When a component needs UI state of its own, such as open or a local draft, make it a class field with `state = store({ ... })`. A plain field like `open = false` is not reactive. For timers and cached nodes that should not re-render, use `_field` or `#field`. Coding agents writing new apps should prefer `jods/h` and keep controls in `build()`; this tutorial stays on `jods/html` so the markup is easy to follow.

A message. Create `src/components/message-bubble.ts`:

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

- `static props` lists what the component gets, with the value to start from. In TypeScript, `typeof MessageBubble.props` turns that same list into the types.
- `render()` returns the HTML. When the message grows, only its text on the page changes.

A chat in the sidebar. Create `src/components/thread-row.ts`:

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

The row reads `chat.activeThreadId` straight from the store, so it knows when it is the open one. Nobody has to tell it.

## 5. The sidebar and the text box

Create `src/components/thread-sidebar.ts`:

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

- `.thread=${thread}` hands the whole chat to the row. The dot means "pass this object", not text.
- `key` tells jods which row is which, so a row keeps its element when the list changes.

Create `src/components/chat-composer.ts`:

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

You can keep typing while an answer streams in. The text box keeps its focus and your text.

## 6. Put it together

Create `src/components/chat-app.ts`:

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

And `src/main.ts`:

```ts
// src/main.ts
import "./components/chat-app";
```

**Try it.** Send a message and watch the answer arrive. Start a second chat, search for the first, and reload the page: it is all still there.

## 7. One step further: undo

Add this to `src/stores/chat.ts`:

```ts
import { history } from "jods/history";

export const chatHistory = history(chat, { throttleMs: 300 });

// from a button:
// chatHistory.undo();
// chatHistory.redo();
```

The answer arrives in parts. `throttleMs: 300` turns them into a few steps instead of one per part. `status` is not in this history, so going back never brings back "Thinking...". More in [Time-Travel Debugging](https://jods.run/time-travel-debugging.md).

## 🔌 Local MCP server (`jods-mcp`) {#jods-mcp}

Coding agents can use the local stdio MCP server in [`packages/mcp`](https://github.com/clamstew/jods/tree/main/packages/mcp) (bin `jods-mcp`). It reads installed `jods` declarations and `dist/` files, and returns concise structured answers. It is a separate package, so it is never part of your app.

Build and run from this repository:

```bash
pnpm build
cd packages/mcp
pnpm install
pnpm build
node dist/index.js
```

Editor clients (Cursor, Claude Desktop, and others) can launch the built binary:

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

It is not on npm yet. Point the client at `packages/mcp/dist/index.js`.

| Tool | Purpose |
| --- | --- |
| `get_jods_api` | Exact TypeScript exports from `dist/*.d.ts` |
| `get_jods_example` | Short jods examples |
| `recommend_jods_pattern` | Role-based helper choice and bundle impact |
| `plan_jods_setup` | Setup questions, imports, gzip budget, starter snippet |
| `check_jods_usage` | Structured snippet findings |
| `estimate_bundle_size` | Unbundled `dist/` gzip estimates plus size-limit production figures |
| `compare_migration_size` | Before/after gzip + LOC, jods sizes, optional versioned production baseline |

Resource: `jods://llms.txt` returns the repo `llms.txt` when present (also published at https://jods.run/llms.txt).

See [`packages/mcp/README.md`](https://github.com/clamstew/jods/blob/main/packages/mcp/README.md) for full setup notes.

## Next steps

- Revisit the [Quickstart](https://jods.run/tutorials/quickstart.md)
- Dig into [Web Components](https://jods.run/guides/web-components.md), [API Reference](https://jods.run/api-reference.md), and [Streaming](https://jods.run/streaming.md)
- Compare entry sizes on [Bundle Size](https://jods.run/bundle-size.md)
- Wire up [`jods-mcp`](https://github.com/clamstew/jods/tree/main/packages/mcp) for agent tooling
