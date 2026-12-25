import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { persist } from "jods/persist/local";

// ---------- Data ----------

type Entry = { id: string; text: string; cents: number }; // cents < 0 means spent
type Child = { id: string; name: string; entries: Entry[] }; // entries: oldest first
type Kind = "gets" | "spends";

const OLD_KEY = "pocket-money"; // written by the older page, never changed here
const NEW_KEY = "pocket-money-app";

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

const state = store({
  children: [] as Child[],
  migrated: false,
});

persist(state, NEW_KEY, {
  validate: (data: any) =>
    !!data &&
    typeof data.migrated === "boolean" &&
    Array.isArray(data.children) &&
    data.children.every(
      (c: any) =>
        !!c &&
        typeof c.id === "string" &&
        typeof c.name === "string" &&
        Array.isArray(c.entries) &&
        c.entries.every(
          (e: any) =>
            !!e && typeof e.id === "string" && typeof e.text === "string" && typeof e.cents === "number",
        ),
    ),
});

// ---------- Migration from the old page (once) ----------

// Keys of a JSON object in the order they are written. JS objects put "1", "2" first,
// so the order is read from the text itself.
function topLevelKeys(text: string): string[] {
  const str = /"(?:[^"\\]|\\.)*"/y;
  const keys: string[] = [];
  const skipWs = (i: number) => {
    while (i < text.length && /\s/.test(text[i]!)) i++;
    return i;
  };
  const skipValue = (start: number): number => {
    let depth = 0;
    let i = start;
    while (i < text.length) {
      const c = text[i];
      if (c === '"') {
        str.lastIndex = i;
        if (!str.exec(text)) throw new Error("bad json");
        i = str.lastIndex;
        continue;
      }
      if (depth === 0 && (c === "," || c === "}")) return i;
      if (c === "{" || c === "[") depth++;
      else if (c === "}" || c === "]") depth--;
      i++;
    }
    throw new Error("bad json");
  };
  let i = skipWs(text.indexOf("{") + 1);
  while (text[i] !== "}") {
    str.lastIndex = i;
    const m = str.exec(text);
    if (!m) throw new Error("bad json");
    keys.push(JSON.parse(m[0]));
    i = skipWs(str.lastIndex); // at ':'
    i = skipWs(i + 1);
    i = skipValue(i);
    i = skipWs(i);
    if (text[i] === ",") i = skipWs(i + 1);
  }
  return keys;
}

// "5.00" -> 500, "-2.50" -> -250. Null if it is not a number.
function parseOldAmount(s: string): number | null {
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
  const n = Math.round(Number(s) * 100);
  return Number.isFinite(n) ? n : null;
}

// Null when the old data is missing, damaged or cannot be used.
function readOldChildren(): Child[] | null {
  let raw: string | null;
  try {
    raw = localStorage.getItem(OLD_KEY);
  } catch {
    return null;
  }
  if (raw === null) return [];
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    const children: Child[] = [];
    for (const name of topLevelKeys(raw)) {
      const list = data[name];
      if (!Array.isArray(list)) return null;
      const entries: Entry[] = [];
      for (const pair of list) {
        if (
          !Array.isArray(pair) ||
          pair.length !== 2 ||
          typeof pair[0] !== "string" ||
          typeof pair[1] !== "string"
        ) {
          return null;
        }
        const cents = parseOldAmount(pair[1]);
        if (cents === null) return null;
        entries.push({ id: newId(), text: pair[0], cents });
      }
      children.push({ id: newId(), name, entries });
    }
    return children;
  } catch {
    return null;
  }
}

if (!state.migrated) {
  state.children = readOldChildren() ?? [];
  state.migrated = true;
}

// ---------- Helpers ----------

function money(cents: number): string {
  const abs = Math.abs(cents);
  const sign = cents < 0 ? "-" : "";
  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

function signed(cents: number): string {
  return (cents < 0 ? "-" : "+") + money(Math.abs(cents));
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

// "12.5" -> 1250. Null if it is not a number above 0.
function parseAmount(s: string): number | null {
  const t = s.trim();
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 ? cents : null;
}

function findChild(id: string): Child | undefined {
  return state.children.find((c) => c.id === id);
}

type Route =
  | { page: "home" }
  | { page: "child"; child: string }
  | { page: "new"; child: string }
  | { page: "entry"; child: string; entry: string }
  | { page: "none" };

function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, "").replace(/\/+$/, "");
  if (path === "") return { page: "home" };
  let m = /^\/child\/([^/]+)$/.exec(path);
  if (m) return { page: "child", child: m[1]! };
  m = /^\/child\/([^/]+)\/new$/.exec(path);
  if (m) return { page: "new", child: m[1]! };
  m = /^\/child\/([^/]+)\/entry\/([^/]+)$/.exec(path);
  if (m) return { page: "entry", child: m[1]!, entry: m[2]! };
  return { page: "none" };
}

const childHash = (id: string) => `#/child/${id}`;

// ---------- Small UI state ----------

const addForm = store({ name: "" });

// The form's fields. Kept here so a render does not put old text back.
// forHash says which form the fields belong to, so they are loaded once per form.
const draft = store({
  forHash: "",
  kind: "gets" as Kind,
  text: "",
  amount: "",
  error: false,
});

