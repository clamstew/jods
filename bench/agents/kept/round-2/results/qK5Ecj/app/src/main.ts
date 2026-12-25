import { store, onUpdate } from "jods";
import { persist } from "jods/persist/local";
import { html, render, type HtmlResult } from "jods/html";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

// The new page's own data. The old page's key is only read, never written.
const DATA_KEY = "pocket-money-v2";
const MIGRATED_KEY = "pocket-money-v2-migrated";
const OLD_KEY = "pocket-money";

const book = store({ children: [] as Child[] });
const ui = store({ newName: "", gets: true, what: "", amount: "", error: false });

type Route =
  | { page: "home" }
  | { page: "child"; child: string }
  | { page: "form"; child: string; entry: string | null } // entry null: a new one
  | { page: "missing" };

let route: Route = { page: "missing" };

// ---------- helpers ----------

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function isObject(v: unknown): v is Record<string, any> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isBook(d: unknown): boolean {
  return (
    isObject(d) &&
    Array.isArray(d.children) &&
    d.children.every(
      (c: any) =>
        isObject(c) &&
        typeof c.id === "string" &&
        typeof c.name === "string" &&
        Array.isArray(c.entries) &&
        c.entries.every(
          (e: any) =>
            isObject(e) && typeof e.id === "string" && typeof e.text === "string" && Number.isInteger(e.cents),
        ),
    )
  );
}

