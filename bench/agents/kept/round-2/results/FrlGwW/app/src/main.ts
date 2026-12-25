import { store } from "jods";

// The old page's data. It is only read here, never written.
const OLD_KEY = "pocket-money";
// This page's own data. Its presence means the old data was already taken over.
const KEY = "pocket-money-app";

// Amounts are whole cents, so no rounding errors build up.
type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] }; // entries: oldest first

const app = document.querySelector<HTMLElement>("#app")!;

// ---------- storage ----------

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage full or blocked: the page keeps working in memory.
  }
}

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function isEntry(x: unknown): x is Entry {
  if (typeof x !== "object" || x === null) return false;
  const e = x as Record<string, unknown>;
  return typeof e.id === "string" && typeof e.text === "string" && typeof e.cents === "number" && Number.isSafeInteger(e.cents);
}

function isChild(x: unknown): x is Child {
  if (typeof x !== "object" || x === null) return false;
  const c = x as Record<string, unknown>;
  return typeof c.id === "string" && typeof c.name === "string" && Array.isArray(c.entries) && c.entries.every(isEntry);
}

function parseChildren(raw: string): Child[] | null {
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null || !Array.isArray((data as { children?: unknown }).children)) return null;
    const children = (data as { children: unknown[] }).children;
    return children.every(isChild) ? children : null;
  } catch {
    return null;
  }
}

const OLD_AMOUNT = /^[+-]?\d+(\.\d+)?$/;

// Reads the old page's format: { "Mia": [["Pocket money", "5.00"], ...], ... }
function migrateOld(raw: string): Child[] | null {
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
    const children: Child[] = [];
    for (const [name, list] of Object.entries(data)) {
      if (!Array.isArray(list)) return null;
      const entries: Entry[] = [];
      for (const item of list) {
        if (!Array.isArray(item) || item.length !== 2 || typeof item[0] !== "string" || typeof item[1] !== "string" || !OLD_AMOUNT.test(item[1])) {
          return null;
        }
        const cents = Math.round(Number(item[1]) * 100);
        if (!Number.isSafeInteger(cents)) return null;
        entries.push({ id: newId(), text: item[0], cents });
      }
      children.push({ id: newId(), name, entries });
    }
    return children;
  } catch {
    return null;
  }
}

// The children at start: this page's data, or else the old page's data once.
function startChildren(): Child[] {
  const current = readStorage(KEY);
  if (current !== null) return parseChildren(current) ?? [];
  const old = readStorage(OLD_KEY);
  if (old !== null) {
    const taken = migrateOld(old);
    if (taken) return taken;
  }
  return [];
}

// ---------- state ----------

const state = store({ children: startChildren(), hash: location.hash });

// Writes only when the text differs, so other tabs are not written to in turn.
function save(): void {
  const text = JSON.stringify({ children: state.children });
  if (readStorage(KEY) !== text) writeStorage(KEY, text);
}

// ---------- helpers ----------

type Handler = (e: Event) => void;

// Small element builder. Keys that start with "on" are event listeners.
function h(
  tag: string,
  attrs: Record<string, string | boolean | Handler> | null,
  ...kids: (Node | string | false | null | undefined)[]
): HTMLElement {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs ?? {})) {
    if (typeof value === "function") node.addEventListener(name.slice(2), value);
    else if (value === true) node.setAttribute(name, "");
    else if (value !== false) node.setAttribute(name, value);
  }
  for (const kid of kids) {
    if (kid !== false && kid !== null && kid !== undefined) node.append(kid);
  }
  return node;
}

