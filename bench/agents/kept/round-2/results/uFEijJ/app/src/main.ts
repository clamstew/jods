import { store } from "jods";
import { persist } from "jods/persist/local";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

// The new page's own key. The old page's key is only read, never written.
const NEW_KEY = "pocket-money-v2";
const OLD_KEY = "pocket-money";

const app = document.querySelector<HTMLDivElement>("#app")!;
const state = store({ children: [] as Child[] });

// ---------- helpers ----------

type Kid = Node | string | false | null | undefined;

// Small DOM builder. Text is never parsed as HTML, so names cannot inject markup.
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...kids: Kid[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("on")) {
      el.addEventListener(key.slice(2), value as EventListener);
    } else if (key in el) {
      (el as any)[key] = value;
    } else {
      el.setAttribute(key, String(value));
    }
  }
  el.append(...kids.filter((k): k is Node | string => k !== false && k !== null && k !== undefined));
  return el;
}

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function money(cents: number): string {
  const abs = Math.abs(cents);
  const text = `$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? `-${text}` : text;
}

function signedMoney(cents: number): string {
  return (cents < 0 ? "-" : "+") + money(Math.abs(cents));
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

function childHash(id: string): string {
  return `#/child/${encodeURIComponent(id)}`;
}

function findChild(id: string): Child | undefined {
  return state.children.find((c) => c.id === id);
}

function findEntry(child: Child, id: string): Entry | undefined {
  return child.entries.find((e) => e.id === id);
}

// Form input: a number above 0, with at most cents precision after rounding.
function parseFormAmount(s: string): number | null {
  const value = Number(s.trim());
  if (!Number.isFinite(value) || value <= 0) return null;
  const cents = Math.round(value * 100);
  if (cents <= 0 || !Number.isSafeInteger(cents)) return null;
  return cents;
}

// ---------- storage ----------

function readItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function isEntry(x: any): x is Entry {
  return x != null && typeof x.id === "string" && typeof x.text === "string" && Number.isSafeInteger(x.cents);
}

function isChild(x: any): x is Child {
  return (
    x != null &&
    typeof x.id === "string" &&
    typeof x.name === "string" &&
    Array.isArray(x.entries) &&
    x.entries.every(isEntry)
  );
}

// The old page writes amounts as text such as "5.00" or "-2.50".
function parseOldAmount(s: string): number | null {
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

// Keys of the top-level JSON object, in the order they are written. A JS object
// lists numeric-looking keys first, so the order has to be read from the text.
// Only called on text that JSON.parse has already accepted.
function keysInOrder(json: string): string[] {
  const keys: string[] = [];
  let depth = 0;
  for (let i = 0; i < json.length; i++) {
    const c = json[i];
    if (c === "{" || c === "[") {
      depth++;
    } else if (c === "}" || c === "]") {
      depth--;
    } else if (c === '"') {
      let end = i + 1;
      while (end < json.length && json[end] !== '"') end += json[end] === "\\" ? 2 : 1;
      if (depth === 1) {
        let after = end + 1;
        while (after < json.length && /\s/.test(json[after])) after++;
        if (json[after] === ":") keys.push(JSON.parse(json.slice(i, end + 1)) as string);
      }
      i = end;
    }
  }
  return keys;
}

// Reads the old page's data. Anything damaged gives no children at all.
function readOldChildren(): Child[] {
  const raw = readItem(OLD_KEY);
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return [];
    const data = parsed as Record<string, unknown>;
    const children: Child[] = [];
    const seen = new Set<string>();
    for (const name of keysInOrder(raw)) {
      if (seen.has(name)) continue;
      seen.add(name);
      const pairs = data[name];
      if (!Array.isArray(pairs)) return [];
      const entries: Entry[] = [];
      for (const pair of pairs) {
        if (
          !Array.isArray(pair) ||
          pair.length !== 2 ||
          typeof pair[0] !== "string" ||
          typeof pair[1] !== "string"
        ) {
          return [];
        }
        const cents = parseOldAmount(pair[1]);
        if (cents === null) return [];
        entries.push({ id: newId(), text: pair[0], cents });
      }
      children.push({ id: newId(), name, entries });
    }
    return children;
  } catch {
    return [];
  }
}

// ---------- actions ----------

function addChild(field: HTMLInputElement): void {
  const name = field.value.trim();
  if (name === "" || state.children.some((c) => c.name === name)) return;
  field.value = "";
  state.children.push({ id: newId(), name, entries: [] });
}

function removeEntry(childId: string, entryId: string): void {
  const child = findChild(childId);
  if (!child) return;
  const index = child.entries.findIndex((e) => e.id === entryId);
  if (index >= 0) child.entries.splice(index, 1);
}

// replace, not push: Back does not return to the form after Save or Cancel.
function go(hash: string): void {
  location.replace(hash);
  render();
}

// ---------- views ----------

