import { store } from "jods";
import { persist } from "jods/persist/local";
import { html, render } from "jods/html";
import type { HtmlResult } from "jods/html";

// ---------- data ----------

// cents is signed: below 0 the child spent the money.
type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

// The new page's own storage. The old page's key ("pocket-money") is only read, never written.
const KEY = "pocket-money-v2";
const OLD_KEY = "pocket-money";

const data = store<{ children: Child[] }>({ children: [] });

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

function findChild(id: string): Child | undefined {
  return data.children.find((c) => c.id === id);
}

function findEntry(childId: string, entryId: string): Entry | undefined {
  return findChild(childId)?.entries.find((e) => e.id === entryId);
}

// ---------- money ----------

function money(cents: number): string {
  const abs = Math.abs(cents);
  const text = `$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? `-${text}` : text;
}

function signedMoney(cents: number): string {
  return cents < 0 ? money(cents) : `+${money(cents)}`;
}

// Text such as "5", "5.5" or "5.50" to cents. Null when it is not a number above 0.
function parseAmount(text: string): number | null {
  if (!/^(\d+\.?\d*|\.\d+)$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

// ---------- loading and the old page's data ----------

function readItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// The keys of a JSON object in the order they are written. JSON.parse puts numbers like "2024" first.
// Expects text that JSON.parse has already accepted.
function keysInOrder(raw: string): string[] {
  const keys: string[] = [];
  let i = 0;
  const skipSpace = () => {
    while (i < raw.length && /\s/.test(raw[i])) i++;
  };
  const readString = (): string => {
    const start = i;
    i++; // opening quote
    while (raw[i] !== '"') i += raw[i] === "\\" ? 2 : 1;
    i++; // closing quote
    return raw.slice(start, i);
  };
  const skipValue = () => {
    let depth = 0;
    while (i < raw.length) {
      const c = raw[i];
      if (c === '"') {
        readString();
        continue;
      }
      if (c === "{" || c === "[") depth++;
      else if (c === "}" || c === "]") {
        if (depth === 0) return;
        depth--;
      } else if (c === "," && depth === 0) return;
      i++;
    }
  };
  skipSpace();
  i++; // {
  skipSpace();
  if (raw[i] === "}") return keys;
  for (;;) {
    skipSpace();
    keys.push(JSON.parse(readString()) as string);
    skipSpace();
    i++; // :
    skipSpace();
    skipValue();
    skipSpace();
    if (raw[i] === ",") {
      i++;
      continue;
    }
    return keys;
  }
}

// The old page's children, in their order. Anything damaged gives no children at all.
function legacyChildren(): Child[] {
  const raw = readItem(OLD_KEY);
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) return [];
    const children: Child[] = [];
    for (const name of [...new Set(keysInOrder(raw))]) {
      const list = parsed[name];
      if (!Array.isArray(list)) return [];
      const entries: Entry[] = [];
      for (const pair of list) {
        if (
          !Array.isArray(pair) ||
          pair.length !== 2 ||
          typeof pair[0] !== "string" ||
          typeof pair[1] !== "string" ||
          !/^[+-]?\d+(\.\d+)?$/.test(pair[1])
        ) {
          return [];
        }
        const cents = Math.round(Number(pair[1]) * 100);
        if (!Number.isSafeInteger(cents)) return [];
        entries.push({ id: newId(), text: pair[0], cents });
      }
      children.push({ id: newId(), name, entries });
    }
    return children;
  } catch {
    return [];
  }
}

function isValidData(value: any): boolean {
  return (
    isPlainObject(value) &&
    Array.isArray(value.children) &&
    value.children.every(
      (c: any) =>
        isPlainObject(c) &&
        typeof c.id === "string" &&
        typeof c.name === "string" &&
        Array.isArray(c.entries) &&
        c.entries.every(
          (e: any) =>
            isPlainObject(e) &&
            typeof e.id === "string" &&
            typeof e.text === "string" &&
            Number.isSafeInteger(e.cents),
        ),
    )
  );
}

// Only the first time: if the new key does not exist yet, the old page's children are taken over.
const alreadyStarted = readItem(KEY) !== null;
const takenOver = alreadyStarted ? [] : legacyChildren();
persist(data, KEY, { validate: isValidData });
if (!alreadyStarted) {
  // Assigning writes the new key, so the takeover is not repeated on the next load.
  data.children = takenOver;
}

// ---------- routing ----------

type Route =
  | { view: "home" }
  | { view: "child"; id: string }
  | { view: "new"; id: string }
  | { view: "entry"; id: string; entryId: string }
  | { view: "missing" };

function parseRoute(hash: string): Route {
  const parts = hash
    .replace(/^#/, "")
    .split("/")
    .filter((p) => p !== "");
  if (parts.length === 0) return { view: "home" };
  if (parts[0] !== "child" || parts.length < 2) return { view: "missing" };
  const id = parts[1];
  if (parts.length === 2) return { view: "child", id };
  if (parts.length === 3 && parts[2] === "new") return { view: "new", id };
  if (parts.length === 4 && parts[2] === "entry") return { view: "entry", id, entryId: parts[3] };
  return { view: "missing" };
}

type Draft = { spends: boolean; text: string; amount: string; error: string };

const app = document.querySelector<HTMLDivElement>("#app")!;
let route: Route = { view: "home" };
let routeHash: string | null = null;
let newChildName = "";
let draft: Draft = { spends: false, text: "", amount: "", error: "" };

function draftFor(r: Route): Draft {
  const blank: Draft = { spends: false, text: "", amount: "", error: "" };
  if (r.view !== "entry") return blank;
  const entry = findEntry(r.id, r.entryId);
  if (!entry) return blank;
  return {
    spends: entry.cents < 0,
    text: entry.text,
    amount: (Math.abs(entry.cents) / 100).toFixed(2),
    error: "",
  };
}

// Goes to an address. With replace, the current entry in the history is replaced,
// so that "Back" does not lead to a form that is already done.
function go(hash: string, replace = false): void {
  if (replace) location.replace(hash);
  else location.hash = hash;
  showRoute();
}

function showRoute(): void {
  const hash = location.hash;
  if (hash !== routeHash) {
    routeHash = hash;
    route = parseRoute(hash);
    draft = draftFor(route);
  }
  draw();
}

// ---------- actions ----------

function addChild(): void {
  const name = newChildName.trim();
  if (name === "" || data.children.some((c) => c.name === name)) return;
  data.children.push({ id: newId(), name, entries: [] });
  newChildName = "";
  draw();
}

function removeEntry(childId: string, entryId: string): void {
  const child = findChild(childId);
  if (!child) return;
  const index = child.entries.findIndex((e) => e.id === entryId);
  if (index >= 0) child.entries.splice(index, 1);
  draw();
}

function saveEntry(childId: string, entryId: string | null): void {
  const text = draft.text.trim();
  const cents = parseAmount(draft.amount.trim());
  if (text === "" || cents === null) {
    draft.error = "Please fill in both fields";
    draw();
    return;
  }
  const child = findChild(childId);
  if (!child) return;
  const signed = draft.spends ? -cents : cents;
  if (entryId === null) {
    child.entries.push({ id: newId(), text, cents: signed });
  } else {
    const entry = child.entries.find((e) => e.id === entryId);
    if (entry) {
      entry.text = text;
      entry.cents = signed;
    }
  }
  go(`#/child/${childId}`, true);
}

