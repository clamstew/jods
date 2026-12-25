import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import type { HtmlResult } from "jods/html";
import { persist } from "jods/persist/local";

// ---------- Types ----------

type Entry = { id: string; text: string; cents: number }; // cents < 0 = spent
type Child = { id: string; name: string; entries: Entry[] }; // entries: oldest first

type Route =
  | { view: "list" }
  | { view: "child"; child: Child }
  | { view: "new"; child: Child }
  | { view: "entry"; child: Child; entry: Entry }
  | { view: "missing" };

// ---------- Storage ----------

// The old page's key. It is only read here, never written.
const OLD_KEY = "pocket-money";
// The new page's own key, so the old data stays as it is.
const NEW_KEY = "pocket-money-v2";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

// Returns the keys of the top-level object in the order they are written.
// JSON.parse would put numeric-looking keys first, so the order is read from the text.
// Call this only on text that JSON.parse has already accepted.
function topLevelKeys(raw: string): string[] {
  const keys: string[] = [];
  let depth = 0;
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i];
    if (ch === '"') {
      let j = i + 1;
      while (raw[j] !== '"') j += raw[j] === "\\" ? 2 : 1;
      const colon = /\s*:/y;
      colon.lastIndex = j + 1;
      if (depth === 1 && colon.test(raw)) keys.push(JSON.parse(raw.slice(i, j + 1)) as string);
      i = j + 1;
      continue;
    }
    if (ch === "{" || ch === "[") depth++;
    else if (ch === "}" || ch === "]") depth--;
    i++;
  }
  return keys;
}

// "5.00" -> 500, "-2.50" -> -250. Anything else is not usable.
function parseSignedMoney(s: string): number | null {
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100) || 0;
  return Number.isSafeInteger(cents) ? cents : null;
}

