import { json, store } from "jods";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };
type Data = { children: Child[] };

// The new page saves here. The old page's key is only read, once, for the migration.
const NEW_KEY = "pocket-money-2";
const OLD_KEY = "pocket-money";

const app = document.querySelector<HTMLDivElement>("#app")!;

// ---------- helpers ----------

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESCAPES[c]!);
}

// "$12.50", "-$2.50"
function money(cents: number): string {
  const abs = Math.abs(cents);
  const text = `$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? `-${text}` : text;
}

// Entries: "+$5.00", "-$2.50"
function signedMoney(cents: number): string {
  return (cents < 0 ? "-" : "+") + money(Math.abs(cents));
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

// Returns the amount in cents, or null if it is not a number above 0.
function parseAmount(text: string): number | null {
  const t = text.trim().replace(/^\$/, "").trim();
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0 || cents > 1e13) return null;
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

function writeItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage full or blocked: the page goes on without saving.
  }
}

// The top-level keys of a JSON object, in the order they are written.
// (JavaScript objects list numeric-looking keys first, so the order is read from the text.)
function topLevelKeys(raw: string): string[] {
  const keys: string[] = [];
  let depth = 0;
  let i = 0;
  while (i < raw.length) {
    const c = raw[i];
    if (c === '"') {
      let j = i + 1;
      while (j < raw.length && raw[j] !== '"') j += raw[j] === "\\" ? 2 : 1;
      let k = j + 1;
      while (k < raw.length && /\s/.test(raw[k]!)) k++;
      if (depth === 1 && raw[k] === ":") keys.push(JSON.parse(raw.slice(i, j + 1)) as string);
      i = j + 1;
    } else {
      if (c === "{" || c === "[") depth++;
      else if (c === "}" || c === "]") depth--;
      i++;
    }
  }
  return keys;
}

// Reads the old page's data: {"Mia": [["Pocket money", "5.00"], ...], "Ben": []}
// Returns null if it cannot be used.
function migrate(raw: string): Child[] | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isObject(parsed)) return null;
    const names = topLevelKeys(raw);
    if (new Set(names).size !== names.length) return null;
    const children: Child[] = [];
    for (const name of names) {
      const list = parsed[name];
      if (!Array.isArray(list)) return null;
      const entries: Entry[] = [];
      for (const item of list) {
        if (!Array.isArray(item) || item.length !== 2) return null;
        const [text, amount] = item;
        if (typeof text !== "string" || typeof amount !== "string") return null;
        if (!/^-?\d+(\.\d+)?$/.test(amount)) return null;
        const cents = Math.round(Number(amount) * 100);
        if (!Number.isSafeInteger(cents)) return null;
        entries.push({ id: newId(), text, cents });
      }
      children.push({ id: newId(), name, entries });
    }
    return children;
  } catch {
    return null;
  }
}

// Reads what this page saved. Returns null if it is damaged.
function parseNew(raw: string): Data | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isObject(parsed) || parsed.version !== 2 || !Array.isArray(parsed.children)) return null;
    const ids = new Set<string>();
    const children: Child[] = [];
    for (const c of parsed.children) {
      if (!isObject(c) || typeof c.id !== "string" || c.id === "" || typeof c.name !== "string") return null;
      if (!Array.isArray(c.entries) || ids.has(c.id)) return null;
      ids.add(c.id);
      const entries: Entry[] = [];
      for (const e of c.entries) {
        if (!isObject(e) || typeof e.id !== "string" || e.id === "" || typeof e.text !== "string") return null;
        if (!Number.isSafeInteger(e.cents) || ids.has(e.id)) return null;
        ids.add(e.id);
        entries.push({ id: e.id, text: e.text, cents: e.cents as number });
      }
      children.push({ id: c.id, name: c.name, entries });
    }
    return { children };
  } catch {
    return null;
  }
}

function load(): Data {
  const current = readItem(NEW_KEY);
  if (current !== null) {
    const data = parseNew(current);
    if (data) return data;
    // Damaged: keep a copy, then start without it.
    writeItem(NEW_KEY + ".backup", current);
    return { children: [] };
  }
  // First time on this page: take over the old page's children, once.
  const old = readItem(OLD_KEY);
  const migrated = old === null ? null : migrate(old);
  return { children: migrated ?? [] };
}

// ---------- state ----------

const state = store<Data>(load());

function findChild(id: string): Child | undefined {
  return state.children.find((c) => c.id === id);
}

// ---------- routes ----------

type Route =
  | { view: "list" }
  | { view: "child"; child: Child }
  | { view: "new"; child: Child }
  | { view: "entry"; child: Child; entry: Entry }
  | { view: "missing" };

function resolve(): Route {
  const path = location.hash.replace(/^#/, "");
  if (path === "" || path === "/") return { view: "list" };

  let m = /^\/child\/([^/]+)$/.exec(path);
  if (m) {
    const child = findChild(m[1]!);
    return child ? { view: "child", child } : { view: "missing" };
  }

  m = /^\/child\/([^/]+)\/new$/.exec(path);
  if (m) {
    const child = findChild(m[1]!);
    return child ? { view: "new", child } : { view: "missing" };
  }

  m = /^\/child\/([^/]+)\/entry\/([^/]+)$/.exec(path);
  if (m) {
    const child = findChild(m[1]!);
    const entryId = m[2]!;
    const entry = child?.entries.find((e) => e.id === entryId);
    return child && entry ? { view: "entry", child, entry } : { view: "missing" };
  }

  return { view: "missing" };
}

// ---------- views ----------

const ALL_CHILDREN = `<p><a href="#/">All children</a></p>`;

function listView(): string {
  const items = state.children
    .map((c) => {
      const href = `#/child/${esc(c.id)}`;
      return `<li><a href="${href}">${esc(c.name)}</a> ${money(balance(c))}</li>`;
    })
    .join("");
  const total = state.children.reduce((sum, c) => sum + balance(c), 0);
  return `
    <h1>Pocket money</h1>
    <ul aria-label="Children">${items}</ul>
    <p>All together: ${money(total)}</p>
    <form data-form="child">
      <label>New child <input name="name" autocomplete="off"></label>
      <button type="submit">Add</button>
    </form>`;
}

