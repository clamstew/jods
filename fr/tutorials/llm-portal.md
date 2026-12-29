# Construire un portail de chat LLM

> Construisez un chat à la ChatGPT avec un store, cinq petits composants, des réponses en streaming et la sauvegarde, en 30 minutes environ

# 🧠 Construire un portail de chat LLM (~30 min)

Construisez en TypeScript une application de chat à la ChatGPT : plusieurs chats, des réponses qui arrivent mot par mot, et tout est encore là après un rechargement. Les réponses sont inventées sur votre machine : aucune clé d'API n'est nécessaire.

**L'application terminée :** [`examples/tutorials/llm-portal`](https://github.com/clamstew/jods/tree/main/examples/tutorials/llm-portal) · [Ouvrir dans StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/llm-portal)

Vous ferez un store pour toutes les données, un remplaçant pour l'IA et cinq petits composants. Les composants disent seulement à quoi ressemble la page. jods la garde à jour.

Ce tutoriel utilise `jods/html` pour que le balisage reste facile à lire. Les agents de code qui écrivent de nouvelles apps devraient préférer `jods/h` (bundle plus petit) et garder les éléments interactifs dans `build()`. Voir [Quand utiliser quoi](https://jods.run/fr/guides/web-components.md#when-to-use-which).

## 1. Préparation

```bash
pnpm create vite@latest llm-portal --template vanilla-ts
cd llm-portal
pnpm add jods
pnpm dev
```

Vous créerez ces fichiers dans `src` :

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

Remplacez `index.html` :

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

Copiez [`style.css`](https://github.com/clamstew/jods/blob/main/examples/tutorials/llm-portal/src/style.css) depuis l'application terminée, et supprimez les autres fichiers que Vite a créés dans `src`.

## 2. Toutes les données dans un store

Créez `src/stores/chat.ts`. Il a quatre parties : les types, les stores, les valeurs qui en découlent et les fonctions qui les modifient.

Dans le [démarrage rapide](https://jods.run/fr/tutorials/quickstart.md), les boutons modifient le store directement. Ici, un changement a plusieurs étapes, comme recevoir une réponse petit à petit : chacun est donc une fonction avec un nom.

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

- **`persist`** enregistre le store après chaque changement et le charge à l'ouverture de la page. `status` est un store à part, car « une réponse est en route » n'est plus vrai après un rechargement. Plus de détails dans [Persistance d'état](https://jods.run/fr/state-persistence.md).
- **Les valeurs `computed`** se mettent à jour toutes seules. Pour en lire une, appelez-la : `activeThread()`.
- **Pour changer des données, changez-les :** `target.content += chunk` suffit pour afficher le mot suivant.

## 3. Un remplaçant pour l'IA

Créez `src/mock-llm.ts`. Il renvoie une réponse mot par mot :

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

Pour un vrai modèle, remplacez `streamMockReply` par votre propre API. [Streaming](https://jods.run/fr/streaming.md) montre comment faire.

## 4. Les deux plus petits composants

Ces composants lisent le store partagé du chat. Quand un composant a besoin d'un état d'interface qui lui est propre, comme ouvert ou un brouillon local, faites-en un champ de classe avec `state = store({ ... })`. Un champ ordinaire tel que `open = false` n'est pas réactif. Pour les minuteries et les nœuds en cache qui ne doivent pas re-render, utilisez `_field` ou `#field`. Les agents de code qui écrivent de nouvelles apps devraient préférer `jods/h` et garder les contrôles dans `build()` ; ce tutoriel reste sur `jods/html` pour que le markup soit facile à suivre.

Un message. Créez `src/components/message-bubble.ts` :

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

- `static props` liste ce que le composant reçoit, avec la valeur de départ. En TypeScript, `typeof MessageBubble.props` transforme cette même liste en types.
- `render()` renvoie le HTML. Quand le message s'allonge, seul son texte change dans la page.

Un chat dans la barre latérale. Créez `src/components/thread-row.ts` :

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

La ligne lit `chat.activeThreadId` directement dans le store : elle sait donc quand c'est elle qui est ouverte. Personne n'a à le lui dire.

## 5. La barre latérale et la zone de texte

Créez `src/components/thread-sidebar.ts` :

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

- `.thread=${thread}` donne le chat entier à la ligne. Le point veut dire « passer cet objet », et non du texte.
- `key` dit à jods quelle ligne est laquelle : une ligne garde donc son élément quand la liste change.

Créez `src/components/chat-composer.ts` :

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

Vous pouvez continuer à écrire pendant qu'une réponse arrive. La zone de texte garde le focus et votre texte.

## 6. Assemblez le tout

Créez `src/components/chat-app.ts` :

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

Et `src/main.ts` :

```ts
// src/main.ts
import "./components/chat-app";
```

**Essayez.** Envoyez un message et regardez la réponse arriver. Commencez un second chat, cherchez le premier et rechargez la page : tout est encore là.

## 7. Un pas de plus : annuler

Ajoutez ceci à `src/stores/chat.ts` :

```ts
import { history } from "jods/history";

export const chatHistory = history(chat, { throttleMs: 300 });

// depuis un bouton :
// chatHistory.undo();
// chatHistory.redo();
```

La réponse arrive par morceaux. `throttleMs: 300` les transforme en quelques étapes, au lieu d'une par morceau. `status` n'est pas dans cet historique : revenir en arrière ne fait donc jamais réapparaître « Thinking... ». Plus de détails dans [Débogage time-travel](https://jods.run/fr/time-travel-debugging.md).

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
| `get_jods_example` | Courts exemples jods |
| `recommend_jods_pattern` | Choix d'aide basé sur le rôle et impact sur le bundle |
| `plan_jods_setup` | Questions de setup, imports, budget gzip, extrait de démarrage |
| `check_jods_usage` | Constats structurés sur un extrait |
| `estimate_bundle_size` | Estimations gzip `dist/` non bundlé plus chiffres de production size-limit |
| `compare_migration_size` | Gzip + LOC avant/après, tailles jods, baseline de production versionnée optionnelle |

Ressource : `jods://llms.txt` renvoie le `llms.txt` du dépôt lorsqu'il est présent (aussi publié sur https://jods.run/llms.txt).

Voir [`packages/mcp/README.md`](https://github.com/clamstew/jods/blob/main/packages/mcp/README.md) pour les notes de setup complètes.

## Étapes suivantes

- Revisitez le [Démarrage rapide](https://jods.run/fr/tutorials/quickstart.md)
- Approfondissez [Web Components](https://jods.run/fr/guides/web-components.md), [Référence de l'API](https://jods.run/fr/api-reference.md) et [Streaming](https://jods.run/fr/streaming.md)
- Comparez les tailles d'entrée sur [Taille du bundle](https://jods.run/fr/bundle-size.md)
- Branchez [`jods-mcp`](https://github.com/clamstew/jods/tree/main/packages/mcp) pour l'outillage agent