function childrenView(): HTMLElement {
  const total = state.children.reduce((sum, c) => sum + balance(c), 0);
  const nameField = h("input", { id: "new-child-name", type: "text", autocomplete: "off" });
  return h(
    "div",
    {},
    h("h1", {}, "Pocket money"),
    h(
      "ul",
      { "aria-label": "Children" },
      ...state.children.map((c) =>
        h("li", {}, h("a", { href: childHash(c.id) }, c.name), " ", h("span", {}, money(balance(c))))
      )
    ),
    h("p", {}, `All together: ${money(total)}`),
    h(
      "form",
      {
        onsubmit: (e: Event) => {
          e.preventDefault();
          addChild(nameField);
        },
      },
      h("label", { for: "new-child-name" }, "New child"),
      " ",
      nameField,
      " ",
      h("button", { type: "submit" }, "Add")
    )
  );
}

function childView(child: Child): HTMLElement {
  const base = childHash(child.id);
  const newestFirst = [...child.entries].reverse();
  return h(
    "div",
    {},
    h("h1", {}, child.name),
    h("p", {}, `Balance: ${money(balance(child))}`),
    h("p", {}, h("a", { href: `${base}/new` }, "New entry")),
    h(
      "ul",
      { "aria-label": "Entries" },
      ...newestFirst.map((e) =>
        h(
          "li",
          {},
          h("span", {}, e.text),
          " ",
          h("span", {}, signedMoney(e.cents)),
          " ",
          h("a", { href: `${base}/entry/${encodeURIComponent(e.id)}` }, "Change"),
          " ",
          h("button", { type: "button", onclick: () => removeEntry(child.id, e.id) }, "Remove")
        )
      )
    ),
    h("p", {}, h("a", { href: "#/" }, "All children"))
  );
}

// entry === null means a new entry.
function formView(child: Child, entry: Entry | null): HTMLElement {
  const childId = child.id;
  const entryId = entry?.id ?? null;
  const spends = entry !== null && entry.cents < 0;

  const whatFor = h("input", { id: "what-for", type: "text", value: entry?.text ?? "" });
  const amountField = h("input", {
    id: "amount",
    type: "text",
    inputmode: "decimal",
    value: entry ? (Math.abs(entry.cents) / 100).toFixed(2) : "",
  });
  const getsBox = h("input", { id: "kind-gets", type: "radio", name: "kind", value: "gets", checked: !spends });
  const spendsBox = h("input", { id: "kind-spends", type: "radio", name: "kind", value: "spends", checked: spends });
  const error = h("p", { role: "alert", class: "error" });

  const save = (e: Event) => {
    e.preventDefault();
    const what = whatFor.value.trim();
    const cents = parseFormAmount(amountField.value);
    if (what === "" || cents === null) {
      error.textContent = "Please fill in both fields";
      return;
    }
    const signed = spendsBox.checked ? -cents : cents;
    const live = findChild(childId);
    if (live) {
      if (entryId === null) {
        live.entries.push({ id: newId(), text: what, cents: signed });
      } else {
        const target = findEntry(live, entryId);
        if (target) {
          target.text = what;
          target.cents = signed;
        }
      }
    }
    go(childHash(childId));
  };

  return h(
    "div",
    {},
    h(
      "form",
      { novalidate: true, onsubmit: save },
      h(
        "fieldset",
        {},
        getsBox,
        " ",
        h("label", { for: "kind-gets" }, "Gets"),
        " ",
        spendsBox,
        " ",
        h("label", { for: "kind-spends" }, "Spends")
      ),
      h("p", {}, h("label", { for: "what-for" }, "What for"), " ", whatFor),
      h("p", {}, h("label", { for: "amount" }, "Amount"), " ", amountField),
      error,
      h(
        "p",
        {},
        h("button", { type: "submit" }, "Save"),
        " ",
        h("button", { type: "button", onclick: () => go(childHash(childId)) }, "Cancel")
      )
    ),
    h("p", {}, h("a", { href: "#/" }, "All children"))
  );
}

function missingView(): HTMLElement {
  return h("div", {}, h("p", {}, "There is nothing here"), h("p", {}, h("a", { href: "#/" }, "All children")));
}

function currentView(): HTMLElement {
  let parts: string[];
  try {
    parts = location.hash
      .replace(/^#/, "")
      .split("/")
      .filter((p) => p !== "")
      .map((p) => decodeURIComponent(p));
  } catch {
    return missingView();
  }
  if (parts.length === 0) return childrenView();

  const child = parts[0] === "child" && parts[1] !== undefined ? findChild(parts[1]) : undefined;
  if (child) {
    if (parts.length === 2) return childView(child);
    if (parts.length === 3 && parts[2] === "new") return formView(child, null);
    if (parts.length === 4 && parts[2] === "entry") {
      const entry = findEntry(child, parts[3]);
      if (entry) return formView(child, entry);
    }
  }
  return missingView();
}

function render(): void {
  // Keep the keyboard focus on a field that is drawn again, such as "New child" after Add.
  const focusId = document.activeElement?.id ?? "";
  app.replaceChildren(currentView());
  if (focusId) document.getElementById(focusId)?.focus();
}

// ---------- start ----------

// Migration runs once: only when the new key has never been written.
const migrating = readItem(NEW_KEY) === null;

persist(state, NEW_KEY, {
  validate: (stored: any) => stored != null && Array.isArray(stored.children) && stored.children.every(isChild),
});

if (migrating) {
  state.children = readOldChildren();
}

window.addEventListener("hashchange", render);
state.subscribe(render);