function childView(child: Child): string {
  const cid = esc(child.id);
  // The newest entry is the last one in the list, and it is shown first.
  const items = [...child.entries]
    .reverse()
    .map(
      (e) => `
      <li>${esc(e.text)} <span>${signedMoney(e.cents)}</span>
        <a href="#/child/${cid}/entry/${esc(e.id)}">Change</a>
        <button type="button" data-action="remove" data-child="${cid}" data-entry="${esc(e.id)}">Remove</button>
      </li>`,
    )
    .join("");
  return `
    ${ALL_CHILDREN}
    <h1>${esc(child.name)}</h1>
    <p>Balance: ${money(balance(child))}</p>
    <p><a href="#/child/${cid}/new">New entry</a></p>
    <ul aria-label="Entries">${items}</ul>`;
}

function entryForm(child: Child, entry: Entry | null): string {
  const cid = esc(child.id);
  const spends = entry !== null && entry.cents < 0;
  const text = entry?.text ?? "";
  const amount = entry ? (Math.abs(entry.cents) / 100).toFixed(2) : "";
  const eid = entry ? esc(entry.id) : "";
  return `
    ${ALL_CHILDREN}
    <h1>${esc(child.name)}</h1>
    <form data-form="entry" data-child="${cid}" data-entry="${eid}">
      <label><input type="radio" name="kind" value="gets"${spends ? "" : " checked"}> Gets</label>
      <label><input type="radio" name="kind" value="spends"${spends ? " checked" : ""}> Spends</label>
      <label>What for <input name="text" value="${esc(text)}" autocomplete="off"></label>
      <label>Amount <input name="amount" value="${amount}" inputmode="decimal" autocomplete="off"></label>
      <p class="error" data-message></p>
      <button type="submit">Save</button>
      <button type="button" data-action="cancel" data-child="${cid}">Cancel</button>
    </form>`;
}

function render(): void {
  const route = resolve();
  switch (route.view) {
    case "list":
      app.innerHTML = listView();
      break;
    case "child":
      app.innerHTML = childView(route.child);
      break;
    case "new":
      app.innerHTML = entryForm(route.child, null);
      break;
    case "entry":
      app.innerHTML = entryForm(route.child, route.entry);
      break;
    case "missing":
      app.innerHTML = `<p>There is nothing here</p>${ALL_CHILDREN}`;
      break;
  }
}

// ---------- actions ----------

function addChild(form: HTMLFormElement): void {
  const name = (form.elements.namedItem("name") as HTMLInputElement).value.trim();
  if (!name) return;
  if (state.children.some((c) => c.name === name)) return;
  state.children.push({ id: newId(), name, entries: [] });
}

function saveEntry(form: HTMLFormElement): void {
  const child = findChild(form.dataset.child ?? "");
  const eid = form.dataset.entry ?? "";
  const entry = eid ? child?.entries.find((e) => e.id === eid) : undefined;
  if (!child || (eid && !entry)) {
    render();
    return;
  }

  const text = (form.elements.namedItem("text") as HTMLInputElement).value.trim();
  const amount = parseAmount((form.elements.namedItem("amount") as HTMLInputElement).value);
  const spends = (form.elements.namedItem("kind") as RadioNodeList).value === "spends";
  const message = form.querySelector<HTMLElement>("[data-message]")!;
  if (!text || amount === null) {
    message.textContent = "Please fill in both fields";
    return;
  }

  const cents = spends ? -amount : amount;
  // Replace, not push: Back must not lead to this form again.
  location.replace(`#/child/${child.id}`);
  if (entry) {
    entry.text = text;
    entry.cents = cents;
  } else {
    child.entries.push({ id: newId(), text, cents });
  }
}

// ---------- wiring ----------

app.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target as HTMLFormElement;
  if (form.dataset.form === "child") addChild(form);
  else if (form.dataset.form === "entry") saveEntry(form);
});

app.addEventListener("click", (e) => {
  const button = (e.target as Element).closest<HTMLElement>("[data-action]");
  if (!button) return;
  const cid = button.dataset.child ?? "";
  if (button.dataset.action === "remove") {
    const eid = button.dataset.entry ?? "";
    const child = findChild(cid);
    if (child) child.entries = child.entries.filter((e) => e.id !== eid);
  } else if (button.dataset.action === "cancel") {
    location.replace(`#/child/${cid}`);
    render();
  }
});

state.subscribe(() => {
  writeItem(NEW_KEY, JSON.stringify({ version: 2, children: json(state).children }));
  render();
});

window.addEventListener("hashchange", () => render());
