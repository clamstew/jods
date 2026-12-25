import { store } from "jods";
import { persist } from "jods/persist/local";

// ---------- Data ----------

type Entry = { id: string; text: string; cents: number }; // oldest first
type Child = { id: string; name: string; entries: Entry[] }; // in the order they were added

// The old page's key. It is only read, never written.
const OLD_KEY = "pocket-money";
// The new page's own key.
const KEY = "pocket-money-v2";

const data = store({ children: [] as Child[] });

let counter = 0;
function newId(): string {
  counter++;
  return (
    Date.now().toString(36) +
    counter.toString(36) +
    Math.random().toString(36).slice(2, 8)
  );
}

// ---------- Migration from the old page ----------

// Keys of the top-level object, in the order they are written. JSON.parse would
// move keys like "2024" to the front, so the order is read from the text.
function topLevelKeys(src: string): string[] {
  const keys: string[] = [];
  let depth = 0;
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== '"') {
        if (src[j] === "\\") j++;
        j++;
      }
      if (depth === 1) {
        let k = j + 1;
        while (k < src.length && /\s/.test(src[k])) k++;
        if (src[k] === ":") keys.push(JSON.parse(src.slice(i, j + 1)));
      }
      i = j + 1;
      continue;
    }
    if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") depth--;
    i++;
  }
  return [...new Set(keys)];
}