function syncDraft(hash: string) {
  const r = parseRoute(hash);
  if (r.page !== "new" && r.page !== "entry") return;
  if (draft.forHash === hash) return;
  const entry =
    r.page === "entry" ? findChild(r.child)?.entries.find((e) => e.id === r.entry) : undefined;
  draft.forHash = hash;
  draft.error = false;
  draft.kind = entry && entry.cents < 0 ? "spends" : "gets";
  draft.text = entry ? entry.text : "";
  draft.amount = entry ? (Math.abs(entry.cents) / 100).toFixed(2) : "";
}

const route = store({ hash: location.hash });
syncDraft(location.hash);
addEventListener("hashchange", () => {
  syncDraft(location.hash);
  route.hash = location.hash;
});

// ---------- Actions ----------

function addChild(e: Event) {
  e.preventDefault();
  const name = addForm.name.trim();
  if (name === "" || state.children.some((c) => c.name === name)) return;
  state.children.push({ id: newId(), name, entries: [] });
  addForm.name = "";
}

function removeEntry(childId: string, entryId: string) {
  const child = findChild(childId);
  if (!child) return;
  const i = child.entries.findIndex((e) => e.id === entryId);
  if (i >= 0) child.entries.splice(i, 1);
}

function saveEntry(e: Event, childId: string, entryId: string | null) {
  e.preventDefault();
  const child = findChild(childId);
  if (!child) return;
  const text = draft.text.trim();
  const amount = parseAmount(draft.amount);
  if (text === "" || amount === null) {
    draft.error = true;
    return;
  }
  const cents = draft.kind === "gets" ? amount : -amount;
  if (entryId === null) {
    child.entries.push({ id: newId(), text, cents });
  } else {
    const entry = child.entries.find((en) => en.id === entryId);
    if (!entry) return;
    entry.text = text;
    entry.cents = cents;
  }
  draft.forHash = "";
  draft.error = false;
  location.replace(childHash(childId));
}

function cancelEntry(childId: string) {
  draft.forHash = "";
  draft.error = false;
  location.replace(childHash(childId));
}

// ---------- Views ----------

const allChildrenLink = () => html`<p><a href="#/">All children</a></p>`;

const nothingHere = () => html`<p>There is nothing here</p>${allChildrenLink()}`;

function homeView() {
  const total = state.children.reduce((sum, c) => sum + balance(c), 0);
  return html`
    <h1>Pocket money</h1>
    <ul aria-label="Children">
      ${state.children.map(
        (c) => html`<li key=${c.id}><a href=${childHash(c.id)}>${c.name}</a> ${money(balance(c))}</li>`,
      )}
    </ul>
    <p>All together: ${money(total)}</p>
    <form @submit=${addChild}>
      <label>New child <input .value=${addForm.name} @input=${(e: Event) => (addForm.name = (e.target as HTMLInputElement).value)} /></label>
      <button>Add</button>
    </form>
  `;
}

function childView(child: Child) {
  const newest = [...child.entries].reverse();
  return html`
    ${allChildrenLink()}
    <h1>${child.name}</h1>
    <p>Balance: ${money(balance(child))}</p>
    <p><a href=${`${childHash(child.id)}/new`}>New entry</a></p>
    <ul aria-label="Entries">
      ${newest.map(
        (en) => html`<li key=${en.id}>
          <span>${en.text}</span> <span>${signed(en.cents)}</span>
          <a href=${`${childHash(child.id)}/entry/${en.id}`}>Change</a>
          <button type="button" @click=${() => removeEntry(child.id, en.id)}>Remove</button>
        </li>`,
      )}
    </ul>
  `;
}

function formView(child: Child, entryId: string | null) {
  return html`
    ${allChildrenLink()}
    <h1>${child.name}</h1>
    <form @submit=${(e: Event) => saveEntry(e, child.id, entryId)}>
      <label><input type="radio" name="kind" .checked=${draft.kind === "gets"} @change=${() => (draft.kind = "gets")} /> Gets</label>
      <label><input type="radio" name="kind" .checked=${draft.kind === "spends"} @change=${() => (draft.kind = "spends")} /> Spends</label>
      <label>What for <input .value=${draft.text} @input=${(e: Event) => (draft.text = (e.target as HTMLInputElement).value)} /></label>
      <label>Amount <input inputmode="decimal" .value=${draft.amount} @input=${(e: Event) => (draft.amount = (e.target as HTMLInputElement).value)} /></label>
      ${draft.error && html`<p role="alert">Please fill in both fields</p>`}
      <button>Save</button>
      <button type="button" @click=${() => cancelEntry(child.id)}>Cancel</button>
    </form>
  `;
}

class PocketApp extends JodsElement {
  render() {
    const r = parseRoute(route.hash);
    if (r.page === "home") return homeView();
    if (r.page === "child") {
      const child = findChild(r.child);
      return child ? childView(child) : nothingHere();
    }
    if (r.page === "new") {
      const child = findChild(r.child);
      return child ? formView(child, null) : nothingHere();
    }
    if (r.page === "entry") {
      const child = findChild(r.child);
      const entry = child?.entries.find((en) => en.id === r.entry);
      return child && entry ? formView(child, entry.id) : nothingHere();
    }
    return nothingHere();
  }
}

PocketApp.define("pocket-app");
document.querySelector<HTMLDivElement>("#app")!.innerHTML = "<pocket-app></pocket-app>";