function money(cents: number): string {
  const abs = Math.abs(cents);
  const text = `$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? `-${text}` : text;
}

function signedMoney(cents: number): string {
  return cents > 0 ? `+${money(cents)}` : money(cents);
}

function balance(c: Child): number {
  return c.entries.reduce((sum, e) => sum + e.cents, 0);
}

// What the form gives: a number above 0, in dollars, to cents.
function parseDollars(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 ? cents : null;
}

// What the old page saved: "5.00", "-2.50".
function parseStoredAmount(text: string): number | null {
  if (!/^[+-]?\d+(\.\d{1,2})?$/.test(text)) return null;
  return Math.round(Number(text) * 100);
}

function valueOf(e: Event): string {
  return (e.target as HTMLInputElement).value;
}

function findChild(id: string): Child | undefined {
  return book.children.find(c => c.id === id);
}

// ---------- saving and migration ----------

// Reads the old page's data. Returns null if it is missing or cannot be used.
function readLegacy(): Child[] | null {
  let raw: string | null;
  try {
    raw = localStorage.getItem(OLD_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isObject(data)) return null;
    const children: Child[] = [];
    for (const [name, list] of Object.entries(data)) {
      if (!Array.isArray(list)) return null;
      const entries: Entry[] = [];
      for (const item of list) {
        if (!Array.isArray(item) || item.length !== 2 || typeof item[0] !== "string" || typeof item[1] !== "string") {
          return null;
        }
        const cents = parseStoredAmount(item[1]);
        if (cents === null) return null;
        entries.push({ id: newId(), text: item[0], cents });
      }
      children.push({ id: newId(), name, entries });
    }
    return children;
  } catch {
    return null;
  }
}

// Takes over the old page's children, once. The flag is set even if there was nothing to take.
function migrateOnce(): void {
  let done = true;
  try {
    done = localStorage.getItem(MIGRATED_KEY) !== null;
  } catch {
    // storage blocked: nothing can be saved anyway
  }
  if (done) return;
  const legacy = readLegacy();
  if (legacy && book.children.length === 0) book.children = legacy;
  try {
    localStorage.setItem(MIGRATED_KEY, "1");
  } catch {
    // storage blocked or full
  }
}

// ---------- routing ----------

function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#/, "").split("/").filter(p => p !== "");
  if (parts.length === 0) return { page: "home" };
  if (parts[0] !== "child" || parts.length < 2) return { page: "missing" };
  const child = parts[1];
  if (parts.length === 2) return { page: "child", child };
  if (parts.length === 3 && parts[2] === "new") return { page: "form", child, entry: null };
  if (parts.length === 4 && parts[2] === "entry") return { page: "form", child, entry: parts[3] };
  return { page: "missing" };
}

function onRoute(): void {
  const r = parseRoute(location.hash);
  route = r;
  if (r.page === "form") {
    // A new form starts empty; a changed one starts with what is saved.
    const entry = findChild(r.child)?.entries.find(e => e.id === r.entry);
    ui.gets = entry ? entry.cents >= 0 : true;
    ui.what = entry ? entry.text : "";
    ui.amount = entry ? (Math.abs(entry.cents) / 100).toFixed(2) : "";
    ui.error = false;
  }
  draw();
}

// ---------- actions ----------

function addChild(e: Event): void {
  e.preventDefault();
  const name = ui.newName.trim();
  if (name === "" || book.children.some(c => c.name === name)) return;
  book.children.push({ id: newId(), name, entries: [] });
  ui.newName = "";
}

function removeEntry(childId: string, entryId: string): void {
  const child = findChild(childId);
  if (!child) return;
  child.entries = child.entries.filter(e => e.id !== entryId);
}

function saveEntry(e: Event, childId: string, entryId: string | null): void {
  e.preventDefault();
  const child = findChild(childId);
  if (!child) return;
  const text = ui.what.trim();
  const cents = parseDollars(ui.amount);
  if (text === "" || cents === null) {
    ui.error = true;
    return;
  }
  const signed = ui.gets ? cents : -cents;
  if (entryId === null) {
    child.entries.push({ id: newId(), text, cents: signed });
  } else {
    const entry = child.entries.find(x => x.id === entryId);
    if (entry) {
      entry.text = text;
      entry.cents = signed;
    }
  }
  // replace: the form is not in the history, so "Back" does not lead to it again
  location.replace("#/child/" + childId);
}

function cancel(childId: string): void {
  location.replace("#/child/" + childId);
}

// ---------- views ----------

function missingView(): HtmlResult {
  return html`<h1>There is nothing here</h1>
    <p><a href="#/">All children</a></p>`;
}

function homeView(): HtmlResult {
  const total = book.children.reduce((sum, c) => sum + balance(c), 0);
  return html`<h1>Pocket money</h1>
    <ul aria-label="Children">
      ${book.children.map(
        c => html`<li key=${c.id}>
          <a href=${"#/child/" + c.id}>${c.name}</a> <span>${money(balance(c))}</span>
        </li>`,
      )}
    </ul>
    <form @submit=${addChild}>
      <label>New child <input .value=${ui.newName} @input=${(e: Event) => { ui.newName = valueOf(e); }} /></label>
      <button>Add</button>
    </form>
    <p>All together: ${money(total)}</p>`;
}

function childView(c: Child): HtmlResult {
  return html`<p><a href="#/">All children</a></p>
    <h1>${c.name}</h1>
    <p>Balance: ${money(balance(c))}</p>
    <p><a href=${"#/child/" + c.id + "/new"}>New entry</a></p>
    <ul aria-label="Entries">
      ${[...c.entries].reverse().map(
        en => html`<li key=${en.id}>
          <span>${en.text}</span> <span>${signedMoney(en.cents)}</span>
          <a href=${"#/child/" + c.id + "/entry/" + en.id}>Change</a>
          <button type="button" @click=${() => removeEntry(c.id, en.id)}>Remove</button>
        </li>`,
      )}
    </ul>`;
}

function formView(c: Child, entryId: string | null): HtmlResult {
  return html`<p><a href="#/">All children</a></p>
    <h1>${c.name}</h1>
    <form @submit=${(e: Event) => saveEntry(e, c.id, entryId)}>
      <label><input type="radio" name="kind" .checked=${ui.gets} @change=${() => { ui.gets = true; }} /> Gets</label>
      <label><input type="radio" name="kind" .checked=${!ui.gets} @change=${() => { ui.gets = false; }} /> Spends</label>
      <label>What for <input .value=${ui.what} @input=${(e: Event) => { ui.what = valueOf(e); }} /></label>
      <label>Amount <input inputmode="decimal" .value=${ui.amount} @input=${(e: Event) => { ui.amount = valueOf(e); }} /></label>
      ${ui.error ? html`<p role="alert">Please fill in both fields</p>` : null}
      <button>Save</button>
      <button type="button" @click=${() => cancel(c.id)}>Cancel</button>
    </form>`;
}

function view(): HtmlResult {
  const r = route;
  if (r.page === "home") return homeView();
  if (r.page === "child") {
    const c = findChild(r.child);
    return c ? childView(c) : missingView();
  }
  if (r.page === "form") {
    const c = findChild(r.child);
    if (!c) return missingView();
    if (r.entry !== null && !c.entries.some(e => e.id === r.entry)) return missingView();
    return formView(c, r.entry);
  }
  return missingView();
}

function draw(): void {
  render(document.querySelector<HTMLElement>("#app")!, view());
}

// ---------- start ----------

persist(book, DATA_KEY, { validate: isBook });
migrateOnce();
onUpdate(book, draw);
onUpdate(ui, draw);
addEventListener("hashchange", onRoute);
onRoute();