// ---------- views ----------

function nothingHere(): HtmlResult {
  return html`<p>There is nothing here</p>
    <p><a href="#/">All children</a></p>`;
}

function home(): HtmlResult {
  const total = data.children.reduce((sum, c) => sum + balance(c), 0);
  return html`<h1>Pocket money</h1>
    <form @submit=${(e: Event) => {
      e.preventDefault();
      addChild();
    }}>
      <label>New child <input .value=${newChildName} @input=${(e: Event) => {
        newChildName = (e.target as HTMLInputElement).value;
      }} /></label>
      <button>Add</button>
    </form>
    <ul aria-label="Children">
      ${data.children.map(
        (c) => html`<li key=${c.id}>
          <a href=${"#/child/" + c.id}>${c.name}</a> ${money(balance(c))}
        </li>`,
      )}
    </ul>
    <p>All together: ${money(total)}</p>`;
}

function childView(child: Child): HtmlResult {
  return html`<p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <p>Balance: ${money(balance(child))}</p>
    <p><a href=${"#/child/" + child.id + "/new"}>New entry</a></p>
    <ul aria-label="Entries">
      ${child.entries
        .slice()
        .reverse()
        .map(
          (e) => html`<li key=${e.id}>
            ${e.text} ${signedMoney(e.cents)}
            <a href=${"#/child/" + child.id + "/entry/" + e.id}>Change</a>
            <button type="button" @click=${() => removeEntry(child.id, e.id)}>Remove</button>
          </li>`,
        )}
    </ul>`;
}

function formView(child: Child, entryId: string | null): HtmlResult {
  return html`<p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <form @submit=${(e: Event) => {
      e.preventDefault();
      saveEntry(child.id, entryId);
    }}>
      <p>
        <label><input type="radio" name="kind" .checked=${!draft.spends} @change=${() => {
          draft.spends = false;
          draw();
        }} /> Gets</label>
        <label><input type="radio" name="kind" .checked=${draft.spends} @change=${() => {
          draft.spends = true;
          draw();
        }} /> Spends</label>
      </p>
      <p><label>What for <input .value=${draft.text} @input=${(e: Event) => {
        draft.text = (e.target as HTMLInputElement).value;
      }} /></label></p>
      <p><label>Amount <input .value=${draft.amount} @input=${(e: Event) => {
        draft.amount = (e.target as HTMLInputElement).value;
      }} /></label></p>
      <p>${draft.error}</p>
      <button>Save</button>
      <button type="button" @click=${() => go(`#/child/${child.id}`, true)}>Cancel</button>
    </form>`;
}

function view(): HtmlResult {
  const r = route;
  if (r.view === "home") return home();
  if (r.view === "missing") return nothingHere();
  const child = findChild(r.id);
  if (!child) return nothingHere();
  if (r.view === "child") return childView(child);
  if (r.view === "new") return formView(child, null);
  if (!findEntry(r.id, r.entryId)) return nothingHere();
  return formView(child, r.entryId);
}

function draw(): void {
  render(app, view());
}

// ---------- start ----------

// Changes that come from another tab reach the page through the store. The store calls this when
// `children` changes, because the callback reads it.
data.subscribe(() => {
  void data.children;
  draw();
});
addEventListener("hashchange", showRoute);
showRoute();
