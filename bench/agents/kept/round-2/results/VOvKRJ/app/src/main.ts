import { store } from "jods";
import { persist } from "jods/persist/local";

// ---------- Data ----------

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] }; // entries: oldest first
type Data = { children: Child[] };

const NEW_KEY = "pocket-money-v2"; // what this page saves
const OLD_KEY = "pocket-money"; // written by the older page; only read here

let counter = 0;
function newId(): string {
  counter += 1;
  return (
    Date.now().toString(36) +
    counter.toString(36) +
    Math.random().toString(36).slice(2, 8)
  );
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function isData(x: unknown): boolean {
  if (!isRecord(x) || !Array.isArray(x.children)) return false;
  return x.children.every(
    (c) =>
      isRecord(c) &&
      typeof c.id === "string" &&
      typeof c.name === "string" &&
      Array.isArray(c.entries) &&
      c.entries.every(
        (e) =>
          isRecord(e) &&
          typeof e.id === "string" &&
          typeof e.text === "string" &&
          typeof e.cents === "number" &&
          Number.isSafeInteger(e.cents),
      ),
  );
}

// "5.00" -> 500, "-2.50" -> -250. Null if it is not an amount.
function parseOldAmount(s: string): number | null {
  if (!/^[+-]?\d+(\.\d+)?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

// Reads the old page's data. Null if it is missing or cannot be used as a whole.
function parseOld(raw: string | null): Child[] | null {
  if (raw === null) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(data)) return null;
  const children: Child[] = [];
  for (const [name, list] of Object.entries(data)) {
    if (!Array.isArray(list)) return null;
    const entries: Entry[] = [];
    for (const item of list) {
      if (
        !Array.isArray(item) ||
        item.length !== 2 ||
        typeof item[0] !== "string" ||
        typeof item[1] !== "string"
      ) {
        return null;
      }
      const cents = parseOldAmount(item[1]);
      if (cents === null) return null;
      entries.push({ id: newId(), text: item[0], cents });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

// Starting values. The first time this page is opened, the old children are taken over
// and written to the new key at once, so this happens only once.
function loadInitial(): Data {
  try {
    if (localStorage.getItem(NEW_KEY) !== null) return { children: [] };
    const children = parseOld(localStorage.getItem(OLD_KEY)) ?? [];
    localStorage.setItem(NEW_KEY, JSON.stringify({ children }));
    return { children };
  } catch {
    // Storage is blocked or full: work in memory only.
    return { children: [] };
  }
}

const state = store<Data>(loadInitial());
persist(state, NEW_KEY, { validate: isData });

// ---------- Helpers ----------

function findChild(id: string): Child | undefined {
  return state.children.find((c) => c.id === id);
}

function balance(c: Child): number {
  return c.entries.reduce((sum, e) => sum + e.cents, 0);
}

// 1250 -> "$12.50", -250 -> "-$2.50"
function money(cents: number): string {
  const abs = Math.abs(cents);
  const s = `$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? `-${s}` : s;
}

// Entry amounts always carry a sign: "+$5.00" or "-$2.50".
function signed(cents: number): string {
  return (cents < 0 ? "-" : "+") + money(Math.abs(cents));
}

// Text from the form: a number above 0 with up to 2 decimals. Null if invalid.
function parseAmount(s: string): number | null {
  const t = s.trim();
  if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 ? cents : null;
}

function decode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

// ---------- Routes ----------

type Route =
  | { kind: "children" }
  | { kind: "child"; childId: string }
  | { kind: "new"; childId: string }
  | { kind: "entry"; childId: string; entryId: string }
  | { kind: "missing" };

function parseRoute(hash: string): Route {
  const p = hash
    .replace(/^#/, "")
    .split("/")
    .filter((s) => s !== "")
    .map(decode);
  if (p.length === 0) return { kind: "children" };
  if (p[0] !== "child" || p.length < 2) return { kind: "missing" };
  const childId = p[1];
  if (p.length === 2) return { kind: "child", childId };
  if (p.length === 3 && p[2] === "new") return { kind: "new", childId };
  if (p.length === 4 && p[2] === "entry") {
    return { kind: "entry", childId, entryId: p[3] };
  }
  return { kind: "missing" };
}

// ---------- Form draft (kept across re-renders, reset on navigation) ----------

interface Draft {
  key: string; // the hash this draft belongs to
  kind: "in" | "out";
  text: string;
  amount: string;
  error: string;
}

let draft: Draft | null = null;
let newChildName = "";

function formDraft(entry: Entry | null): Draft {
  const key = location.hash;
  if (draft !== null && draft.key === key) return draft;
  draft = entry
    ? {
        key,
        kind: entry.cents < 0 ? "out" : "in",
        text: entry.text,
        amount: (Math.abs(entry.cents) / 100).toFixed(2),
        error: "",
      }
    : { key, kind: "in", text: "", amount: "", error: "" };
  return draft;
}

// ---------- Actions ----------

function addChild(): void {
  const name = newChildName.trim();
  if (name === "" || state.children.some((c) => c.name.trim() === name)) return;
  newChildName = "";
  state.children.push({ id: newId(), name, entries: [] });
  document.querySelector<HTMLInputElement>("#new-child")?.focus();
}

function removeEntry(childId: string, entryId: string): void {
  const child = findChild(childId);
  const index = child?.entries.findIndex((e) => e.id === entryId) ?? -1;
  if (child && index >= 0) child.entries.splice(index, 1);
}

function saveDraft(childId: string, entryId: string | null, d: Draft): void {
  const child = findChild(childId);
  if (!child) {
    render();
    return;
  }
  const text = d.text.trim();
  const cents = parseAmount(d.amount);
  if (text === "" || cents === null) {
    d.error = "Please fill in both fields";
    render();
    return;
  }
  const value = d.kind === "in" ? cents : -cents;
  if (entryId === null) {
    child.entries.push({ id: newId(), text, cents: value });
  } else {
    const entry = child.entries.find((e) => e.id === entryId);
    if (entry) {
      entry.text = text;
      entry.cents = value;
    }
  }
  draft = null;
  // replace, not push: Back must not return to the form
  location.replace(`#/child/${child.id}`);
  render();
}

// ---------- DOM helpers ----------

const app = document.querySelector<HTMLDivElement>("#app")!;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: {
    text?: string;
    attrs?: Record<string, string>;
    on?: Record<string, () => void>;
  } = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (options.text !== undefined) node.textContent = options.text;
  for (const [k, v] of Object.entries(options.attrs ?? {})) {
    node.setAttribute(k, v);
  }
  for (const [ev, fn] of Object.entries(options.on ?? {})) {
    node.addEventListener(ev, fn);
  }
  node.append(...children);
  return node;
}

function allChildrenLink(): Node {
  return el("p", {}, [el("a", { text: "All children", attrs: { href: "#/" } })]);
}

// ---------- Views ----------

function viewChildren(): Node[] {
  const field = el("input", {
    attrs: { id: "new-child", type: "text", autocomplete: "off" },
  });
  field.value = newChildName;
  field.addEventListener("input", () => {
    newChildName = field.value;
  });
  field.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addChild();
    }
  });
  const add = el("button", {
    text: "Add",
    attrs: { type: "button" },
    on: { click: addChild },
  });

  const total = state.children.reduce((sum, c) => sum + balance(c), 0);

  return [
    el("h1", { text: "Pocket money" }),
    el("div", {}, [
      el("label", { text: "New child", attrs: { for: "new-child" } }),
      field,
      add,
    ]),
    el(
      "ul",
      { attrs: { "aria-label": "Children" } },
      state.children.map((c) =>
        el("li", {}, [
          el("a", { text: c.name, attrs: { href: `#/child/${c.id}` } }),
          document.createTextNode(` ${money(balance(c))}`),
        ]),
      ),
    ),
    el("p", { text: `All together: ${money(total)}` }),
  ];
}

function viewChild(child: Child): Node[] {
  const rows = [...child.entries].reverse().map((e) =>
    el("li", {}, [
      el("span", { text: e.text }),
      document.createTextNode(" "),
      el("span", { text: signed(e.cents) }),
      document.createTextNode(" "),
      el("a", { text: "Change", attrs: { href: `#/child/${child.id}/entry/${e.id}` } }),
      document.createTextNode(" "),
      el("button", {
        text: "Remove",
        attrs: { type: "button" },
        on: { click: () => removeEntry(child.id, e.id) },
      }),
    ]),
  );

  return [
    allChildrenLink(),
    el("h1", { text: child.name }),
    el("p", { text: `Balance: ${money(balance(child))}` }),
    el("p", {}, [
      el("a", { text: "New entry", attrs: { href: `#/child/${child.id}/new` } }),
    ]),
    el("ul", { attrs: { "aria-label": "Entries" } }, rows),
  ];
}

function viewForm(child: Child, entry: Entry | null): Node[] {
  const d = formDraft(entry);

  const inRadio = el("input", {
    attrs: { type: "radio", name: "kind", id: "kind-in", value: "in" },
  });
  const outRadio = el("input", {
    attrs: { type: "radio", name: "kind", id: "kind-out", value: "out" },
  });
  inRadio.checked = d.kind === "in";
  outRadio.checked = d.kind === "out";
  inRadio.addEventListener("change", () => {
    d.kind = "in";
  });
  outRadio.addEventListener("change", () => {
    d.kind = "out";
  });

  const what = el("input", { attrs: { type: "text", id: "what-for" } });
  what.value = d.text;
  what.addEventListener("input", () => {
    d.text = what.value;
  });

  const amount = el("input", {
    attrs: { type: "text", id: "amount", inputmode: "decimal" },
  });
  amount.value = d.amount;
  amount.addEventListener("input", () => {
    d.amount = amount.value;
  });

  const save = el("button", {
    text: "Save",
    attrs: { type: "button" },
    on: { click: () => saveDraft(child.id, entry ? entry.id : null, d) },
  });
  const cancel = el("button", {
    text: "Cancel",
    attrs: { type: "button" },
    on: {
      click: () => {
        draft = null;
        location.replace(`#/child/${child.id}`);
        render();
      },
    },
  });

  return [
    allChildrenLink(),
    el("h1", { text: entry ? "Change entry" : "New entry" }),
    el("div", {}, [
      inRadio,
      el("label", { text: "Gets", attrs: { for: "kind-in" } }),
      outRadio,
      el("label", { text: "Spends", attrs: { for: "kind-out" } }),
    ]),
    el("div", {}, [
      el("label", { text: "What for", attrs: { for: "what-for" } }),
      what,
    ]),
    el("div", {}, [
      el("label", { text: "Amount", attrs: { for: "amount" } }),
      amount,
    ]),
    ...(d.error ? [el("p", { text: d.error, attrs: { role: "alert" } })] : []),
    el("div", {}, [save, cancel]),
  ];
}

function viewMissing(): Node[] {
  return [el("p", { text: "There is nothing here" }), allChildrenLink()];
}

function render(): void {
  const route = parseRoute(location.hash);
  let nodes: Node[];
  if (route.kind === "children") {
    nodes = viewChildren();
  } else if (route.kind === "child") {
    const c = findChild(route.childId);
    nodes = c ? viewChild(c) : viewMissing();
  } else if (route.kind === "new") {
    const c = findChild(route.childId);
    nodes = c ? viewForm(c, null) : viewMissing();
  } else if (route.kind === "entry") {
    const c = findChild(route.childId);
    const e = c?.entries.find((x) => x.id === route.entryId);
    nodes = c && e ? viewForm(c, e) : viewMissing();
  } else {
    nodes = viewMissing();
  }
  app.replaceChildren(...nodes);
}

// ---------- Start ----------

window.addEventListener("hashchange", () => {
  draft = null;
  newChildName = "";
  render();
});

// Re-render when the store changes (including changes from other tabs).
state.subscribe(() => render(), { skipInitialCall: true });
render();
