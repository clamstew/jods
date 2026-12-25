import { json, store } from "jods";
import { html, render, type HtmlResult } from "jods/html";
import { persist } from "jods/persist/local";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

// The old page's key stays untouched. The new page keeps its data under its own key.
const NEW_KEY = "pocket-money-app";
const OLD_KEY = "pocket-money";

const app = document.querySelector<HTMLDivElement>("#app")!;

// ---------- helpers ----------

function newId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

// Old page: "5.00" or "-2.50" to cents. Null if it is not a number.
function oldCents(text: string): number | null {
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100) + 0; // + 0 turns -0 into 0
  return Number.isSafeInteger(cents) ? cents : null;
}

// Form: a number above 0, in cents. Null if it is not valid.
function typedCents(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

// Cents to "12.50", without sign.
function digits(cents: number): string {
  const abs = Math.abs(cents);
  return Math.floor(abs / 100) + "." + String(abs % 100).padStart(2, "0");
}

// "$12.50" or "-$2.50"
function money(cents: number): string {
  return (cents < 0 ? "-" : "") + "$" + digits(cents);
}

// "+$5.00" or "-$2.50"
function signedMoney(cents: number): string {
  return (cents < 0 ? "-" : "+") + "$" + digits(cents);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

// The old page's data. If any part is damaged, nothing is taken over.
function fromOldPage(raw: string | null): Child[] {
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return [];
  const children: Child[] = [];
  for (const [name, list] of Object.entries(parsed)) {
    if (!Array.isArray(list)) return [];
    const entries: Entry[] = [];
    for (const item of list) {
      if (!Array.isArray(item) || item.length !== 2 || typeof item[0] !== "string" || typeof item[1] !== "string") {
        return [];
      }
      const cents = oldCents(item[1]);
      if (cents === null) return [];
      entries.push({ id: newId(), text: item[0], cents });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

// ---------- state ----------

const data = store({ children: [] as Child[] });
const nav = store({ hash: location.hash });
const home = store({ newName: "" });
const form = store({
  kind: "gets" as "gets" | "spends",
  what: "",
  amount: "",
  error: false,
  formFor: "", // the address the draft belongs to; "" when no form is open
});

// Load (or start) the new data first. Only when the new key does not exist yet, take over the old page's data.
const firstRun = readStorage(NEW_KEY) === null;
persist(data, NEW_KEY, {
  validate: (stored: any) => Array.isArray(stored?.children),
});
if (firstRun) {
  // A new array is a change, so jods saves it under the new key, and the takeover happens only once.
  data.children = fromOldPage(readStorage(OLD_KEY));
}

// ---------- addresses ----------

type Route =
  | { name: "home" }
  | { name: "child"; childId: string }
  | { name: "new"; childId: string }
  | { name: "entry"; childId: string; entryId: string }
  | { name: "missing" };

function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#/, "").split("/").filter(p => p !== "");
  if (parts.length === 0) return { name: "home" };
  if (parts[0] !== "child" || parts[1] === undefined) return { name: "missing" };
  const childId = parts[1];
  if (parts.length === 2) return { name: "child", childId };
  if (parts.length === 3 && parts[2] === "new") return { name: "new", childId };
  if (parts.length === 4 && parts[2] === "entry") return { name: "entry", childId, entryId: parts[3] };
  return { name: "missing" };
}

// ---------- actions ----------

function addChild(event: Event) {
  event.preventDefault();
  const name = json(home).newName.trim();
  const snap = json(data);
  if (name === "" || snap.children.some(c => c.name.trim() === name)) return;
  data.children = [...snap.children, { id: newId(), name, entries: [] }];
  home.newName = "";
}

function removeEntry(childId: string, entryId: string) {
  const snap = json(data);
  data.children = snap.children.map(c =>
    c.id === childId ? { ...c, entries: c.entries.filter(e => e.id !== entryId) } : c,
  );
}

function saveForm(event: Event) {
  event.preventDefault();
  const route = parseRoute(json(nav).hash);
  if (route.name !== "new" && route.name !== "entry") return;
  const snap = json(data);
  const child = snap.children.find(c => c.id === route.childId);
  if (!child) return;
  const f = json(form);
  const text = f.what.trim();
  const cents = typedCents(f.amount);
  if (text === "" || cents === null) {
    form.error = true;
    return;
  }
  const signed = f.kind === "spends" ? -cents : cents;
  let entries: Entry[];
  if (route.name === "new") {
    entries = [...child.entries, { id: newId(), text, cents: signed }];
  } else {
    if (!child.entries.some(e => e.id === route.entryId)) return;
    entries = child.entries.map(e => (e.id === route.entryId ? { ...e, text, cents: signed } : e));
  }
  data.children = snap.children.map(c => (c.id === child.id ? { ...c, entries } : c));
  form.error = false;
  // replace: Back does not lead to the form again
  location.replace("#/child/" + child.id);
}

function cancelForm(childId: string) {
  location.replace("#/child/" + childId);
}

// Starts the draft when a form address is opened, and clears it when another view is shown.
function syncDraft() {
  const route = parseRoute(nav.hash);
  if (route.name !== "new" && route.name !== "entry") {
    if (form.formFor !== "") {
      form.formFor = "";
      form.error = false;
    }
    return;
  }
  if (form.formFor === nav.hash) return;
  const snap = json(data);
  const child = snap.children.find(c => c.id === route.childId);
  const entry =
    route.name === "entry" && child ? child.entries.find(e => e.id === route.entryId) : undefined;
  form.kind = entry && entry.cents < 0 ? "spends" : "gets";
  form.what = entry ? entry.text : "";
  form.amount = entry ? digits(entry.cents) : "";
  form.error = false;
  form.formFor = nav.hash;
}

// ---------- views ----------

function homeView(children: Child[]): HtmlResult {
  const total = children.reduce((sum, c) => sum + balance(c), 0);
  return html`
    <h1>Pocket money</h1>
    <ul aria-label="Children">
      ${children.map(
        c => html`<li key=${c.id}><a href=${"#/child/" + c.id}>${c.name}</a> ${money(balance(c))}</li>`,
      )}
    </ul>
    <p>All together: ${money(total)}</p>
    <form @submit=${addChild}>
      <label for="new-child">New child</label>
      <input id="new-child" .value=${json(home).newName}
        @input=${(e: Event) => { home.newName = (e.target as HTMLInputElement).value; }} />
      <button>Add</button>
    </form>
  `;
}

function childView(child: Child): HtmlResult {
  const newestFirst = [...child.entries].reverse();
  return html`
    <p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <p>Balance: ${money(balance(child))}</p>
    <p><a href=${"#/child/" + child.id + "/new"}>New entry</a></p>
    <ul aria-label="Entries">
      ${newestFirst.map(
        e => html`<li key=${e.id}>
          ${e.text} ${signedMoney(e.cents)}
          <a href=${"#/child/" + child.id + "/entry/" + e.id}>Change</a>
          <button type="button" @click=${() => removeEntry(child.id, e.id)}>Remove</button>
        </li>`,
      )}
    </ul>
  `;
}

function formView(child: Child): HtmlResult {
  const f = json(form);
  return html`
    <p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <form @submit=${saveForm}>
      <label><input type="radio" name="kind" .checked=${f.kind === "gets"}
        @change=${() => { form.kind = "gets"; }} /> Gets</label>
      <label><input type="radio" name="kind" .checked=${f.kind === "spends"}
        @change=${() => { form.kind = "spends"; }} /> Spends</label>
      <label for="what">What for</label>
      <input id="what" .value=${f.what}
        @input=${(e: Event) => { form.what = (e.target as HTMLInputElement).value; }} />
      <label for="amount">Amount</label>
      <input id="amount" .value=${f.amount}
        @input=${(e: Event) => { form.amount = (e.target as HTMLInputElement).value; }} />
      ${f.error && html`<p>Please fill in both fields</p>`}
      <button>Save</button>
      <button type="button" @click=${() => cancelForm(child.id)}>Cancel</button>
    </form>
  `;
}

function missingView(): HtmlResult {
  return html`
    <p>There is nothing here</p>
    <p><a href="#/">All children</a></p>
  `;
}

function view(): HtmlResult {
  const snap = json(data);
  const route = parseRoute(json(nav).hash);
  if (route.name === "home") return homeView(snap.children);
  if (route.name === "missing") return missingView();
  const child = snap.children.find(c => c.id === route.childId);
  if (!child) return missingView();
  if (route.name === "child") return childView(child);
  if (route.name === "new") return formView(child);
  const entry = child.entries.find(e => e.id === route.entryId);
  return entry ? formView(child) : missingView();
}

function paint() {
  render(app, view());
}

// ---------- start ----------

addEventListener("hashchange", () => {
  nav.hash = location.hash;
});

nav.subscribe(syncDraft);
data.subscribe(paint, { skipInitialCall: true });
nav.subscribe(paint, { skipInitialCall: true });
home.subscribe(paint, { skipInitialCall: true });
form.subscribe(paint, { skipInitialCall: true });
paint();
