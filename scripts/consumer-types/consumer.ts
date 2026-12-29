/**
 * Consumer fixture for published `jods` types.
 * Instantiated as `.mts` (ESM) and `.cts` (CJS) by check-consumer-types.mjs.
 */
import { store, computed, onUpdate } from "jods";
import { diff, type DiffResult } from "jods/diff";
import { history } from "jods/history";
import { persist } from "jods/persist";
import { filter, type FilterRules } from "jods/persist/filter";
import { createMemoryStorage } from "jods/persist/adapters";
import {
  persist as persistLocal,
  type WebPersistOptions as LocalWebPersistOptions,
} from "jods/persist/local";
import {
  persist as persistSession,
  type WebPersistOptions as SessionWebPersistOptions,
} from "jods/persist/session";
import {
  persist as persistIndexedDB,
  type IndexedDBPersistOptions,
} from "jods/persist/indexeddb";
import { sync } from "jods/sync";
import { protect, type Protect, type ProtectRules } from "jods/sync/protect";
import { stream } from "jods/stream";
import { JodsElement, define, ancestor } from "jods/element";
import { h } from "jods/h";
import { html, render, type HtmlResult } from "jods/html";
import { reconcileList } from "jods/list";
import { batch, beginBatch, commitBatch, isBatchActive } from "jods/batch";
import {
  i18n,
  type I18nState,
  type Translator,
  type TranslateValues,
} from "jods/i18n";
import { useJods as useJodsReact } from "jods/react";
import { useJods as useJodsPreact } from "jods/preact";
import { j } from "jods/zod";

type Expect<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

const counter = store({ count: 1, label: "n" });
const count: number = counter.count;
const label: string = counter.label;
const doubled = computed(() => counter.count * 2);
const doubledValue: number = doubled;
const change: DiffResult | undefined = diff({ n: 1 }, { n: 2 });
const stop = onUpdate(counter, () => {
  const next: number = counter.count;
  void next;
});

const counterHistory = history(counter);
counterHistory.undo();
counterHistory.redo();
const canUndo: boolean = counterHistory.canUndo;
const canRedo: boolean = counterHistory.canRedo;
const historyIndex: number = counterHistory.currentIndex;

const memory = createMemoryStorage();
const persisted = persist(memory, counter, {
  filter: filter({ denyList: ["label"] } satisfies FilterRules),
});
const localOptions: LocalWebPersistOptions = { key: "local-counter" };
const sessionOptions: SessionWebPersistOptions = { key: "session-counter" };
const stopLocal = persistLocal(counter, localOptions);
const stopSession = persistSession(counter, "session-counter", sessionOptions);
const indexedDBOptions: IndexedDBPersistOptions = {
  key: "idb-counter",
  dbName: "jods",
  storeName: "persist",
};
const stopIndexedDB = persistIndexedDB(counter, indexedDBOptions);

const socket = {
  send(_data: string) {},
  onmessage: null,
};
const stopSync = sync(socket, counter, {
  protect: protect({ sensitiveKeys: ["label"] } satisfies ProtectRules<typeof counter>),
});
const protectFn: Protect<typeof counter> = protect({});

const stopStream = stream({ addEventListener() {} }, counter);

class DemoElement extends JodsElement {}
define("jods-consumer-demo", DemoElement);
class StaticDemoElement extends JodsElement {
  static {
    this.define("jods-consumer-demo-static");
  }
}
class DefinedDemoElement extends JodsElement {}
const definedDemo: typeof DefinedDemoElement = DefinedDemoElement.define(
  "jods-consumer-demo-defined"
);
const ChainedDemo = class extends JodsElement {}.define(
  "jods-consumer-demo-chained"
);
const chainedDemo: typeof ChainedDemo = ChainedDemo;
const elementCtor: typeof JodsElement = JodsElement;
const elementDefine: typeof JodsElement.define = JodsElement.define;
const ancestorByCtor: DefinedDemoElement = ancestor(
  document.body,
  DefinedDemoElement
);
const ancestorByCtorOptional: DefinedDemoElement | null = ancestor(
  document.body,
  DefinedDemoElement,
  { optional: true }
);
const ancestorByCtorRequired: DefinedDemoElement = ancestor(
  document.body,
  DefinedDemoElement,
  { optional: false }
);
const ancestorFlag = false as boolean;
const ancestorByCtorFlagged: DefinedDemoElement | null = ancestor(
  document.body,
  DefinedDemoElement,
  { optional: ancestorFlag }
);
const ancestorBySelector: Element = ancestor(document.body, "div");
const ancestorBySelectorOptional: Element | null = ancestor(
  document.body,
  "div",
  { optional: true }
);
const ancestorBySelectorRequired: Element = ancestor(document.body, "div", {
  optional: false,
});
const ancestorBySelectorFlagged: Element | null = ancestor(document.body, "div", {
  optional: ancestorFlag,
});
void ancestorByCtor;
void ancestorByCtorOptional;
void ancestorByCtorRequired;
void ancestorByCtorFlagged;
void ancestorBySelector;
void ancestorBySelectorOptional;
void ancestorBySelectorRequired;
void ancestorBySelectorFlagged;

const div: HTMLDivElement = h("div", { id: "app" }, "hello");
const view: HtmlResult = html`<p>${count}</p>`;
render(div, view);
reconcileList(
  div,
  [{ id: 1 }],
  (item) => item.id,
  (item, _index, node) => {
    const row = node ?? document.createElement("div");
    row.textContent = String(item.id);
    return row;
  }
);
batch(counter, () => {
  counter.count = 2;
});
beginBatch(counter);
counter.count = 3;
commitBatch();
const batching: boolean = isBatchActive();

const i18nState: I18nState = {
  locale: "en",
  fallback: "en",
  messages: {
    en: {
      hello: "Hello, {name}!",
      items: { one: "{count} item", other: "{count} items" },
    },
  },
};
const translator: Translator = i18n(i18nState);
const greeting: string = translator("hello", { name: "Ada" } satisfies TranslateValues);
const formatted: string = translator.currency(9.99, "USD");

const reactHook: typeof useJodsReact = useJodsReact;
const preactHook: typeof useJodsPreact = useJodsPreact;
const schema = j.object({ count: j.number() });

type _Count = Expect<Equal<typeof count, number>>;
type _Label = Expect<Equal<typeof label, string>>;
type _Doubled = Expect<Equal<typeof doubledValue, number>>;
type _Stop = Expect<Equal<typeof stop, () => void>>;
type _HistoryIndex = Expect<Equal<typeof historyIndex, number>>;
type _Div = Expect<Equal<typeof div, HTMLDivElement>>;
type _View = Expect<Equal<typeof view, HtmlResult>>;

void persisted;
void stopLocal;
void stopSession;
void stopIndexedDB;
void stopSync;
void stopStream;
void definedDemo;
void chainedDemo;
void elementCtor;
void elementDefine;
void reactHook;
void preactHook;
void schema;
void batching;
void greeting;
void formatted;
void change;
void (0 as unknown as _Count);
void (0 as unknown as _Label);
void (0 as unknown as _Doubled);
void (0 as unknown as _Stop);
void (0 as unknown as _HistoryIndex);
void (0 as unknown as _Div);
void (0 as unknown as _View);