// Reads the old page's data. Returns null if it is damaged and cannot be used.
function readOldChildren(raw: string | null): Child[] | null {
  if (raw === null) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(data)) return null;
  const keys = topLevelKeys(raw);
  if (keys.length !== Object.keys(data).length || new Set(keys).size !== keys.length) return null;

  const children: Child[] = [];
  for (const name of keys) {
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
      const cents = parseSignedMoney(pair[1]);
      if (cents === null) return null;
      entries.push({ id: newId(), text: pair[0], cents });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

// Runs once: if the new key does not exist yet, it is created from the old data.
// After that the new key is the only one that is used.
function migrateOnce(): void {
  try {
    if (localStorage.getItem(NEW_KEY) !== null) return;
    const children = readOldChildren(localStorage.getItem(OLD_KEY)) ?? [];
    localStorage.setItem(NEW_KEY, JSON.stringify({ children }));
  } catch {
    // Storage is blocked or full: the page starts without the old data.
  }
}

function isValidState(data: unknown): boolean {
  if (!isRecord(data) || !Array.isArray(data.children)) return false;
  return data.children.every(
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

migrateOnce();

const state = store({ children: [] as Child[] });
persist(state, NEW_KEY, { validate: isValidState });

// ---------- UI state (not saved) ----------

const ui = store({
  hash: location.hash,
  newChild: "",
  kind: "gets" as "gets" | "spends",
  text: "",
  amount: "",
  error: "",
});

// ---------- Helpers ----------

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

// 1250 -> "$12.50", -250 -> "-$2.50"; with plus: 500 -> "+$5.00"
function money(cents: number, plus = false): string {
  const sign = cents < 0 ? "-" : plus ? "+" : "";
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${sign}$${whole}.${frac}`;
}

// "2.50" -> 250. Blank, not a number, or not above 0 gives null.
function parseAmount(s: string): number | null {
  const t = s.trim();
  if (t === "") return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return null;
  const cents = Math.round(n * 100);
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#/, "").split("/").filter((p) => p !== "");
  if (parts.length === 0) return { view: "list" };
  if (parts[0] !== "child" || parts.length < 2) return { view: "missing" };
  const child = state.children.find((c) => c.id === parts[1]);
  if (!child) return { view: "missing" };
  if (parts.length === 2) return { view: "child", child };
  if (parts.length === 3 && parts[2] === "new") return { view: "new", child };
  if (parts.length === 4 && parts[2] === "entry") {
    const entry = child.entries.find((e) => e.id === parts[3]);
    if (entry) return { view: "entry", child, entry };
  }
  return { view: "missing" };
}

// ---------- Routing ----------

let lastHash: string | null = null;

// Called at start and on every hash change. When a form opens, its fields are set.
function syncRoute(): void {
  const hash = location.hash;
  if (hash === lastHash) return;
  lastHash = hash;
  ui.hash = hash;
  ui.error = "";
  const route = parseRoute(hash);
  if (route.view === "new") {
    ui.kind = "gets";
    ui.text = "";
    ui.amount = "";
  } else if (route.view === "entry") {
    ui.kind = route.entry.cents < 0 ? "spends" : "gets";
    ui.text = route.entry.text;
    ui.amount = (Math.abs(route.entry.cents) / 100).toFixed(2);
  }
}

// Moves without leaving the form in the history: Back does not lead to it again.
function go(hash: string): void {
  location.replace(hash);
  syncRoute();
}

window.addEventListener("hashchange", syncRoute);

// ---------- Actions ----------

function addChild(): void {
  const name = ui.newChild.trim();
  if (!name) return;
  if (state.children.some((c) => c.name === name)) return;
  state.children.push({ id: newId(), name, entries: [] });
  ui.newChild = "";
}

function removeEntry(childId: string, entryId: string): void {
  const child = state.children.find((c) => c.id === childId);
  if (!child) return;
  child.entries = child.entries.filter((e) => e.id !== entryId);
}

// entryId is null for a new entry.
function saveEntry(childId: string, entryId: string | null): void {
  const text = ui.text.trim();
  const cents = parseAmount(ui.amount);
  if (!text || cents === null) {
    ui.error = "Please fill in both fields";
    return;
  }
  const child = state.children.find((c) => c.id === childId);
  if (!child) return;
  const signed = ui.kind === "spends" ? -cents : cents;
  if (entryId === null) {
    child.entries.push({ id: newId(), text, cents: signed });
  } else {
    const entry = child.entries.find((e) => e.id === entryId);
    if (!entry) return;
    entry.text = text;
    entry.cents = signed;
  }
  ui.error = "";
  go(`#/child/${childId}`);
}

// ---------- Views ----------

function missingView(): HtmlResult {
  return html`
    <p>There is nothing here</p>
    <p><a href="#/">All children</a></p>
  `;
}

function listView(): HtmlResult {
  const total = state.children.reduce((sum, c) => sum + balance(c), 0);
  return html`
    <h1>Pocket money</h1>
    <ul aria-label="Children">
      ${state.children.map(
        (c) => html`<li key=${c.id}>
          <a href=${"#/child/" + c.id}>${c.name}</a> ${money(balance(c))}
        </li>`,
      )}
    </ul>
    <p>All together: ${money(total)}</p>
    <form @submit=${addChild}>
      <label for="new-child">New child</label>
      <input id="new-child" .value=${ui.newChild} @input=${(e) => (ui.newChild = e.target.value)} />
      <button>Add</button>
    </form>
  `;
}

function childView(child: Child): HtmlResult {
  const entries = child.entries.slice().reverse();
  return html`
    <p><a href="#/">All children</a></p>
    <h2>${child.name}</h2>
    <p>Balance: ${money(balance(child))}</p>
    <p><a href=${"#/child/" + child.id + "/new"}>New entry</a></p>
    <ul aria-label="Entries">
      ${entries.map(
        (e) => html`<li key=${e.id}>
          <span>${e.text}</span> <span>${money(e.cents, true)}</span>
          <a href=${"#/child/" + child.id + "/entry/" + e.id}>Change</a>
          <button type="button" @click=${() => removeEntry(child.id, e.id)}>Remove</button>
        </li>`,
      )}
    </ul>
  `;
}

function formView(childId: string, childName: string, entryId: string | null): HtmlResult {
  return html`
    <p><a href="#/">All children</a></p>
    <h2>${childName}</h2>
    <form @submit=${() => saveEntry(childId, entryId)}>
      <fieldset>
        <label>
          <input type="radio" name="kind" .checked=${ui.kind === "gets"} @change=${() => (ui.kind = "gets")} />
          Gets
        </label>
        <label>
          <input type="radio" name="kind" .checked=${ui.kind === "spends"} @change=${() => (ui.kind = "spends")} />
          Spends
        </label>
      </fieldset>
      <label for="what">What for</label>
      <input id="what" .value=${ui.text} @input=${(e) => (ui.text = e.target.value)} />
      <label for="amount">Amount</label>
      <input id="amount" inputmode="decimal" .value=${ui.amount} @input=${(e) => (ui.amount = e.target.value)} />
      <p class="error" role="alert">${ui.error}</p>
      <button>Save</button>
      <button type="button" @click=${() => go("#/child/" + childId)}>Cancel</button>
    </form>
  `;
}

// ---------- Element ----------

class PocketApp extends JodsElement {
  render(): HtmlResult {
    const route = parseRoute(ui.hash);
    switch (route.view) {
      case "list":
        return listView();
      case "child":
        return childView(route.child);
      case "new":
        return formView(route.child.id, route.child.name, null);
      case "entry":
        return formView(route.child.id, route.child.name, route.entry.id);
      case "missing":
        return missingView();
    }
  }
}

PocketApp.define("pocket-app");

syncRoute();
document.querySelector<HTMLDivElement>("#app")!.innerHTML = "<pocket-app></pocket-app>";
