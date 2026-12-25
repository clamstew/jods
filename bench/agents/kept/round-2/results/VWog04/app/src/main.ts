import { store } from "jods";

// The old page's data stays under OLD_KEY and is only read, never written.
const OLD_KEY = "pocket-money";
const NEW_KEY = "pocket-money-v2";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

const state = store({ children: [] as Child[] });
const app = document.querySelector<HTMLElement>("#app")!;

// ---------- small helpers ----------

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function mk<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...kids);
  return node;
}

function link(href: string, text: string): HTMLAnchorElement {
  return mk("a", { href }, text);
}

// "$12.50", "-$2.50"
function money(cents: number): string {
  const abs = Math.abs(cents);
  const sign = cents < 0 ? "-" : "";
  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

// "+$5.00", "-$2.50"
function signedMoney(cents: number): string {
  return (cents < 0 ? "-" : "+") + money(Math.abs(cents));
}

// "2.50" for an input field
function plainAmount(cents: number): string {
  const abs = Math.abs(cents);
  return `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

// Returns cents above 0, or null if the text is not such a number.
function parseAmount(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) return null;
  return cents;
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

function isObj(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

// ---------- storage ----------

function readItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage full or blocked: the page works on without saving.
  }
}

function serialize(children: Child[]): string {
  return JSON.stringify({
    version: 1,
    children: children.map((c) => ({
      id: c.id,
      name: c.name,
      entries: c.entries.map((e) => ({ id: e.id, text: e.text, cents: e.cents })),
    })),
  });
}

// Reads the data of the new page. Returns null if it is damaged.
function parseSaved(raw: string): Child[] | null {
  const data: unknown = JSON.parse(raw);
  if (!isObj(data) || !Array.isArray(data.children)) return null;
  const out: Child[] = [];
  for (const c of data.children) {
    if (!isObj(c) || typeof c.id !== "string" || typeof c.name !== "string" || !Array.isArray(c.entries)) {
      return null;
    }
    const entries: Entry[] = [];
    for (const e of c.entries) {
      if (!isObj(e) || typeof e.id !== "string" || typeof e.text !== "string" || typeof e.cents !== "number") {
        return null;
      }
      if (!Number.isSafeInteger(e.cents)) return null;
      entries.push({ id: e.id, text: e.text, cents: e.cents });
    }
    out.push({ id: c.id, name: c.name, entries });
  }
  return out;
}

// Index right after a JSON string that starts at s[i] === '"'.
function endOfString(s: string, i: number): number {
  let j = i + 1;
  while (s[j] !== '"') j += s[j] === "\\" ? 2 : 1;
  return j + 1;
}

// Index right after the JSON value that starts at s[i]. Assumes valid JSON.
function endOfValue(s: string, i: number): number {
  const c = s[i];
  if (c === '"') return endOfString(s, i);
  if (c === "{" || c === "[") {
    let depth = 0;
    let j = i;
    for (;;) {
      const ch = s[j];
      if (ch === '"') {
        j = endOfString(s, j);
        continue;
      }
      if (ch === "{" || ch === "[") depth++;
      if (ch === "}" || ch === "]") {
        depth--;
        if (depth === 0) return j + 1;
      }
      j++;
    }
  }
  let j = i;
  while (j < s.length && !",}] \t\r\n".includes(s[j])) j++;
  return j;
}

// The top-level keys of a valid JSON object, in the order they are written.
// (JSON.parse would put "2" before "Mia", which changes the order of the children.)
function topLevelEntries(raw: string): { key: string; value: string }[] {
  const skipWs = (i: number) => {
    while (" \t\r\n".includes(raw[i] ?? "x") && i < raw.length) i++;
    return i;
  };
  const out: { key: string; value: string }[] = [];
  let i = skipWs(raw.indexOf("{") + 1);
  while (i < raw.length && raw[i] !== "}") {
    if (raw[i] === ",") {
      i = skipWs(i + 1);
      continue;
    }
    const keyEnd = endOfString(raw, i);
    const key = JSON.parse(raw.slice(i, keyEnd)) as string;
    i = skipWs(keyEnd);
    i = skipWs(i + 1); // skip the ':'
    const valEnd = endOfValue(raw, i);
    out.push({ key, value: raw.slice(i, valEnd) });
    i = skipWs(valEnd);
  }
  return out;
}

// Reads the data of the old page. Returns null if it cannot be used.
function parseOld(raw: string): Child[] | null {
  const data: unknown = JSON.parse(raw);
  if (!isObj(data)) return null;
  const out: Child[] = [];
  for (const { key, value } of topLevelEntries(raw)) {
    const list: unknown = JSON.parse(value);
    if (!Array.isArray(list)) return null;
    const entries: Entry[] = [];
    for (const item of list as unknown[]) {
      if (!Array.isArray(item)) return null;
      const [text, amount] = item as unknown[];
      if (typeof text !== "string" || typeof amount !== "string") return null;
      const n = Number(amount.trim());
      if (amount.trim() === "" || !Number.isFinite(n)) return null;
      const cents = Math.round(n * 100);
      if (!Number.isSafeInteger(cents)) return null;
      entries.push({ id: newId(), text, cents });
    }
    out.push({ id: newId(), name: key, entries });
  }
  return out;
}

// Loads the children. The first time (no new data yet) it takes over the old page's data,
// and writes the new data at once, so that this happens only once.
function load(): Child[] {
  const saved = readItem(NEW_KEY);
  if (saved !== null) {
    try {
      return parseSaved(saved) ?? [];
    } catch {
      return [];
    }
  }
  let children: Child[] = [];
  const old = readItem(OLD_KEY);
  if (old !== null) {
    try {
      children = parseOld(old) ?? [];
    } catch {
      children = [];
    }
  }
  writeItem(NEW_KEY, serialize(children));
  return children;
}

// Call after every change: saves and draws the page again.
function commit(): void {
  writeItem(NEW_KEY, serialize(state.children));
  render();
}

// ---------- routing ----------

type Route =
  | { view: "list" }
  | { view: "child"; child: Child }
  | { view: "form"; child: Child; entry: Entry | null }
  | { view: "missing" };

function route(): Route {
  const parts = location.hash.replace(/^#/, "").split("/").filter((p) => p !== "");
  if (parts.length === 0) return { view: "list" };
  if (parts[0] !== "child" || parts.length < 2) return { view: "missing" };
  const child = state.children.find((c) => c.id === parts[1]);
  if (!child) return { view: "missing" };
  if (parts.length === 2) return { view: "child", child };
  if (parts.length === 3 && parts[2] === "new") return { view: "form", child, entry: null };
  if (parts.length === 4 && parts[2] === "entry") {
    const entry = child.entries.find((e) => e.id === parts[3]);
    if (entry) return { view: "form", child, entry };
  }
  return { view: "missing" };
}

// ---------- views ----------

function listView(): Node[] {
  const total = state.children.reduce((sum, c) => sum + balance(c), 0);
  const ul = mk("ul", { "aria-label": "Children" });
  for (const c of state.children) {
    ul.append(mk("li", {}, link(`#/child/${c.id}`, c.name), " ", mk("span", {}, money(balance(c)))));
  }

  const input = mk("input", { id: "new-child", type: "text" });
  const error = mk("p", { class: "error", role: "alert" });
  const form = mk(
    "form",
    {},
    mk("label", { for: "new-child" }, "New child"),
    " ",
    input,
    " ",
    mk("button", { type: "submit" }, "Add"),
  );
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = input.value.trim();
    if (name === "" || state.children.some((c) => c.name === name)) {
      error.textContent = name === "" ? "Please type a name" : "This name is there already";
      return;
    }
    state.children.push({ id: newId(), name, entries: [] });
    commit();
    document.querySelector<HTMLInputElement>("#new-child")?.focus();
  });

  return [
    mk("h1", {}, "Pocket money"),
    ul,
    mk("p", {}, `All together: ${money(total)}`),
    form,
    error,
  ];
}

