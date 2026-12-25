import { store } from "jods";
import { html, render } from "jods/html";
import type { HtmlResult } from "jods/html";
import { persist } from "jods/persist/local";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };
type View = "all" | "child" | "new" | "edit" | "none";
type Route = { view: View; child: string; entry: string };
type Kind = "gets" | "spends";

const OLD_KEY = "pocket-money"; // written by the old page; this page only reads it
const NEW_KEY = "pocket-money-v2";

// ---------- helpers ----------

let counter = 0;
function newId(): string {
  counter += 1;
  return Date.now().toString(36) + counter.toString(36) + Math.random().toString(36).slice(2, 8);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isEntry(v: unknown): v is Entry {
  return (
    isRecord(v) &&
    typeof v.id === "string" &&
    typeof v.text === "string" &&
    typeof v.cents === "number" &&
    Number.isSafeInteger(v.cents)
  );
}

function isChild(v: unknown): v is Child {
  return (
    isRecord(v) &&
    typeof v.id === "string" &&
    typeof v.name === "string" &&
    Array.isArray(v.entries) &&
    v.entries.every(isEntry)
  );
}

// "5.00" or "-2.50" to cents, or null when it is not an amount
function parseCents(text: string): number | null {
  const t = text.trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

// What the form types: a number above 0, without a sign
function parseAmount(text: string): number | null {
  const t = text.trim();
  if (/^[+-]/.test(t)) return null;
  const cents = parseCents(t);
  return cents !== null && cents > 0 ? cents : null;
}

function money(cents: number): string {
  const abs = Math.abs(cents);
  const text = `$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? `-${text}` : text;
}

function signedMoney(cents: number): string {
  return cents > 0 ? `+${money(cents)}` : money(cents);
}

// ---------- old data, taken over once ----------

function readOldChildren(): Child[] {
  const raw = localStorage.getItem(OLD_KEY);
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!isRecord(parsed)) return [];
  const children: Child[] = [];
  for (const name of Object.keys(parsed)) {
    const list = parsed[name];
    if (!Array.isArray(list)) return [];
    const entries: Entry[] = [];
    for (const item of list) {
      if (!Array.isArray(item) || item.length !== 2) return [];
      const [text, amount] = item;
      if (typeof text !== "string" || typeof amount !== "string") return [];
      const cents = parseCents(amount);
      if (cents === null) return [];
      entries.push({ id: newId(), text, cents });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

// The first time this page is opened, the new key is written, so it is never taken over again.
// The old key is only read, never written.
function migrateOnce(): void {
  try {
    if (localStorage.getItem(NEW_KEY) === null) {
      localStorage.setItem(NEW_KEY, JSON.stringify({ children: readOldChildren() }));
    }
  } catch {
    // Storage is blocked: start without the old data.
  }
}

// ---------- state ----------

migrateOnce();

const data = store({ children: [] as Child[] });
persist(data, NEW_KEY, {
  validate: (s) => isRecord(s) && Array.isArray(s.children) && s.children.every(isChild),
});

function parseRoute(hash: string): Route {
  const none: Route = { view: "none", child: "", entry: "" };
  const parts = hash.replace(/^#/, "").split("/").filter((p) => p !== "");
  if (parts.length === 0) return { view: "all", child: "", entry: "" };
  if (parts[0] !== "child" || parts.length < 2) return none;
  const child = parts[1];
  if (parts.length === 2) return { view: "child", child, entry: "" };
  if (parts.length === 3 && parts[2] === "new") return { view: "new", child, entry: "" };
  if (parts.length === 4 && parts[2] === "entry") return { view: "edit", child, entry: parts[3] };
  return none;
}

// Not saved: the current route and what is typed in the forms
const ui = store({
  route: parseRoute(location.hash),
  newChild: "",
  kind: "gets" as Kind,
  what: "",
  amount: "",
  error: "",
});

const findChild = (id: string) => data.children.find((c) => c.id === id);
const balance = (c: Child) => c.entries.reduce((sum, e) => sum + e.cents, 0);

// Runs on every address change. A form starts with what is saved, or with empty fields.
function openRoute(): void {
  const route = parseRoute(location.hash);
  const child = findChild(route.child);
  const entry = route.view === "edit" ? child?.entries.find((e) => e.id === route.entry) : undefined;
  ui.kind = entry && entry.cents < 0 ? "spends" : "gets";
  ui.what = entry ? entry.text : "";
  ui.amount = entry ? (Math.abs(entry.cents) / 100).toFixed(2) : "";
  ui.error = "";
  ui.route = route;
}

// ---------- actions ----------

function addChild(e: Event): void {
  e.preventDefault();
  const name = ui.newChild.trim();
  if (name === "" || data.children.some((c) => c.name === name)) return;
  data.children.push({ id: newId(), name, entries: [] });
  ui.newChild = "";
}

function removeEntry(childId: string, entryId: string): void {
  const child = findChild(childId);
  if (child) child.entries = child.entries.filter((e) => e.id !== entryId);
}

function saveEntry(e: Event): void {
  e.preventDefault();
  const route = ui.route;
  if (route.view !== "new" && route.view !== "edit") return;
  const child = findChild(route.child);
  if (!child) return;
  const entry = route.view === "edit" ? child.entries.find((x) => x.id === route.entry) : undefined;
  if (route.view === "edit" && !entry) return;

  const what = ui.what.trim();
  const amount = parseAmount(ui.amount);
  if (what === "" || amount === null) {
    ui.error = "Please fill in both fields";
    return;
  }
  const cents = ui.kind === "gets" ? amount : -amount;
  if (entry) {
    entry.text = what;
    entry.cents = cents;
  } else {
    child.entries.push({ id: newId(), text: what, cents });
  }
  ui.error = "";
  // replace, so that Back does not lead to the form again
  location.replace(`#/child/${child.id}`);
}

function cancelEntry(): void {
  location.replace(`#/child/${ui.route.child}`);
}

// ---------- views ----------

function nothingHere(): HtmlResult {
  return html`<p>There is nothing here</p>
    <p><a href="#/">All children</a></p>`;
}

function allPage(): HtmlResult {
  const total = data.children.reduce((sum, c) => sum + balance(c), 0);
  return html`<h1>Pocket money</h1>
    <ul aria-label="Children">
      ${data.children.map(
        (c) => html`<li key=${c.id}>
          <a href=${`#/child/${c.id}`}>${c.name}</a> ${money(balance(c))}
        </li>`,
      )}
    </ul>
    <form @submit=${addChild}>
      <label>New child
        <input .value=${ui.newChild} @input=${(e: Event) => {
          ui.newChild = (e.target as HTMLInputElement).value;
        }} />
      </label>
      <button>Add</button>
    </form>
    <p>All together: ${money(total)}</p>`;
}

function childPage(c: Child): HtmlResult {
  const newest = [...c.entries].reverse();
  return html`<p><a href="#/">All children</a></p>
    <h1>${c.name}</h1>
    <p>Balance: ${money(balance(c))}</p>
    <p><a href=${`#/child/${c.id}/new`}>New entry</a></p>
    <ul aria-label="Entries">
      ${newest.map(
        (en) => html`<li key=${en.id}>
          ${en.text} ${signedMoney(en.cents)}
          <a href=${`#/child/${c.id}/entry/${en.id}`}>Change</a>
          <button type="button" @click=${() => removeEntry(c.id, en.id)}>Remove</button>
        </li>`,
      )}
    </ul>`;
}

function entryPage(c: Child): HtmlResult {
  return html`<p><a href="#/">All children</a></p>
    <h1>${c.name}</h1>
    <form @submit=${saveEntry}>
      <label>
        <input type="radio" name="kind" .checked=${ui.kind === "gets"}
          @change=${() => { ui.kind = "gets"; }} /> Gets
      </label>
      <label>
        <input type="radio" name="kind" .checked=${ui.kind === "spends"}
          @change=${() => { ui.kind = "spends"; }} /> Spends
      </label>
      <label>What for
        <input .value=${ui.what} @input=${(e: Event) => {
          ui.what = (e.target as HTMLInputElement).value;
        }} />
      </label>
      <label>Amount
        <input inputmode="decimal" .value=${ui.amount} @input=${(e: Event) => {
          ui.amount = (e.target as HTMLInputElement).value;
        }} />
      </label>
      ${ui.error && html`<p role="alert">${ui.error}</p>`}
      <button>Save</button>
      <button type="button" @click=${cancelEntry}>Cancel</button>
    </form>`;
}

function page(): HtmlResult {
  const route = ui.route;
  if (route.view === "all") return allPage();
  const child = findChild(route.child);
  if (!child) return nothingHere();
  if (route.view === "child") return childPage(child);
  if (route.view === "new") return entryPage(child);
  if (route.view === "edit" && child.entries.some((e) => e.id === route.entry)) {
    return entryPage(child);
  }
  return nothingHere();
}

// ---------- start ----------

const app = document.querySelector<HTMLDivElement>("#app")!;

function draw(): void {
  render(app, page());
}

window.addEventListener("hashchange", openRoute);
openRoute();
data.subscribe(draw);
ui.subscribe(draw);
