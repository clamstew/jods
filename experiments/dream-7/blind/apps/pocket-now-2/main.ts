import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { persist } from "jods/persist/local";

// ---------- Data ----------

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

// Saved data. Amounts are whole cents, with the sign: + gets, - spends.
// Entries are in order of time, the newest last (as in the old page).
const money = store({ children: [] as Child[] });

// The old page's data. It must stay exactly as it is, so the new page never writes it.
const OLD_KEY = "pocket-money";
const NEW_KEY = "pocket-money-v2";
const MARK_KEY = "pocket-money-v2-imported";

persist(money, NEW_KEY, {
  validate: data => Array.isArray(data.children),
});

// What is shown in the address bar. Not saved.
const nav = store({ hash: "" });

// What someone is typing. Not saved.
const childForm = store({ name: "" });
const entryForm = store({
  direction: "gets" as "gets" | "spends",
  what: "",
  amount: "",
  error: false,
});

// ---------- Helpers ----------

let counter = 0;
function newId(): string {
  counter += 1;
  return Date.now().toString(36) + counter.toString(36) + Math.random().toString(36).slice(2, 7);
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked or full: nothing more to do here.
  }
}

function fmt(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

function fmtSigned(cents: number): string {
  return (cents > 0 ? "+" : "") + fmt(cents);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

function findChild(id: string): Child | undefined {
  return money.children.find(c => c.id === id);
}

// Reads the old page's data. Returns null when it is damaged, [] when there is none.
function readOldChildren(): Child[] | null {
  const raw = readStorage(OLD_KEY);
  if (raw === null) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return null;

  const children: Child[] = [];
  for (const [name, list] of Object.entries(data as Record<string, unknown>)) {
    if (!Array.isArray(list)) return null;
    const entries: Entry[] = [];
    for (const pair of list) {
      if (!Array.isArray(pair) || pair.length !== 2) return null;
      if (typeof pair[0] !== "string" || typeof pair[1] !== "string") return null;
      if (pair[1].trim() === "") return null;
      const amount = Number(pair[1]);
      if (!Number.isFinite(amount)) return null;
      entries.push({ id: newId(), text: pair[0], cents: Math.round(amount * 100) });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

// Once only: the first time the new page is opened, it takes over the old children.
if (readStorage(MARK_KEY) === null) {
  const old = readOldChildren();
  if (old) money.children.push(...old);
  writeStorage(MARK_KEY, "1");
}

type Route =
  | { view: "home" }
  | { view: "missing" }
  | { view: "child"; id: string }
  | { view: "new"; id: string }
  | { view: "edit"; id: string; entry: string };

function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(p => p !== "");
  if (parts.length === 0) return { view: "home" };
  if (parts[0] !== "child" || parts.length < 2) return { view: "missing" };
  const id = parts[1];
  if (parts.length === 2) return { view: "child", id };
  if (parts.length === 3 && parts[2] === "new") return { view: "new", id };
  if (parts.length === 4 && parts[2] === "entry") return { view: "edit", id, entry: parts[3] };
  return { view: "missing" };
}

// Fills the form for a new or changed entry. Called when its address is opened.
function openForm(childId: string, entryId: string | null): void {
  const child = findChild(childId);
  const entry =
    entryId === null || !child ? undefined : child.entries.find(e => e.id === entryId);
  entryForm.error = false;
  entryForm.direction = entry && entry.cents < 0 ? "spends" : "gets";
  entryForm.what = entry ? entry.text : "";
  entryForm.amount = entry ? (Math.abs(entry.cents) / 100).toFixed(2) : "";
}

function syncRoute(): void {
  nav.hash = location.hash;
  const r = parseRoute(location.hash);
  if (r.view === "new") openForm(r.id, null);
  else if (r.view === "edit") openForm(r.id, r.entry);
}

// Moves to another view without a step for the old one in "Back".
function replaceTo(path: string): void {
  history.replaceState(null, "", "#" + path);
  syncRoute();
}

// ---------- Actions ----------

function addChild(): void {
  const name = childForm.name.trim();
  if (!name) return;
  if (money.children.some(c => c.name === name)) return;
  money.children.push({ id: newId(), name, entries: [] });
  childForm.name = "";
}

function removeEntry(childId: string, entryId: string): void {
  const child = findChild(childId);
  if (!child) return;
  child.entries = child.entries.filter(e => e.id !== entryId);
}

function saveEntry(childId: string, entryId: string | null): void {
  const text = entryForm.what.trim();
  const amount = Number(entryForm.amount.trim());
  const cents = Math.round(amount * 100);
  if (!text || !Number.isSafeInteger(cents) || cents <= 0) {
    entryForm.error = true;
    return;
  }
  const child = findChild(childId);
  if (!child) return; // the view itself shows "There is nothing here"
  const signed = entryForm.direction === "spends" ? -cents : cents;
  if (entryId === null) {
    child.entries.push({ id: newId(), text, cents: signed });
  } else {
    const entry = child.entries.find(e => e.id === entryId);
    if (!entry) return; // the view itself shows "There is nothing here"
    entry.text = text;
    entry.cents = signed;
  }
  entryForm.error = false;
  replaceTo("/child/" + childId);
}

function leaveForm(childId: string): void {
  entryForm.error = false;
  replaceTo("/child/" + childId);
}

// ---------- Views ----------

function allLink() {
  return html`<p><a href="#/">All children</a></p>`;
}

function nothingHere() {
  return html`<p>There is nothing here</p>${allLink()}`;
}

function homeView() {
  const total = money.children.reduce((sum, c) => sum + balance(c), 0);
  return html`
    <ul aria-label="Children">
      ${money.children.map(
        c => html`<li key=${c.id}><a href=${"#/child/" + c.id}>${c.name}</a> ${fmt(balance(c))}</li>`
      )}
    </ul>
    <form @submit=${addChild}>
      <label>New child <input .value=${childForm.name} @input=${e => (childForm.name = e.target.value)} /></label>
      <button>Add</button>
    </form>
    <p>All together: ${fmt(total)}</p>
  `;
}

function childView(child: Child) {
  const id = child.id;
  return html`
    <h1>${child.name}</h1>
    <p>Balance: ${fmt(balance(child))}</p>
    <p><a href=${"#/child/" + id + "/new"}>New entry</a></p>
    <ul aria-label="Entries">
      ${child.entries
        .slice()
        .reverse()
        .map(
          e => html`<li key=${e.id}>
            ${e.text} ${fmtSigned(e.cents)}
            <a href=${"#/child/" + id + "/entry/" + e.id}>Change</a>
            <button @click=${() => removeEntry(id, e.id)}>Remove</button>
          </li>`
        )}
    </ul>
    ${allLink()}
  `;
}

function formView(child: Child, entryId: string | null) {
  const id = child.id;
  return html`
    <h1>${child.name}</h1>
    <form @submit=${() => saveEntry(id, entryId)}>
      <label><input type="radio" name="direction" .checked=${entryForm.direction === "gets"} @change=${() => (entryForm.direction = "gets")} /> Gets</label>
      <label><input type="radio" name="direction" .checked=${entryForm.direction === "spends"} @change=${() => (entryForm.direction = "spends")} /> Spends</label>
      <label>What for <input .value=${entryForm.what} @input=${e => (entryForm.what = e.target.value)} /></label>
      <label>Amount <input .value=${entryForm.amount} @input=${e => (entryForm.amount = e.target.value)} /></label>
      <button>Save</button>
      <button type="button" @click=${() => leaveForm(id)}>Cancel</button>
    </form>
    ${entryForm.error ? html`<p role="alert">Please fill in both fields</p>` : null}
    ${allLink()}
  `;
}

class PocketMoneyApp extends JodsElement {
  render() {
    const r = parseRoute(nav.hash);
    if (r.view === "home") return homeView();
    if (r.view === "missing") return nothingHere();
    const child = findChild(r.id);
    if (!child) return nothingHere();
    if (r.view === "child") return childView(child);
    if (r.view === "new") return formView(child, null);
    const entryId = r.entry;
    if (!child.entries.some(e => e.id === entryId)) return nothingHere();
    return formView(child, entryId);
  }
}
PocketMoneyApp.define("pocket-money-app");

// ---------- Start ----------

window.addEventListener("hashchange", syncRoute);
syncRoute();
document.querySelector("#app")!.append(document.createElement("pocket-money-app"));
