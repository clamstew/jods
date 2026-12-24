# Construire un portail de chat LLM

> Construisez un portail style ChatGPT avec stores, static props, jods/list, streaming mocké et persist en environ 30 minutes

# 🧠 Construire un portail de chat LLM (~30 min)

Construisez une coquille de chat style ChatGPT en TypeScript. Les réponses sont mockées et streamées localement, donc vous n'avez besoin d'aucune clé API.

**Exemple exécutable :** [`examples/tutorials/llm-portal`](https://github.com/clamstew/jods/tree/main/examples/tutorials/llm-portal) · [Ouvrir dans StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/llm-portal)

Ce tutoriel enseigne en construisant. Il renvoie vers les pages de référence au lieu de répéter leurs tableaux.

## 📋 Ce que vous apprendrez

1. Disposition du store de domaine sous `src/stores/`
2. Coquille d'app et compositeur avec `jods/h`
3. État dérivé avec `computed()`
4. Composants enfants avec `static props`
5. Listes avec clé avec `jods/list`
6. Réponses d'assistant streamées mockées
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

Copiez le CSS final depuis [`examples/tutorials/llm-portal/src/style.css`](https://github.com/clamstew/jods/blob/main/examples/tutorials/llm-portal/src/style.css) pour que la coquille ait une belle apparence pendant que vous construisez. Ce tutoriel reste en Light DOM avec une feuille de style standard (aucune bibliothèque de styles). Pour les widgets Shadow DOM et les motifs Vite `?inline` / `?url`, voir [Styles](https://jods.run/fr/guides/web-components.md#styling).

**Point de contrôle :** Vite sert une page vide qui accueillera `<chat-app>`.

## 2. Store de domaine

👉 Créez `src/stores/chat.ts` avec les threads, la sélection, le filtre, le drapeau de génération et les fonctions d'action.

Feuille de route pour ce fichier :

1. Types pour les messages et les threads
2. Le store `chat` plus `persist`
3. Champs dérivés via `export const x = computed(...)` autonome
4. Aides d'action (`createThread`, `selectThread`, `deleteThread`, `sendPrompt`)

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

Les données de liste vivent dans le store de domaine. Les lignes enfants reçoivent plus tard des props d'affichage plaines.

**Point de contrôle :** ce module passe le type-check. La persistance est déjà câblée via `persist(localStorage, chat)`. `denyList` laisse `generating` hors des données enregistrées : recharger la page au milieu d'une réponse ne laisse donc pas l'application en attente pour toujours.

**Pour aller plus loin :** [Référence de l'API](https://jods.run/fr/api-reference.md), [Motifs d'état complexes](https://jods.run/fr/guides/complex-state-patterns.md), [Persistance d'état](https://jods.run/fr/state-persistence.md)

## 3. Réponses streamées mockées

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

**Point de contrôle :** importer `streamMockReply` et journaliser quelques tokens yielded fonctionne dans la console du navigateur.

## 4. Composants enfants avec `static props`

Les `static props` primitives deviennent des attributs HTML observés. Les défauts objet, `null`, `undefined` et fonction restent en JS uniquement. Les props ne se reflètent pas vers les attributs par défaut. Définir `el.content = "..."` met à jour l'instance et planifie `render()`, mais n'appelle pas `setAttribute`.

### Props tableau : remplacez, ne mutez pas

```ts
// Avoid: mutates the shared default and skips update()
this.items.push(item);

// Prefer: immutable replace triggers update()
this.items = [...this.items, item];
```

Pour des collections mutables ou un état réactif par instance, préférez `store()` sur l'élément ou gardez les données de liste dans `src/stores/chat.ts`. Chaque ligne reçoit des props d'affichage plaines.

### `message-bubble`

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

### `thread-row`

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

Vous pouvez aussi définir des primitifs depuis le HTML, par exemple `<message-bubble role="user" content="Hi">`. Ces attributs sont observés et analysés. Les écritures de propriétés JS ne se reflètent toujours pas vers les attributs par défaut.

**Point de contrôle :** les fichiers enfants se définissent proprement. Les parents passeront les props aux étapes suivantes.

**Pour aller plus loin :** [guide Web Components](https://jods.run/fr/guides/web-components.md)

## 5. Coquille d'app, barre latérale et compositeur

Câblez le compositeur, la liste de la barre latérale et la coquille. Chaque fichier ci-dessous est une classe `JodsElement`.

### `chat-composer`

Champ de brouillon et bouton d'envoi. Lit `chat.draft` / `chat.generating` dans `render()`.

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

Filtre de recherche plus liste `thread-row` avec clé via `jods/list`.

👉 `src/components/thread-sidebar.ts` :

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

Disposition de la coquille : barre latérale, stats d'en-tête, flux de messages avec clé et compositeur.

👉 `src/components/chat-app.ts` :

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

Importez la coquille pour que les éléments personnalisés s'enregistrent.

👉 `src/main.ts` :

```ts
// src/main.ts
import "./components/chat-app";
```

**Point de contrôle :** créez un chat, envoyez une invite, et regardez le message de l'assistant streamer token par token. Rechargez la page et confirmez que les threads reviennent depuis `localStorage`.

**Pour aller plus loin :** [guide Web Components](https://jods.run/fr/guides/web-components.md), [Persistance d'état](https://jods.run/fr/state-persistence.md), [Adaptateurs de stockage](https://jods.run/fr/storage-adapters.md)

## 6. Pourquoi `jods/list` compte ici

`reconcileList(parent, items, keyOf, render)` réutilise les nœuds de ligne lors d'une insertion, d'un réordonnancement et d'une suppression. Cela conserve l'identité DOM des messages (et ce qui a le focus dans une ligne) pendant que les tokens streament dans la bulle d'assistant active.

Sans réconciliation avec clé, une reconstruction complète peut voler le focus et remonter chaque bulle à chaque chunk.

**Pour aller plus loin :** [Listes et inputs](https://jods.run/fr/guides/web-components.md#lists-and-inputs)

## 7. Objectif bonus optionnel : undo/redo avec `jods/history`

Ajoutez ceci à côté du store si vous voulez undo et redo pour les éditions d'invite ou de thread :

```ts
// optional addition in src/stores/chat.ts
import { history } from "jods/history";

export const chatHistory = history(chat, { throttleMs: 300 });

// later, from toolbar buttons:
// chatHistory.back();
// chatHistory.forward();
```

`throttleMs: 300` fusionne les frappes rapides en une entrée d'historique trailing par fenêtre.

**Pour aller plus loin :** [Débogage time-travel](https://jods.run/fr/time-travel-debugging.md)

## 8. Choix de markup

Ce portail commence par `jods/h` pour que la coquille reste petite. Les trois chemins fonctionnent ; choisissez selon le compromis :

1. `jods/h` - utilisé ici (la plus petite aide de markup). Créez les éléments une fois dans `build(root)` et modifiez-les dans `render()`, comme tous les composants de ce tutoriel. `render()` peut aussi renvoyer un nouvel arbre `h(...)`, mais les éléments du composant sont alors remplacés à chaque mise à jour : un input ou un bouton perd le focus, et le texte saisi est perdu. Ne renvoyez un arbre que si le composant n'a rien à conserver.
2. `jods/html` - templates étiquetés style Lit familiers lorsque vous préférez le HTML dans `render()`
3. `jods/element` brut - liaisons DOM manuelles, sans aide de markup

Le démarrage rapide, le guide Web Components et le README commencent par `jods/html` pour les humains. Tailles exactes : [Quand utiliser quoi](https://jods.run/fr/guides/web-components.md#when-to-use-which) et [Taille du bundle](https://jods.run/fr/bundle-size.md).

`jods/list` est une aide de liste, pas une aide de markup. Cela ne change pas cet ordre.

Petite comparaison `message-bubble` :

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

**Pour aller plus loin :** [Taille du bundle](https://jods.run/fr/bundle-size.md), [guide Web Components](https://jods.run/fr/guides/web-components.md)

## 9. Idiomes jods

Règles à fort signal. Sûres à citer dans `llms.txt` / `llms-full.txt`.

- Placez l'état partagé dans `src/stores/`. Placez chaque classe `JodsElement` dans son propre fichier sous `src/components/`.
- Lisez les stores jods dans `render()`. `JodsElement` suit automatiquement ces lectures et repeint au changement. Les `store = myStore` / `stores` explicites restent pris en charge.
- Avec `jods/h`, créez les éléments dans `build(root)` et modifiez-les dans `render()`, qui ne renvoie rien. Si `render()` renvoie `h(...)` ou un `Node[]`, le contenu du composant est remplacé à chaque mise à jour, et les inputs et boutons perdent le focus. Pour renvoyer du markup depuis `render()`, utilisez `jods/html` : il ne change que ce qui diffère.
- Construisez le DOM une fois dans `build(root)`. Mettez à jour dans `render()`.
- Préférez `MyEl.define(tag)` après le corps de la classe. Notes complètes sur l'ordre de définition : [Idiomes partagés](https://jods.run/fr/guides/web-components-reference.md#shared-idioms).
- Ce tutoriel préfère `jods/h`. Utilisez `jods/html` lorsque vous voulez du HTML étiqueté. `jods/element` brut convient pour les petits nœuds. Tailles : [Quand utiliser quoi](https://jods.run/fr/guides/web-components.md#when-to-use-which).
- Les `static props` primitives sont des attributs observés. Les props ne se reflètent pas vers les attributs par défaut.
- Remplacez les tableaux et objets passés via `static props`. Ne les mutez pas en place.
- Utilisez `store()` pour les collections mutables et l'état par instance.
- Utilisez `reconcileList` depuis `jods/list` lorsque les lignes contiennent des inputs ou doivent conserver le focus.
- Ajoutez `jods/persist` (**4.58 kB**) pour la sauvegarde automatique, `jods/persist/local` lorsque vous n'avez besoin que de `localStorage`, ou `jods/persist/indexeddb` pour une persistance IndexedDB légère. Ajoutez `jods/history` (**3.36 kB**) pour undo et redo.

## 🔌 Serveur MCP local (`jods-mcp`) {#jods-mcp}

Les agents de code peuvent utiliser le serveur MCP stdio local dans [`packages/mcp`](https://github.com/clamstew/jods/tree/main/packages/mcp) (bin `jods-mcp`). Il lit les déclarations `jods` installées et les fichiers `dist/` et renvoie des réponses structurées concises. C'est un paquet séparé, il ne fait donc jamais partie de votre app.

Construisez et lancez depuis ce dépôt :

```bash
pnpm build
cd packages/mcp
pnpm install
pnpm build
node dist/index.js
```

Les clients d'éditeur (Cursor, Claude Desktop, et autres) peuvent lancer le binaire construit :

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

Il n'est pas encore sur npm. Pointez le client vers `packages/mcp/dist/index.js`.

| Outil | Objectif |
| --- | --- |
| `get_jods_api` | Exports TypeScript exacts depuis `dist/*.d.ts` |
| `get_jods_example` | Courts exemples jods 4 |
| `recommend_jods_pattern` | Choix d'aide basé sur le rôle et impact sur le bundle |
| `plan_jods_setup` | Questions de setup, imports, budget gzip, extrait de démarrage |
| `check_jods_usage` | Constats structurés sur un extrait |
| `estimate_bundle_size` | Estimations gzip `dist/` non bundlé plus chiffres de production size-limit |
| `compare_migration_size` | Gzip + LOC avant/après, tailles jods, baseline de production versionnée optionnelle |

Ressource : `jods://llms.txt` renvoie le `llms.txt` du dépôt lorsqu'il est présent (aussi publié sur https://jods.run/llms.txt).

Ce tutoriel utilise `jods/h` pour rester léger. Pour votre application, commencez par `jods/html` : il garde le focus quand la page change.

Voir [`packages/mcp/README.md`](https://github.com/clamstew/jods/blob/main/packages/mcp/README.md) pour les notes de setup complètes.

## Étapes suivantes

- Revisitez le [Démarrage rapide](https://jods.run/fr/tutorials/quickstart.md)
- Approfondissez [Web Components](https://jods.run/fr/guides/web-components.md), [Référence de l'API](https://jods.run/fr/api-reference.md) et [Streaming](https://jods.run/fr/streaming.md)
- Comparez les tailles d'entrée sur [Taille du bundle](https://jods.run/fr/bundle-size.md)
- Branchez [`jods-mcp`](https://github.com/clamstew/jods/tree/main/packages/mcp) pour l'outillage agent