function childView(child: Child): Node[] {
  const ul = mk("ul", { "aria-label": "Entries" });
  for (const e of [...child.entries].reverse()) {
    const remove = mk("button", { type: "button" }, "Remove");
    remove.addEventListener("click", () => {
      child.entries = child.entries.filter((x) => x.id !== e.id);
      commit();
    });
    ul.append(
      mk(
        "li",
        {},
        mk("span", {}, e.text),
        " ",
        mk("span", {}, signedMoney(e.cents)),
        " ",
        link(`#/child/${child.id}/entry/${e.id}`, "Change"),
        " ",
        remove,
      ),
    );
  }
  return [
    mk("h1", {}, child.name),
    mk("p", {}, `Balance: ${money(balance(child))}`),
    mk("p", {}, link(`#/child/${child.id}/new`, "New entry")),
    ul,
  ];
}

function formView(child: Child, entry: Entry | null): Node[] {
  const error = mk("p", { class: "error", role: "alert" });
  const spends = entry !== null && entry.cents < 0;

  const gets = mk("input", { type: "radio", name: "kind", value: "in", ...(spends ? {} : { checked: "" }) });
  const spendsInput = mk("input", { type: "radio", name: "kind", value: "out", ...(spends ? { checked: "" } : {}) });
  const text = mk("input", { type: "text", name: "text", value: entry?.text ?? "" });
  const amount = mk("input", {
    type: "text",
    name: "amount",
    inputmode: "decimal",
    value: entry ? plainAmount(entry.cents) : "",
  });

  const form = mk(
    "form",
    {},
    mk("p", {}, mk("label", {}, gets, " Gets"), " ", mk("label", {}, spendsInput, " Spends")),
    mk("p", {}, mk("label", {}, "What for ", text)),
    mk("p", {}, mk("label", {}, "Amount ", amount)),
    mk("p", {}, mk("button", { type: "submit" }, "Save"), " ", mk("button", { type: "button", id: "cancel" }, "Cancel")),
    error,
  );

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const what = text.value.trim();
    const cents = parseAmount(amount.value);
    if (what === "" || cents === null) {
      error.textContent = "Please fill in both fields";
      return;
    }
    const signed = spendsInput.checked ? -cents : cents;
    if (entry) {
      entry.text = what;
      entry.cents = signed;
    } else {
      child.entries.push({ id: newId(), text: what, cents: signed });
    }
    commit();
    location.replace(`#/child/${child.id}`);
    render();
  });

  form.querySelector<HTMLButtonElement>("#cancel")!.addEventListener("click", () => {
    location.replace(`#/child/${child.id}`);
    render();
  });

  return [mk("h1", {}, child.name), form];
}

function missingView(): Node[] {
  return [mk("h1", {}, "There is nothing here"), mk("p", {}, link("#/", "All children"))];
}

function render(): void {
  const r = route();
  let nodes: Node[];
  switch (r.view) {
    case "list":
      nodes = listView();
      break;
    case "child":
      nodes = [...childView(r.child), mk("p", {}, link("#/", "All children"))];
      break;
    case "form":
      nodes = [...formView(r.child, r.entry), mk("p", {}, link("#/", "All children"))];
      break;
    case "missing":
      nodes = missingView();
      break;
  }
  app.replaceChildren(...nodes);
}

// ---------- start ----------

state.children = load();
render();
window.addEventListener("hashchange", render);