// "5.00" or "-2.50" -> cents. Anything else is null.
function oldAmountToCents(s: string): number | null {
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

// Returns [] when the text is not usable. Broken children or entries are skipped.
function readOld(raw: string): Child[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return [];
  }
  const obj = parsed as Record<string, unknown>;

  const children: Child[] = [];
  for (const name of topLevelKeys(raw)) {
    if (!Object.hasOwn(obj, name)) continue;
    const list = obj[name];
    if (!Array.isArray(list)) continue;

    const entries: Entry[] = [];
    for (const item of list) {
      if (!Array.isArray(item) || item.length !== 2) continue;
      const [text, amount] = item;
      if (typeof text !== "string" || typeof amount !== "string") continue;
      const cents = oldAmountToCents(amount);
      if (cents === null) continue;
      entries.push({ id: newId(), text, cents });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

// Runs once: when the new key does not exist yet, it is written from the old data.
// After that the new key is used, even if it is empty or damaged.
function migrate(): void {
  try {
    if (localStorage.getItem(KEY) !== null) return;
    const raw = localStorage.getItem(OLD_KEY);
    const children = raw === null ? [] : readOld(raw);
    localStorage.setItem(KEY, JSON.stringify({ children }));
  } catch {
    // Storage blocked or full: start without the old data.
  }
}

function isObj(v: any): boolean {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isData(v: any): boolean {
  return (
    isObj(v) &&
    Array.isArray(v.children) &&
    v.children.every(
      (c: any) =>
        isObj(c) &&
        typeof c.id === "string" &&
        typeof c.name === "string" &&
        Array.isArray(c.entries) &&
        c.entries.every(
          (e: any) =>
            isObj(e) &&
            typeof e.id === "string" &&
            typeof e.text === "string" &&
            Number.isSafeInteger(e.cents),
        ),
    )
  );
}

// ---------- Money and input ----------

function money(cents: number): string {
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const part = String(abs % 100).padStart(2, "0");
  return `${cents < 0 ? "-" : ""}$${whole}.${part}`;
}

function signed(cents: number): string {
  return cents > 0 ? `+${money(cents)}` : money(cents);
}

function balance(c: Child): number {
  return c.entries.reduce((sum, e) => sum + e.cents, 0);
}

// What the user types: dollars, above 0, at most 2 decimals. Otherwise null.
function parseAmount(s: string): number | null {
  const t = s.trim();
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

// ---------- Routing ----------

type Route =
  | { name: "list" }
  | { name: "child"; childId: string }
  | { name: "new"; childId: string }
  | { name: "entry"; childId: string; entryId: string }
  | { name: "missing" };

function parseRoute(hash: string): Route {
  const parts = hash
    .replace(/^#/, "")
    .split("/")
    .filter((p) => p !== "");
  if (parts.length === 0) return { name: "list" };
  if (parts[0] !== "child" || parts.length < 2) return { name: "missing" };
  const childId = parts[1];
  if (parts.length === 2) return { name: "child", childId };
  if (parts.length === 3 && parts[2] === "new") return { name: "new", childId };
  if (parts.length === 4 && parts[2] === "entry") {
    return { name: "entry", childId, entryId: parts[3] };
  }
  return { name: "missing" };
}

function findChild(id: string): Child | undefined {
  return data.children.find((c) => c.id === id);
}

// ---------- Small DOM helper ----------

type Attr = string | boolean | ((ev: Event) => void);
type Kid = Node | string | false | null | undefined;

// Attribute names starting with "on" are event listeners: onclick, onsubmit...
function h(tag: string, attrs: Record<string, Attr>, ...kids: Kid[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, "");
    else if (v !== false) el.setAttribute(k, v);
  }
  for (const kid of kids) {
    if (kid === false || kid == null) continue;
    el.append(typeof kid === "string" ? document.createTextNode(kid) : kid);
  }
  return el;
}

// ---------- Views ----------

const app = document.querySelector<HTMLDivElement>("#app")!;

function allChildrenLink(): HTMLElement {
  return h("p", {}, h("a", { href: "#/" }, "All children"));
}

function missingView(): HTMLElement {
  return h(
    "main",
    {},
    h("p", {}, "There is nothing here"),
    allChildrenLink(),
  );
}

function listView(): HTMLElement {
  const items = data.children.map((c) =>
    h(
      "li",
      {},
      h("a", { href: `#/child/${c.id}` }, c.name),
      " ",
      h("span", {}, money(balance(c))),
    ),
  );
  const total = data.children.reduce((sum, c) => sum + balance(c), 0);
  return h(
    "main",
    {},
    h("h1", {}, "Pocket money"),
    h("ul", { "aria-label": "Children" }, ...items),
    h(
      "form",
      { onsubmit: addChild },
      h(
        "label",
        {},
        "New child ",
        h("input", { id: "new-child", type: "text", autocomplete: "off" }),
      ),
      " ",
      h("button", { type: "submit" }, "Add"),
    ),
    h("p", {}, `All together: ${money(total)}`),
  );
}

function addChild(ev: Event): void {
  ev.preventDefault();
  const input = document.querySelector<HTMLInputElement>("#new-child")!;
  const name = input.value.trim();
  // Blank or already there: nothing is added, and the text stays for correction.
  if (name === "" || data.children.some((c) => c.name === name)) {
    input.focus();
    return;
  }
  data.children.push({ id: newId(), name, entries: [] });
  render();
  document.querySelector<HTMLInputElement>("#new-child")?.focus();
}

function removeEntry(childId: string, entryId: string): void {
  const c = findChild(childId);
  if (!c) return;
  const i = c.entries.findIndex((e) => e.id === entryId);
  if (i >= 0) c.entries.splice(i, 1);
  render();
}

function childView(c: Child): HTMLElement {
  const newestFirst = [...c.entries].reverse();
  const rows = newestFirst.map((e) =>
    h(
      "li",
      {},
      h("span", {}, e.text),
      " ",
      h("span", {}, signed(e.cents)),
      " ",
      h("a", { href: `#/child/${c.id}/entry/${e.id}` }, "Change"),
      " ",
      h("button", { type: "button", onclick: () => removeEntry(c.id, e.id) }, "Remove"),
    ),
  );
  return h(
    "main",
    {},
    allChildrenLink(),
    h("h1", {}, c.name),
    h("p", {}, `Balance: ${money(balance(c))}`),
    h("p", {}, h("a", { href: `#/child/${c.id}/new` }, "New entry")),
    h("ul", { "aria-label": "Entries" }, ...rows),
  );
}

// The form's state while it is open. Kept outside the store, so it is not saved.
type Draft = { key: string; gets: boolean; what: string; amount: string; error: boolean };
let draft: Draft | null = null;

function formView(c: Child, e: Entry | null): HTMLElement {
  const key = location.hash;
  if (!draft || draft.key !== key) {
    draft = e
      ? {
          key,
          gets: e.cents >= 0,
          what: e.text,
          amount: (Math.abs(e.cents) / 100).toFixed(2),
          error: false,
        }
      : { key, gets: true, what: "", amount: "", error: false };
  }
  const d = draft;

  const save = (ev: Event): void => {
    ev.preventDefault();
    const text = d.what.trim();
    const cents = parseAmount(d.amount);
    if (text === "" || cents === null) {
      d.error = true;
      render();
      return;
    }
    const value = d.gets ? cents : -cents;
    // Replace the form in the history first, so Back does not lead to it again.
    location.replace(`#/child/${c.id}`);
    if (e) {
      e.text = text;
      e.cents = value;
    } else {
      c.entries.push({ id: newId(), text, cents: value });
    }
    draft = null;
    render();
  };

  const cancel = (): void => {
    draft = null;
    location.replace(`#/child/${c.id}`);
    render();
  };

  return h(
    "main",
    {},
    allChildrenLink(),
    h("h1", {}, c.name),
    h(
      "form",
      { onsubmit: save },
      h(
        "label",
        {},
        h("input", {
          type: "radio",
          name: "kind",
          value: "gets",
          checked: d.gets,
          onchange: () => (d.gets = true),
        }),
        " Gets",
      ),
      " ",
      h(
        "label",
        {},
        h("input", {
          type: "radio",
          name: "kind",
          value: "spends",
          checked: !d.gets,
          onchange: () => (d.gets = false),
        }),
        " Spends",
      ),
      h("br", {}),
      h(
        "label",
        {},
        "What for ",
        h("input", {
          type: "text",
          name: "what",
          value: d.what,
          oninput: (ev: Event) => (d.what = (ev.target as HTMLInputElement).value),
        }),
      ),
      h("br", {}),
      h(
        "label",
        {},
        "Amount ",
        h("input", {
          type: "text",
          name: "amount",
          inputmode: "decimal",
          value: d.amount,
          oninput: (ev: Event) => (d.amount = (ev.target as HTMLInputElement).value),
        }),
      ),
      h("br", {}),
      d.error ? h("p", { role: "alert" }, "Please fill in both fields") : false,
      h("button", { type: "submit" }, "Save"),
      " ",
      h("button", { type: "button", onclick: cancel }, "Cancel"),
    ),
  );
}

// ---------- Render ----------

function render(): void {
  const route = parseRoute(location.hash);
  let page: HTMLElement;
  switch (route.name) {
    case "list":
      page = listView();
      break;
    case "child": {
      const c = findChild(route.childId);
      page = c ? childView(c) : missingView();
      break;
    }
    case "new": {
      const c = findChild(route.childId);
      page = c ? formView(c, null) : missingView();
      break;
    }
    case "entry": {
      const c = findChild(route.childId);
      const e = c?.entries.find((x) => x.id === route.entryId);
      page = c && e ? formView(c, e) : missingView();
      break;
    }
    default:
      page = missingView();
  }
  app.replaceChildren(page);
}

// ---------- Start ----------

migrate();
persist(data, KEY, { validate: isData });

window.addEventListener("hashchange", () => {
  draft = null;
  render();
});
data.subscribe(() => render());
