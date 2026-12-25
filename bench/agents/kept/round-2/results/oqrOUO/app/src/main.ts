import { store } from "jods";
import { html, render, type HtmlResult } from "jods/html";
import { persist } from "jods/persist/local";

// One entry of a child. cents is negative when the child spends.
type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

// The old page's key stays as it is. The new page has its own key.
const OLD_KEY = "pocket-money";
const KEY = "pocket-money-v2";

let counter = 0;
function newId(): string {
  counter += 1;
  return Date.now().toString(36) + counter.toString(36) + Math.random().toString(36).slice(2, 8);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Old amounts are strings such as "5.00" or "-2.50".
function oldCents(text: string): number | null {
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  return Math.round(Number(text) * 100);
}

// Reads the old page's data. Returns null if it is missing or cannot be used.
function readOldData(): Child[] | null {
  const raw = localStorage.getItem(OLD_KEY);
  if (raw === null) return null;
  try {
    const old: unknown = JSON.parse(raw);
    if (!isRecord(old)) return null;
    const children: Child[] = [];
    for (const [name, list] of Object.entries(old)) {
      if (!Array.isArray(list)) return null;
      const entries: Entry[] = [];
      for (const item of list) {
        if (!Array.isArray(item) || item.length !== 2) return null;
        const [text, amount] = item;
        if (typeof text !== "string" || typeof amount !== "string") return null;
        const cents = oldCents(amount);
        if (cents === null) return null;
        entries.push({ id: newId(), text, cents });
      }
      children.push({ id: newId(), name, entries });
    }
    return children;
  } catch {
    return null;
  }
}

// On the first start, write the new key once, from the old data if it can be used.
// Later starts see the new key and do not take the old data again.
function takeOverOldData(): void {
  try {
    if (localStorage.getItem(KEY) !== null) return;
    localStorage.setItem(KEY, JSON.stringify({ children: readOldData() ?? [] }));
  } catch {
    // Storage is blocked or full: the page starts without the old data.
  }
}

function isSavedShape(saved: any): boolean {
  return (
    !!saved &&
    Array.isArray(saved.children) &&
    saved.children.every(
      (c: any) =>
        typeof c?.id === "string" &&
        typeof c.name === "string" &&
        Array.isArray(c.entries) &&
        c.entries.every(
          (e: any) => typeof e?.id === "string" && typeof e.text === "string" && Number.isInteger(e.cents),
        ),
    )
  );
}

const data = store({ children: [] as Child[] });

// What is typed in the page but not saved: no persistence, no undo steps.
const ui = store({
  newChild: "",
  kind: "gets" as "gets" | "spends",
  text: "",
  amount: "",
  error: false,
});

takeOverOldData();
persist(data, KEY, { validate: isSavedShape });

const app = document.querySelector<HTMLDivElement>("#app")!;

type Route =
  | { view: "home" }
  | { view: "child"; child: string }
  | { view: "new"; child: string }
  | { view: "entry"; child: string; entry: string }
  | { view: "missing" };

function parseRoute(): Route {
  const parts = location.hash
    .replace(/^#\/?/, "")
    .split("/")
    .filter((p) => p !== "");
  if (parts.length === 0) return { view: "home" };
  if (parts[0] !== "child") return { view: "missing" };
  if (parts.length === 2) return { view: "child", child: parts[1] };
  if (parts.length === 3 && parts[2] === "new") return { view: "new", child: parts[1] };
  if (parts.length === 4 && parts[2] === "entry") return { view: "entry", child: parts[1], entry: parts[3] };
  return { view: "missing" };
}

function childHref(id: string): string {
  return `#/child/${id}`;
}

function findChild(id: string): Child | undefined {
  return data.children.find((c) => c.id === id);
}

function findEntry(child: Child, id: string): Entry | undefined {
  return child.entries.find((e) => e.id === id);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

function money(cents: number): string {
  const abs = Math.abs(cents);
  const text = `$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? `-${text}` : text;
}

function signed(cents: number): string {
  return cents > 0 ? `+${money(cents)}` : money(cents);
}

// Returns the amount in cents, or null if it is not a number above 0.
function parseAmount(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 ? cents : null;
}

// Go to another address without keeping the current one in the history.
function leave(hash: string): void {
  location.replace(hash);
  startDraft();
  showRoute();
}

function addChild(): void {
  const name = ui.newChild.trim();
  if (!name) return;
  if (data.children.some((c) => c.name === name)) return;
  data.children.push({ id: newId(), name, entries: [] });
  ui.newChild = "";
}

function removeEntry(childId: string, entryId: string): void {
  const child = findChild(childId);
  if (!child) return;
  child.entries = child.entries.filter((e) => e.id !== entryId);
}

function save(): void {
  const route = parseRoute();
  const text = ui.text.trim();
  const cents = parseAmount(ui.amount);
  if (!text || cents === null) {
    ui.error = true;
    return;
  }
  if (route.view !== "new" && route.view !== "entry") return;
  const child = findChild(route.child);
  if (!child) return;
  const signedCents = ui.kind === "spends" ? -cents : cents;
  if (route.view === "entry") {
    const entry = findEntry(child, route.entry);
    if (entry) {
      entry.text = text;
      entry.cents = signedCents;
    }
  } else {
    child.entries.push({ id: newId(), text, cents: signedCents });
  }
  ui.error = false;
  leave(childHref(child.id));
}

// Fill the form fields when its address is opened.
function startDraft(): void {
  const route = parseRoute();
  ui.error = false;
  if (route.view === "new") {
    ui.kind = "gets";
    ui.text = "";
    ui.amount = "";
  } else if (route.view === "entry") {
    const child = findChild(route.child);
    const entry = child && findEntry(child, route.entry);
    if (entry) {
      ui.kind = entry.cents < 0 ? "spends" : "gets";
      ui.text = entry.text;
      ui.amount = (Math.abs(entry.cents) / 100).toFixed(2);
    }
  }
}

function homeView(): HtmlResult {
  const total = data.children.reduce((sum, c) => sum + balance(c), 0);
  return html`
    <h1>Pocket money</h1>
    <ul aria-label="Children">
      ${data.children.map(
        (c) => html`<li key=${c.id}><a href=${childHref(c.id)}>${c.name}</a> <span>${money(balance(c))}</span></li>`,
      )}
    </ul>
    <form @submit=${addChild}>
      <label>New child <input .value=${ui.newChild} @input=${(e: Event) => {
        ui.newChild = (e.target as HTMLInputElement).value;
      }} /></label>
      <button>Add</button>
    </form>
    <p>All together: ${money(total)}</p>
  `;
}

function childView(child: Child): HtmlResult {
  return html`
    <p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <p>Balance: ${money(balance(child))}</p>
    <p><a href=${`#/child/${child.id}/new`}>New entry</a></p>
    <ul aria-label="Entries">
      ${child.entries.slice().reverse().map(
        (e) => html`<li key=${e.id}>
          <span>${e.text}</span> <span>${signed(e.cents)}</span>
          <a href=${`#/child/${child.id}/entry/${e.id}`}>Change</a>
          <button type="button" @click=${() => removeEntry(child.id, e.id)}>Remove</button>
        </li>`,
      )}
    </ul>
  `;
}

function formView(child: Child): HtmlResult {
  return html`
    <p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <form @submit=${save}>
      <p>
        <label><input type="radio" name="kind" .checked=${ui.kind === "gets"} @change=${() => {
          ui.kind = "gets";
        }} /> Gets</label>
        <label><input type="radio" name="kind" .checked=${ui.kind === "spends"} @change=${() => {
          ui.kind = "spends";
        }} /> Spends</label>
      </p>
      <p><label>What for <input .value=${ui.text} @input=${(e: Event) => {
        ui.text = (e.target as HTMLInputElement).value;
      }} /></label></p>
      <p><label>Amount <input inputmode="decimal" .value=${ui.amount} @input=${(e: Event) => {
        ui.amount = (e.target as HTMLInputElement).value;
      }} /></label></p>
      <p>${ui.error ? "Please fill in both fields" : null}</p>
      <button>Save</button>
      <button type="button" @click=${() => leave(childHref(child.id))}>Cancel</button>
    </form>
  `;
}

function missingView(): HtmlResult {
  return html`
    <p>There is nothing here</p>
    <p><a href="#/">All children</a></p>
  `;
}

function viewFor(route: Route): HtmlResult {
  if (route.view === "home") return homeView();
  if (route.view === "missing") return missingView();
  const child = findChild(route.child);
  if (!child) return missingView();
  if (route.view === "child") return childView(child);
  if (route.view === "new") return formView(child);
  return findEntry(child, route.entry) ? formView(child) : missingView();
}

function showRoute(): void {
  render(app, viewFor(parseRoute()));
}

startDraft();
data.subscribe(showRoute);
ui.subscribe(showRoute);
window.addEventListener("hashchange", () => {
  startDraft();
  showRoute();
});
showRoute();
