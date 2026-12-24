import {
  AGENT_PRECEDENCE,
  AUTO_TRACK_GUIDANCE,
  HYDRATE_GUIDANCE,
  JODS_VERSION,
  STATIC_PROPS_GUIDANCE,
} from "./constants.js";

export type ExampleTopic =
  | "store"
  | "computed"
  | "subscribe"
  | "batch"
  | "i18n"
  | "element"
  | "h"
  | "html"
  | "list"
  | "props"
  | "hydrate"
  | "history"
  | "persist"
  | "sync"
  | "stream"
  | "react"
  | "preact";

const EXAMPLES: Record<
  ExampleTopic,
  { subpath: string; imports: string[]; code: string; notes: string[] }
> = {
  store: {
    subpath: "jods",
    imports: ['import { store } from "jods";'],
    code: `import { store } from "jods";

const counter = store({ count: 0 });
counter.count++;
`,
    notes: ["Mutate the live proxy. Do not replace the store binding."],
  },
  computed: {
    subpath: "jods",
    imports: ['import { store, computed } from "jods";'],
    code: `import { store, computed } from "jods";

const counter = store({ count: 1 });
counter.double = computed(() => counter.count * 2);
`,
    notes: ["Read computed values from the live store or json(store)."],
  },
  subscribe: {
    subpath: "jods",
    imports: ['import { store } from "jods";'],
    code: `import { store } from "jods";

const counter = store({ count: 0 });
const stop = counter.subscribe((state, prevState) => {
  console.log(prevState?.count, "->", state.count);
});
counter.count++;
stop();
`,
    notes: [
      "subscribe callbacks receive JSON snapshots. Mutate the live store, not state or prevState.",
    ],
  },
  batch: {
    subpath: "jods/batch",
    imports: [
      'import { store } from "jods";',
      'import { batch } from "jods/batch";',
    ],
    code: `import { store } from "jods";
import { batch } from "jods/batch";

const user = store({ name: "Ada", age: 36 });
batch(user, () => {
  user.name = "Grace";
  user.age = 40;
});
`,
    notes: [
      "Components already render once for all writes in one event. Use batch() when onUpdate, history or subscribe should see several writes as one.",
    ],
  },
  i18n: {
    subpath: "jods/i18n",
    imports: ['import { i18n, type I18nState } from "jods/i18n";'],
    code: `import { store } from "jods";
import { i18n, type I18nState } from "jods/i18n";

export const i18nStore = store<I18nState>({
  locale: "en",
  fallback: "en",
  messages: { en: { cart: { items: { one: "{count} item", other: "{count} items" } } } },
});
export const t = i18n(i18nStore);

t("cart.items", { count: 2 }); // "2 items"
`,
    notes: [
      "Call t() in render(), so a language change (i18nStore.locale = \"es\") updates the component.",
      "Keep keys and data in other stores, never translated text.",
    ],
  },
  element: {
    subpath: "jods/element",
    imports: [
      'import { store } from "jods";',
      'import { JodsElement } from "jods/element";',
    ],
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";

const counter = store({ count: 0 });

class CounterSummary extends JodsElement {
  static shadow = true;
  static props = { label: "Count" };

  render() {
    this.root.textContent = this.label + ": " + counter.count;
  }
}
CounterSummary.define("counter-summary");
`,
    notes: [
      AUTO_TRACK_GUIDANCE,
      "Prefer ClassName.define(\"...\") after the class body. If you register inside the class, place static { this.define(\"...\"); } after static props and static shadow.",
      STATIC_PROPS_GUIDANCE,
      HYDRATE_GUIDANCE,
    ],
  },
  h: {
    subpath: "jods/h",
    imports: [
      'import { store } from "jods";',
      'import { JodsElement } from "jods/element";',
      'import { h } from "jods/h";',
    ],
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { h } from "jods/h";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  declare b: HTMLElement;

  build(root: ParentNode) {
    this.b = h("b");
    root.append(
      h("button", { onclick: () => counter.count-- }, "-"),
      " ",
      this.b,
      " ",
      h("button", { onclick: () => counter.count++ }, "+")
    );
  }

  render() {
    this.b.textContent = String(counter.count);
  }
}
XCounter.define("x-counter");
`,
    notes: [
      "jods/h is the smallest markup helper. jods/html is the default.",
      "build(root) runs once. Make inputs, buttons, and links there, so they keep their focus.",
      "render() may also return h(...) or a Node[]. That makes new elements on each render, so use it only for parts that cannot have focus.",
      AUTO_TRACK_GUIDANCE,
    ],
  },
  html: {
    subpath: "jods/html",
    imports: [
      'import { store } from "jods";',
      'import { JodsElement } from "jods/element";',
      'import { html } from "jods/html";',
    ],
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const form = store({ name: "" });

class NameField extends JodsElement {
  render() {
    return html\`
      <label>
        Name
        <input
          .value=\${form.name}
          @input=\${(e: Event) => {
            form.name = (e.target as HTMLInputElement).value;
          }}
        />
      </label>
    \`;
  }
}
NameField.define("name-field");
`,
    notes: [
      "jods/html is the default: normal HTML, and inputs, buttons, and links keep their focus when it renders again.",
      "Keep the template at one call site so later paints update in place.",
      AUTO_TRACK_GUIDANCE,
    ],
  },
  list: {
    subpath: "jods/list",
    imports: [
      'import { store } from "jods";',
      'import { JodsElement } from "jods/element";',
      'import { h } from "jods/h";',
      'import { reconcileList } from "jods/list";',
    ],
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { h } from "jods/h";
import { reconcileList } from "jods/list";

const todos = store({ items: [{ id: 1, text: "Try jods" }] });

class TodoList extends JodsElement {
  declare ul: HTMLUListElement;

  build(root: ParentNode) {
    this.ul = h("ul");
    root.append(this.ul);
  }

  render() {
    reconcileList(
      this.ul,
      todos.items,
      (item) => item.id,
      (item, _index, node: HTMLLIElement | undefined) => {
        const li = node ?? h("li", { "data-id": String(item.id) });
        li.textContent = item.text;
        return li;
      }
    );
  }
}
TodoList.define("todo-list");
`,
    notes: [
      "Pair jods/h or plain jods/element with jods/list for keyed lists that must keep row identity.",
      "With jods/html you do not need jods/list: put key=${id} on each row.",
      AUTO_TRACK_GUIDANCE,
    ],
  },
  props: {
    subpath: "jods/element",
    imports: ['import { JodsElement } from "jods/element";'],
    code: `import { JodsElement } from "jods/element";
import { store } from "jods";

class ItemList extends JodsElement {
  static props = { items: [] as string[] };

  add(item: string) {
    this.items = [...this.items, item];
  }

  render() {
    this.root.textContent = this.items.join(", ");
  }
}
ItemList.define("item-list");

class LiveList extends JodsElement {
  state = store({ items: [] as string[] });

  render() {
    this.root.textContent = this.state.items.join(", ");
  }
}
LiveList.define("live-list");
`,
    notes: [STATIC_PROPS_GUIDANCE],
  },
  hydrate: {
    subpath: "jods/element",
    imports: [
      'import { store } from "jods";',
      'import { JodsElement } from "jods/element";',
      'import { html } from "jods/html";',
    ],
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

class CounterEl extends JodsElement {
  static shadow = true;
  static hydrate = true;

  render() {
    return html\`<b>\${counter.count}</b>\`;
  }
}
CounterEl.define("counter-el");
`,
    notes: [
      "Return html\`...\` from render() so static hydrate can skip the first commit. Do not append nodes in build() or write textContent imperatively for the static tree.",
      "Add static hydrate = true only when static or SSR markup should stay until the first update.",
      HYDRATE_GUIDANCE,
      AUTO_TRACK_GUIDANCE,
    ],
  },
  history: {
    subpath: "jods/history",
    imports: [
      'import { store } from "jods";',
      'import { history } from "jods/history";',
      'import { JodsElement } from "jods/element";',
      'import { html } from "jods/html";',
    ],
    code: `import { store } from "jods";
import { history } from "jods/history";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });
const counterHistory = history(counter);

class HistoryBar extends JodsElement {
  render() {
    return html\`
      <button ?disabled=\${!counterHistory.canBack} @click=\${() => counterHistory.back()}>Undo</button>
      <span>\${counterHistory.currentIndex}</span>
      <button ?disabled=\${!counterHistory.canForward} @click=\${() => counterHistory.forward()}>Redo</button>
    \`;
  }
}
HistoryBar.define("history-bar");

counter.count++;
`,
    notes: [
      "canBack, canForward, currentIndex, and entries are reactive. Reading them in JodsElement.render(), computed(), or onUpdate() tracks history navigation.",
      "Prefer ClassName.define(\"...\") after the class body.",
    ],
  },
  persist: {
    subpath: "jods/persist",
    imports: [
      'import { store } from "jods";',
      'import { persist } from "jods/persist";',
    ],
    code: `import { store } from "jods";
import { persist } from "jods/persist";

const settings = store({ theme: "light" });
persist(localStorage, settings, { key: "settings" });
`,
    notes: [
      "jods/persist takes the storage first. For the short form persist(store, \"settings\"), import persist from jods/persist/local or jods/persist/session.",
      "Use jods/persist/adapters for IndexedDB, API, memory, or encrypted storage.",
    ],
  },
  sync: {
    subpath: "jods/sync",
    imports: [
      'import { store } from "jods";',
      'import { sync, syncWithBroadcastChannel } from "jods/sync";',
    ],
    code: `import { store } from "jods";
import { sync, syncWithBroadcastChannel } from "jods/sync";

const state = store({ count: 0 });
const socket = new WebSocket("wss://example.com");
sync(socket, state, { throttleMs: 100 });
syncWithBroadcastChannel(state, "jods-demo");
`,
    notes: [
      "Pass a socket with send/onmessage, or use syncWithBroadcastChannel.",
      "throttleMs is the wait between sends. Before jods 4 it was called throttle.",
    ],
  },
  stream: {
    subpath: "jods/stream",
    imports: [
      'import { store } from "jods";',
      'import { stream } from "jods/stream";',
    ],
    code: `import { store } from "jods";
import { stream } from "jods/stream";

const chat = store({ messages: [] as string[] });
const socket = new WebSocket("wss://example.com/chat");
const stop = stream(socket, chat, {
  into: "messages",
  parseJson: true,
  throttleMs: 50,
});
`,
    notes: [
      "stream() accepts WebSocket, EventSource, BroadcastChannel, ReadableStream, async iterables, or a function source.",
    ],
  },
  react: {
    subpath: "jods/react",
    imports: [
      'import { store } from "jods";',
      'import { useJods } from "jods/react";',
    ],
    code: `import { store } from "jods";
import { useJods } from "jods/react";

const user = store({ name: "Ada" });

export function UserName() {
  const state = useJods(user);
  return <div>{state.name}</div>;
}
`,
    notes: ["useJods subscribes a React component to a jods store."],
  },
  preact: {
    subpath: "jods/preact",
    imports: [
      'import { store } from "jods";',
      'import { useJods } from "jods/preact";',
    ],
    code: `import { store } from "jods";
import { useJods } from "jods/preact";

const user = store({ name: "Ada" });

export function UserName() {
  const state = useJods(user);
  return <div>{state.name}</div>;
}
`,
    notes: ["useJods subscribes a Preact component to a jods store."],
  },
};

const TOPIC_ALIASES: Record<string, ExampleTopic> = {
  store: "store",
  computed: "computed",
  subscribe: "subscribe",
  batch: "batch",
  i18n: "i18n",
  "jods/i18n": "i18n",
  element: "element",
  "jods/element": "element",
  h: "h",
  "jods/h": "h",
  html: "html",
  "jods/html": "html",
  list: "list",
  "jods/list": "list",
  props: "props",
  "static-props": "props",
  hydrate: "hydrate",
  "static-hydrate": "hydrate",
  history: "history",
  "jods/history": "history",
  persist: "persist",
  "jods/persist": "persist",
  sync: "sync",
  "jods/sync": "sync",
  stream: "stream",
  "jods/stream": "stream",
  react: "react",
  "jods/react": "react",
  preact: "preact",
  "jods/preact": "preact",
};

export function getJodsExample(input: { topic?: string; subpath?: string }) {
  const key = (input.topic || input.subpath || "h").trim();
  const topic = Object.hasOwn(TOPIC_ALIASES, key) ? TOPIC_ALIASES[key] : undefined;
  if (!topic || !Object.hasOwn(EXAMPLES, topic)) {
    throw new Error(
      `Unknown topic "${key}". Try store, computed, subscribe, batch, i18n, element, h, html, list, props, hydrate, history, persist, sync, stream, react, or preact.`
    );
  }
  const example = EXAMPLES[topic];
  return {
    version: JODS_VERSION,
    topic,
    subpath: example.subpath,
    precedence: AGENT_PRECEDENCE,
    imports: example.imports,
    code: example.code.trim() + "\n",
    notes: example.notes,
  };
}
