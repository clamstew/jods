# Construire un portail de chat LLM

> Construisez un portail façon ChatGPT avec stores, static props, jods/list, streaming simulé et persist en environ 30 minutes

# 🧠 Construire un portail de chat LLM (~30 min)

Construisez une coque de chat façon ChatGPT en TypeScript. Les réponses sont simulées et streamées en local, donc aucune clé d'API n'est nécessaire.

**Exemple exécutable :** [`examples/tutorials/llm-portal`](https://github.com/clamstew/jods/tree/main/examples/tutorials/llm-portal) · [Ouvrir dans StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/llm-portal)

Ce tutoriel enseigne en construisant. Il renvoie vers des pages de référence au lieu de répéter leurs tableaux.

## 📋 Ce que vous apprendrez

1. Organisation du store de domaine sous `src/stores/`
2. Coque de l'app et compositeur avec `jods/h`
3. État dérivé avec `computed()`
4. Composants enfants avec `static props`
5. Listes à clé avec `jods/list`
6. Réponses de l'assistant en streaming simulé
7. Sauvegarde automatique avec `jods/persist`
8. Undo/redo optionnel avec `jods/history`

## 1. Configuration et arborescence cible

```bash
pnpm create vite@latest llm-portal --template vanilla-ts
cd llm-portal
pnpm add jods
pnpm dev
```

Arborescence cible :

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

`index.html` :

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

Copiez le CSS final depuis [`examples/tutorials/llm-portal/src/style.css`](https://github.com/clamstew/jods/blob/main/examples/tutorials/llm-portal/src/style.css) pour que la coque soit agréable pendant que vous construisez. Ce tutoriel reste en Light DOM avec une feuille de style standard (**0 B** de runtime de styles). Pour les widgets Shadow DOM et les motifs Vite `?inline` / `?url`, voir [Styles](https://jods.run/fr/guides/web-components.md#styling).

**Point de contrôle :** Vite sert une page vide qui accueillera `<chat-app>`.

## 2. Store de domaine

👉 Créez `src/stores/chat.ts` avec les fils, la sélection, le filtre, le drapeau de génération et les fonctions d'action.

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

Les données de liste vivent dans le store de domaine. Les lignes enfants recevront plus tard des props d'affichage simples.

**Point de contrôle :** ce module passe le type-check. La persistance est déjà branchée via `persist(localStorage, chat)`.

**En savoir plus :** [Référence de l'API](https://jods.run/fr/api-reference.md), [Motifs d'état complexe](https://jods.run/fr/guides/complex-state-patterns.md), [Persistance d'état](https://jods.run/fr/state-persistence.md)

## 3. Réponses en streaming simulé

👉 Créez `src/mock-llm.ts` :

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

Un vrai backend peut remplacer `streamMockReply` par `jods/stream` sur SSE ou un `ReadableStream` de `fetch`. Voir [Streaming](https://jods.run/fr/streaming.md).

**Point de contrôle :** importer `streamMockReply` et journaliser quelques tokens émis fonctionne dans la console du navigateur.

## 4. Composants enfants avec `static props`

Les `static props` primitives deviennent des attributs HTML observés. Les valeurs par défaut objet, `null`, `undefined` et fonction restent en JS seulement. Par défaut, les props ne se reflètent pas vers les attributs. Assigner `el.content = "..."` met à jour l'instance et planifie `render()`, mais n'appelle pas `setAttribute`.

### À faire / À éviter

```ts
// Not that: mutates the shared default and skips update()
this.tags.push(tag);

// Do this: immutable replace triggers update()
this.tags = [...this.tags, tag];
```

Pour des collections mutables ou un état réactif par instance, utilisez un store :

```ts
state = store({ tags: [] as string[] });
```

Règle empirique : les données de liste restent dans `src/stores/chat.ts`. Chaque ligne reçoit des props d'affichage simples.

👉 `src/components/message-bubble.ts` :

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

👉 `src/components/thread-row.ts` :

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

Vous pouvez aussi fixer des primitives depuis le HTML, par exemple `<message-bubble role="user" content="Hi">`. Ces attributs sont observés et analysés. Les écritures de propriétés en JS ne se reflètent toujours pas vers les attributs par défaut.

**Point de contrôle :** les fichiers enfants se définissent correctement. Les parents passeront les props aux étapes suivantes.

**En savoir plus :** [Guide Web Components](https://jods.run/fr/guides/web-components.md)

## 5. Coque de l'app, barre latérale et compositeur

👉 `src/components/chat-composer.ts` :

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

👉 `src/components/thread-sidebar.ts` utilise `jods/list` pour des lignes à clé :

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

👉 `src/components/chat-app.ts` est la coque et le flux de messages :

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

👉 `src/main.ts` :

```ts
// src/main.ts
import "./components/chat-app";
```

**Point de contrôle :** créez un chat, envoyez un prompt et regardez le message de l'assistant streame token par token. Rechargez la page et confirmez que les fils reviennent depuis `localStorage`.

**En savoir plus :** [Guide Web Components](https://jods.run/fr/guides/web-components.md), [Persistance d'état](https://jods.run/fr/state-persistence.md), [Adaptateurs de stockage](https://jods.run/fr/storage-adapters.md)

## 6. Pourquoi `jods/list` compte ici

`reconcileList(parent, items, keyOf, render)` réutilise les nœuds de ligne lors des insertions, réordonnancements et suppressions. Cela conserve le focus du compositeur et l'identité DOM des messages pendant que les tokens arrivent dans la bulle active de l'assistant.

Sans reconcile à clé, une reconstruction complète peut voler le focus et remonter chaque bulle à chaque chunk.

**En savoir plus :** [Listes et inputs](https://jods.run/fr/guides/web-components.md#lists-and-inputs)

## 7. Objectif bonus optionnel : undo/redo avec `jods/history`

Ajoutez ceci à côté du store si vous voulez undo et redo pour les éditions de prompt ou de fils :

```ts
// optional addition in src/stores/chat.ts
import { history } from "jods/history";

export const chatHistory = history(chat, { throttleMs: 300 });

// later, from toolbar buttons:
// chatHistory.back();
// chatHistory.forward();
```

`throttleMs: 300` regroupe les frappes rapides en une seule entrée d'historique en fin de fenêtre.

**En savoir plus :** [Débogage avec voyage dans le temps](https://jods.run/fr/time-travel-debugging.md)

## 8. Choix de markup

Ce tutoriel est orienté agents. Préférez le défaut le plus petit et efficace, puis montrez l'alternative lisible pour les humains.

Ordre recommandé pour les agents de code IA :

1. `jods/h` (**401 B** gzip standalone, **1.91 kB** avec `jods/element`) - défaut recommandé ici (aide de markup la plus petite)
2. `jods/html` (**2.93 kB** gzip standalone, **4.40 kB** avec `jods/element`, **0 B** s'il n'est pas utilisé) - quand un humain préfère du HTML étiqueté familier style Lit
3. `jods/element` brut (**1.71 kB** gzip) - liaisons DOM manuelles, sans aide de markup

La documentation orientée humains (Démarrage rapide, guide Web Components, README) commence par `jods/html`. Les agents peuvent toujours passer à `jods/h` quand chaque octet compte.

`jods/list` (**522 B** gzip) est une aide de listes, pas de markup. Cela ne change pas cet ordre.

Petite comparaison de `message-bubble` :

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

**En savoir plus :** [Taille du bundle](https://jods.run/fr/bundle-size.md), [Guide Web Components](https://jods.run/fr/guides/web-components.md)

## 9. Conventions Jods

Règles à fort signal pour les humains et les agents de code IA. Sûres à citer dans `llms.txt` / `llms-full.txt`.

- Placez l'état partagé dans `src/stores/`. Placez chaque classe `JodsElement` dans son propre fichier sous `src/components/`.
- Lisez les stores jods dans `render()`. `JodsElement` suit automatiquement ces lectures et repeint au changement. Les `store = myStore` / `stores` explicites restent pris en charge.
- Construisez le DOM une fois dans `build(root)`. Mettez à jour dans `render()`.
- Préférez `MyEl.define(tag)` après le corps de la classe (aucun piège d'ordre). `define(name, Class)` fonctionne aussi. `static { this.define(tag); }` doit se placer sous `static props` et `static shadow` ; en développement un avertissement apparaît si l'ordre est inversé (**0 B** en production). Les formes statiques renvoient le constructeur de la sous-classe et ne font rien si la balise est déjà enregistrée.
- Pour les agents, préférez `jods/h` (**401 B** standalone / **1.91 kB** avec `jods/element`). Utilisez `jods/html` (**2.93 kB** standalone / **4.40 kB** avec `jods/element`) quand un humain veut du HTML étiqueté. `jods/element` brut (**1.71 kB**) convient aux petits nœuds.
- Les `static props` primitives sont des attributs observés. Par défaut, les props ne se reflètent pas vers les attributs.
- Remplacez les tableaux et objets passés via `static props`. Ne les mutez pas sur place.
- Utilisez `store()` pour les collections mutables et l'état par instance.
- Utilisez `reconcileList` de `jods/list` (**522 B**) quand les lignes contiennent des inputs ou doivent garder le focus.
- Ajoutez `jods/persist` (**2.76 kB**) pour la sauvegarde auto, `jods/persist/local` quand vous n'avez besoin que de `localStorage`, ou `jods/persist/indexeddb` pour une persistance IndexedDB légère. Ajoutez `jods/history` (**2.79 kB**) pour undo et redo. Les sous-chemins inutilisés ajoutent **0 B**.

## 🔌 Serveur MCP local (`jods-mcp`)

Les agents de code peuvent utiliser le serveur MCP local en stdio dans [`packages/mcp`](https://github.com/clamstew/jods/tree/main/packages/mcp) (bin `jods-mcp`). Il lit les déclarations `jods` installées et les fichiers `dist/`, renvoie des réponses structurées et concises, et ajoute **0 B** à chaque entrée runtime de `jods`.

Compilez et lancez depuis ce dépôt :

```bash
pnpm build
cd packages/mcp
pnpm install
pnpm build
node dist/index.js
```

Les clients d'éditeur (Cursor, Claude Desktop et autres) peuvent lancer le binaire compilé :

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

Raccourci CLI après publication : `npx jods-mcp`. En attendant, pointez le client vers `packages/mcp/dist/index.js`.

| Outil | Rôle |
| --- | --- |
| `get_jods_api` | Exports TypeScript exacts depuis `dist/*.d.ts` |
| `get_jods_example` | Exemples courts jods@3.2.0 |
| `recommend_jods_pattern` | Choix d'aide selon le rôle et impact bundle |
| `plan_jods_setup` | Questions de setup, imports, budget gzip, snippet de démarrage |
| `check_jods_usage` | Constats structurés sur un snippet |
| `estimate_bundle_size` | Estimations gzip `dist/` non bundlées plus chiffres de production size-limit |
| `compare_migration_size` | Gzip + LOC avant/après, tailles jods, baseline de production versionnée optionnelle |

Ressource : `jods://llms.txt` renvoie le `llms.txt` du dépôt quand il est présent (aussi publié sur https://jods.run/llms.txt).

La précédence de rendu pour les agents reste la même que ci-dessus : `#1` `jods/h`, puis `jods/html`, puis `jods/element` brut.

Voir [`packages/mcp/README.md`](https://github.com/clamstew/jods/blob/main/packages/mcp/README.md) pour les notes de setup complètes.

## Prochaines étapes

- Revisitez le [Démarrage rapide](https://jods.run/fr/tutorials/quickstart.md)
- Approfondissez [Web Components](https://jods.run/fr/guides/web-components.md), [Référence de l'API](https://jods.run/fr/api-reference.md) et [Streaming](https://jods.run/fr/streaming.md)
- Comparez les tailles d'entrée sur [Taille du bundle](https://jods.run/fr/bundle-size.md)
- Branchez [`jods-mcp`](https://github.com/clamstew/jods/tree/main/packages/mcp) pour les outils d'agents