function money(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

function signed(cents: number): string {
  return (cents > 0 ? "+" : "") + money(cents);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

// Returns the amount in cents, or null when it is not a number above 0 with at most 2 decimals.
function parseAmount(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

// ---------- routing ----------

type Route = { view: "home" | "child" | "new" | "entry" | "missing"; child?: string; entry?: string };

function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#/, "").split("/").filter(p => p !== "");
  if (parts.length === 0) return { view: "home" };
  if (parts[0] !== "child" || parts.length < 2) return { view: "missing" };
  const child = parts[1];
  if (parts.length === 2) return { view: "child", child };
  if (parts.length === 3 && parts[2] === "new") return { view: "new", child };
  if (parts.length === 4 && parts[2] === "entry") return { view: "entry", child, entry: parts[3] };
  return { view: "missing" };
}

// Goes to an address. With replace, the current history entry is replaced, so Back skips it.
function go(hash: string, replace: boolean): void {
  if (replace) history.replaceState(null, "", hash);
  else location.hash = hash;
  state.hash = location.hash;
}

// ---------- views ----------

function missingView(): HTMLElement {
  return h("div", null,
    h("p", null, h("a", { href: "#/" }, "All children")),
    h("p", null, "There is nothing here"),
  );
}

function homeView(children: Child[]): HTMLElement {
  const total = children.reduce((sum, c) => sum + balance(c), 0);
  return h("div", null,
    h("h1", null, "Pocket money"),
    h("ul", { "aria-label": "Children" },
      ...children.map(c => h("li", null, h("a", { href: `#/child/${c.id}` }, c.name), " ", money(balance(c)))),
    ),
    h("p", null, `All together: ${money(total)}`),
    h("form", { onsubmit: addChild },
      h("label", null, "New child ", h("input", { type: "text", name: "name", id: "new-child" })),
      " ",
      h("button", { type: "submit" }, "Add"),
    ),
  );
}

function addChild(e: Event): void {
  e.preventDefault();
  const input = (e.target as HTMLFormElement).elements.namedItem("name") as HTMLInputElement;
  const name = input.value.trim();
  if (name === "" || state.children.some(c => c.name === name)) return;
  state.children = [...state.children, { id: newId(), name, entries: [] }];
  // The field was redrawn empty; put the cursor back in it.
  document.querySelector<HTMLInputElement>("#new-child")?.focus();
}

function childView(child: Child): HTMLElement {
  const newestFirst = [...child.entries].reverse();
  return h("div", null,
    h("p", null, h("a", { href: "#/" }, "All children")),
    h("h1", null, child.name),
    h("p", null, `Balance: ${money(balance(child))}`),
    h("p", null, h("a", { href: `#/child/${child.id}/new` }, "New entry")),
    h("ul", { "aria-label": "Entries" },
      ...newestFirst.map(en => h("li", null,
        en.text, " ",
        signed(en.cents), " ",
        h("a", { href: `#/child/${child.id}/entry/${en.id}` }, "Change"), " ",
        h("button", { type: "button", onclick: () => removeEntry(child.id, en.id) }, "Remove"),
      )),
    ),
  );
}

function removeEntry(childId: string, entryId: string): void {
  state.children = state.children.map(c =>
    c.id === childId ? { ...c, entries: c.entries.filter(e => e.id !== entryId) } : c,
  );
}

// The form for a new entry (entry === null) or for changing one.
function formView(child: Child, entry: Entry | null): HTMLElement {
  const gets = entry === null || entry.cents > 0;
  const textInput = h("input", { type: "text", name: "text", value: entry?.text ?? "" });
  const amountInput = h("input", {
    type: "text",
    name: "amount",
    inputmode: "decimal",
    value: entry ? (Math.abs(entry.cents) / 100).toFixed(2) : "",
  });
  const message = h("p", { class: "error", role: "alert" });
  return h("div", null,
    h("p", null, h("a", { href: "#/" }, "All children")),
    h("h1", null, child.name),
    h("form", { onsubmit: (e: Event) => saveEntry(e, child.id, entry?.id ?? null) },
      h("p", null,
        h("label", null, h("input", { type: "radio", name: "kind", value: "gets", checked: gets }), " Gets"), " ",
        h("label", null, h("input", { type: "radio", name: "kind", value: "spends", checked: !gets }), " Spends"),
      ),
      h("p", null, h("label", null, "What for ", textInput)),
      h("p", null, h("label", null, "Amount ", amountInput)),
      message,
      h("p", null,
        h("button", { type: "submit" }, "Save"), " ",
        h("button", { type: "button", onclick: () => go(`#/child/${child.id}`, true) }, "Cancel"),
      ),
    ),
  );
}

function saveEntry(e: Event, childId: string, entryId: string | null): void {
  e.preventDefault();
  const form = e.target as HTMLFormElement;
  const fields = form.elements;
  const kind = (fields.namedItem("kind") as RadioNodeList).value;
  const text = (fields.namedItem("text") as HTMLInputElement).value.trim();
  const cents = parseAmount((fields.namedItem("amount") as HTMLInputElement).value);
  if (text === "" || cents === null) {
    const message = form.querySelector<HTMLElement>("p.error");
    if (message) message.textContent = "Please fill in both fields";
    return;
  }
  const amount = kind === "spends" ? -cents : cents;

  const child = state.children.find(c => c.id === childId);
  if (!child || (entryId !== null && !child.entries.some(en => en.id === entryId))) {
    render(); // the child or entry is gone, so show that
    return;
  }

  state.children = state.children.map(c => {
    if (c.id !== childId) return c;
    const entries = entryId === null
      ? [...c.entries, { id: newId(), text, cents: amount }]
      : c.entries.map(en => (en.id === entryId ? { ...en, text, cents: amount } : en)); // same place in the list
    return { ...c, entries };
  });
  go(`#/child/${childId}`, true);
}

function render(): void {
  const children = state.children;
  const route = parseRoute(state.hash);
  if (route.view === "home") {
    app.replaceChildren(homeView(children));
    return;
  }
  const child = children.find(c => c.id === route.child);
  if (!child) {
    app.replaceChildren(missingView());
    return;
  }
  switch (route.view) {
    case "child":
      app.replaceChildren(childView(child));
      return;
    case "new":
      app.replaceChildren(formView(child, null));
      return;
    case "entry": {
      const entry = child.entries.find(en => en.id === route.entry);
      app.replaceChildren(entry ? formView(child, entry) : missingView());
      return;
    }
    default:
      app.replaceChildren(missingView());
  }
}

// ---------- wiring ----------

// Runs now, and after each change of the state: save, then draw.
state.subscribe(() => {
  save();
  render();
});

addEventListener("hashchange", () => {
  state.hash = location.hash;
});

// Another tab changed the data: take it over.
addEventListener("storage", e => {
  if (e.key === KEY) state.children = parseChildren(e.newValue ?? "") ?? [];
});
