/**
 * Consumer fixture for published `jods` types.
 * Instantiated as `.mts` (ESM) and `.cts` (CJS) by check-consumer-types.mjs.
 */
import { store, computed, onUpdate } from "jods";
import { diff, type DiffResult } from "jods/diff";
import { history } from "jods/history";
import { persist } from "jods/persist";
import { persist as persistShared, sync, type Link, type Stop } from "jods/live";
import { persist as persistFile, serve, type ServeOptions } from "jods/live/server";
import { stream } from "jods/stream";
import { JodsElement, define, ancestor } from "jods/element";
import { h } from "jods/h";
import { html, render, type HtmlResult } from "jods/html";
import * as web from "jods/web";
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
export type SameElement = Expect<Equal<typeof web.JodsElement, typeof JodsElement>>;
export type SameStore = Expect<Equal<typeof web.store, typeof store>>;
export type SameTemplate = Expect<Equal<typeof web.html, typeof html>>;
web.define("short-form", { size: 40, user: null as { name: string } | null }, ({ size, user }) => web.html`${size.toFixed()} ${user?.name}`);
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

const stopPersist: () => void = persist(counter, "counter");
const stopSession: () => void = persist(counter, "counter", sessionStorage);
const isSaved: boolean = persist(counter, "counter").open;
const stopShared: () => void = persistShared(counter, "counter");
const link: Link = {
  send(_text) {},
  addEventListener(_type, _fn) {},
};
const place: Link = new BroadcastChannel("counter");
const socketLink: Link = new WebSocket("ws://localhost");
const stopSync: Stop = sync(counter, "/live");
const stopLink: Stop = sync(counter, () => link);
const waiting: number = stopSync.waiting;
const connected: boolean = stopSync.open;
const stopFile: () => void = persistFile(counter, "counter.jsonl");
const rules: ServeOptions = {
  canWrite: (path, value) => path[0] !== "label" && value !== undefined,
};
const stopServe: () => void = serve(counter, link, rules);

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
// Only the language is in the store. The keys of the languages that are there from the start have types
const typed = i18n(store({ locale: "en" }), { en: { cart: { items: { one: "{count} item", other: "{count} items" } } }, es: async () => ({}) });
const items: string = typed("cart.items", { count: 2 });
// @ts-expect-error a typing mistake in the key
typed("cart.itms");
const price = (t: Translator, n: number): string => t.currency(n, "USD"); // a helper takes both
const prices: string = price(typed, 1) + price(translator, 1);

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

void stopPersist;
void stopLink;
void stopFile;
void stopServe;
void place;
void socketLink;
void waiting;
void connected;
void stopSession;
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
void items;
void prices;
void change;
void (0 as unknown as _Count);
void (0 as unknown as _Label);
void (0 as unknown as _Doubled);
void (0 as unknown as _Stop);
void (0 as unknown as _HistoryIndex);
void (0 as unknown as _Div);
void (0 as unknown as _View);
