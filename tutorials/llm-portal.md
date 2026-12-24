# Build an LLM Chat Portal

> Build a ChatGPT-style portal with stores, static props, jods/list, mocked streaming, and persist in about 30 minutes

# 🧠 Build an LLM Chat Portal (~30 min)

Build a ChatGPT-style chat shell in TypeScript. Replies are mocked and streamed locally, so you need zero API keys.

**Runnable example:** [`examples/tutorials/llm-portal`](https://github.com/clamstew/jods/tree/main/examples/tutorials/llm-portal) · [Open in StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/llm-portal)

This tutorial teaches by building. It links out to reference pages instead of repeating their tables.

## 📋 You will learn

1. Domain store layout under `src/stores/`
2. App shell and composer with `jods/h`
3. Derived state with `computed()`
4. Child components with `static props`
5. Keyed lists with `jods/list`
6. Mocked streaming assistant replies
7. Auto-save with `jods/persist`
8. Optional undo/redo with `jods/history`

## 1. Setup and target file tree

```bash
pnpm create vite@latest llm-portal --template vanilla-ts
cd llm-portal
pnpm add jods
pnpm dev
```

Target tree:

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

Copy the finished CSS from [`examples/tutorials/llm-portal/src/style.css`](https://github.com/clamstew/jods/blob/main/examples/tutorials/llm-portal/src/style.css) so the shell looks good while you build. This tutorial stays on Light DOM with a standard stylesheet (no styling library). For Shadow DOM widgets and Vite `?inline` / `?url` patterns, see [Styling](https://jods.run/guides/web-components.md#styling).

**Checkpoint:** Vite serves a blank page that will host `<chat-app>`.

## 2. Domain store

👉 Create `src/stores/chat.ts` with threads, selection, filter, generating flag, and action functions.

Roadmap for this file:

1. Types for messages and threads
2. The `chat` store plus `persist`
3. Derived fields via standalone `export const x = computed(...)`
4. Action helpers (`createThread`, `selectThread`, `deleteThread`, `sendPrompt`)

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

List data lives in the domain store. Child rows get plain display props later.

**Checkpoint:** this module type-checks. Persistence is already wired through `persist(localStorage, chat)`. `denyList` keeps `generating` out of the saved data, so a reload in the middle of an answer does not leave the app waiting forever.

**Learn more:** [API Reference](https://jods.run/api-reference.md), [Complex State Patterns](https://jods.run/guides/complex-state-patterns.md), [State Persistence](https://jods.run/state-persistence.md)

## 3. Mocked streaming replies

👉 Create `src/mock-llm.ts`:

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

A real backend can replace `streamMockReply` with `jods/stream` over SSE or a `fetch` `ReadableStream`. See [Streaming](https://jods.run/streaming.md).

**Checkpoint:** importing `streamMockReply` and logging a few yielded tokens works in the browser console.

## 4. Child components with `static props`

Primitive `static props` become observed HTML attributes. Object, `null`, `undefined`, and function defaults stay JS-only. Props do not reflect back to attributes by default. Setting `el.content = "..."` updates the instance and schedules `render()`, but it does not call `setAttribute`.

### Array props: replace, do not mutate

```ts
// Avoid: mutates the shared default and skips update()
this.items.push(item);

// Prefer: immutable replace triggers update()
this.items = [...this.items, item];
```

For mutable collections or per-instance reactive state, prefer `store()` on the element or keep list data in `src/stores/chat.ts`. Each row gets plain display props.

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

You can also set primitives from HTML, for example `<message-bubble role="user" content="Hi">`. Those attributes are observed and parsed. JS property writes still do not reflect back to attributes by default.

**Checkpoint:** the child files define cleanly. Parents will pass props in the next steps.

**Learn more:** [Web Components guide](https://jods.run/guides/web-components.md)

## 5. App shell, sidebar, and composer

Wire the composer, sidebar list, and shell. Each file below is one `JodsElement` class.

### `chat-composer`

Draft input and send button. Read `chat.draft` / `chat.generating` in `render()`.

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

Search filter plus keyed `thread-row` list via `jods/list`.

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

Shell layout: sidebar, header stats, keyed message feed, and composer.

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

Import the shell so custom elements register.

👉 `src/main.ts`:

```ts
// src/main.ts
import "./components/chat-app";
```

**Checkpoint:** create a chat, send a prompt, and watch the assistant message stream token by token. Reload the page and confirm threads come back from `localStorage`.

**Learn more:** [Web Components guide](https://jods.run/guides/web-components.md), [State Persistence](https://jods.run/state-persistence.md), [Storage Adapters](https://jods.run/storage-adapters.md)

## 6. Why `jods/list` matters here

`reconcileList(parent, items, keyOf, render)` reuses row nodes across insert, reorder, and delete. That keeps message DOM identity (and anything focused inside a row) intact while tokens stream into the active assistant bubble.

Without keyed reconcile, a full rebuild can steal focus and remount every bubble on each chunk.

**Learn more:** [Lists and inputs](https://jods.run/guides/web-components.md#lists-and-inputs)

## 7. Optional stretch goal: undo/redo with `jods/history`

Add this beside the store if you want undo and redo for prompt or thread edits:

```ts
// optional addition in src/stores/chat.ts
import { history } from "jods/history";

export const chatHistory = history(chat, { throttleMs: 300 });

// later, from toolbar buttons:
// chatHistory.back();
// chatHistory.forward();
```

`throttleMs: 300` coalesces rapid keystrokes into one trailing history entry per window.

**Learn more:** [Time-Travel Debugging](https://jods.run/time-travel-debugging.md)

## 8. Markup choices

This portal leads with `jods/h` so the shell stays small. All three paths work; pick by tradeoff:

1. `jods/h` - used here (the smallest markup helper). Create the elements once in `build(root)` and change them in `render()`, as every component in this tutorial does. `render()` can also return a new `h(...)` tree, but then the component's elements are replaced on every update: an input or a button in it loses the focus, and typed text is lost. Return a tree only when the component has nothing to keep.
2. `jods/html` - familiar Lit-style tagged templates when you prefer HTML in `render()`
3. Plain `jods/element` - manual DOM bindings, no markup helper

Quickstart, the Web Components guide, and the README lead with `jods/html` for humans. Exact sizes: [When to use which](https://jods.run/guides/web-components.md#when-to-use-which) and [Bundle Size](https://jods.run/bundle-size.md).

`jods/list` is a list helper, not a markup helper. It does not change that order.

Tiny `message-bubble` comparison:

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

**Learn more:** [Bundle Size](https://jods.run/bundle-size.md), [Web Components guide](https://jods.run/guides/web-components.md)

## 9. Jods idioms

High-signal rules. Safe to quote in `llms.txt` / `llms-full.txt`.

- Put shared state in `src/stores/`. Put each `JodsElement` class in its own file under `src/components/`.
- Read jods stores in `render()`. `JodsElement` auto-tracks those reads and repaints on change. Explicit `store = myStore` / `stores` remain supported.
- With `jods/h`, create the elements in `build(root)` and change them in `render()`, which returns nothing. If `render()` returns `h(...)` or a `Node[]`, the component's content is replaced on every update, so inputs and buttons lose the focus. To return markup from `render()`, use `jods/html`: it changes only what is different.
- Build DOM once in `build(root)`. Update in `render()`.
- Prefer `MyEl.define(tag)` after the class body. Full `define` order notes: [Shared idioms](https://jods.run/guides/web-components-reference.md#shared-idioms).
- This tutorial prefers `jods/h`. Use `jods/html` when you want tagged HTML. Plain `jods/element` is fine for tiny nodes. Sizes: [When to use which](https://jods.run/guides/web-components.md#when-to-use-which).
- Primitive `static props` are observed attributes. Props do not reflect back to attributes by default.
- Replace arrays and objects passed through `static props`. Do not mutate them in place.
- Use `store()` for mutable collections and per-instance state.
- Use `reconcileList` from `jods/list` when rows contain inputs or must keep focus.
- Add `jods/persist` (**4.50 kB**) for auto-save, `jods/persist/local` when you only need `localStorage`, or `jods/persist/indexeddb` for lean IndexedDB persistence. Add `jods/history` (**3.36 kB**) for undo and redo.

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
| `get_jods_example` | Short jods 4 examples |
| `recommend_jods_pattern` | Role-based helper choice and bundle impact |
| `plan_jods_setup` | Setup questions, imports, gzip budget, starter snippet |
| `check_jods_usage` | Structured snippet findings |
| `estimate_bundle_size` | Unbundled `dist/` gzip estimates plus size-limit production figures |
| `compare_migration_size` | Before/after gzip + LOC, jods sizes, optional versioned production baseline |

Resource: `jods://llms.txt` returns the repo `llms.txt` when present (also published at https://jods.run/llms.txt).

This tutorial uses `jods/h` to stay small. For your own app, start with `jods/html`: it keeps the focus when the page updates.

See [`packages/mcp/README.md`](https://github.com/clamstew/jods/blob/main/packages/mcp/README.md) for full setup notes.

## Next steps

- Revisit the [Quickstart](https://jods.run/tutorials/quickstart.md)
- Dig into [Web Components](https://jods.run/guides/web-components.md), [API Reference](https://jods.run/api-reference.md), and [Streaming](https://jods.run/streaming.md)
- Compare entry sizes on [Bundle Size](https://jods.run/bundle-size.md)
- Wire up [`jods-mcp`](https://github.com/clamstew/jods/tree/main/packages/mcp) for agent tooling
