import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { persist } from "jods/persist/local";

// The old page's data. It is only read here, never written.
const OLD_KEY = "pocket-money";
// Where this page keeps its own data.
const KEY = "pocket-money-app";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

// Saved data. Entries are in time order, oldest first.
const data = store({
  children: [] as Child[],
  migrated: false,
});

// Not saved: the current address, the new child name, and the entry form.
const route = store({ hash: "" });
const draft = store({ name: "" });
const form = store({
  kind: "gets" as "gets" | "spends",
  text: "",
  amount: "",
  error: "",
});

function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

// ---------- money ----------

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

// Form input in dollars, such as "5", "5.5" or "5.00". Returns cents, or null if not above 0.
function parseDollars(text: string): number | null {
  const t = text.trim();
  if (!/^(\d{1,9}(\.\d{0,2})?|\.\d{1,2})$/.test(t)) return null;
  const cents = Math.round(parseFloat(t) * 100);
  return cents > 0 ? cents : null;
}

// Old page amount, such as "5.00" or "-2.50". Returns cents, or null if damaged.
function parseOld(text: string): number | null {
  if (!/^-?\d{1,9}(\.\d{1,2})?$/.test(text)) return null;
  return Math.round(parseFloat(text) * 100) + 0;
}

// ---------- saved data ----------

function isEntry(x: any): x is Entry {
  return !!x && typeof x.id === "string" && typeof x.text === "string" && Number.isSafeInteger(x.cents);
}

function isChild(x: any): x is Child {
  return (
    !!x &&
    typeof x.id === "string" &&
    typeof x.name === "string" &&
    Array.isArray(x.entries) &&
    x.entries.every(isEntry)
  );
}

// Reads the old page's data. Returns null if it is missing or cannot be used as a whole.
function readOld(): { name: string; entries: { text: string; cents: number }[] }[] | null {
  let raw: string | null;
  try {
    raw = localStorage.getItem(OLD_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;

  const children: { name: string; entries: { text: string; cents: number }[] }[] = [];
  for (const [name, rows] of Object.entries(parsed)) {
    if (!Array.isArray(rows)) return null;
    const entries: { text: string; cents: number }[] = [];
    for (const row of rows) {
      if (!Array.isArray(row) || row.length !== 2 || typeof row[0] !== "string" || typeof row[1] !== "string") {
        return null;
      }
      const cents = parseOld(row[1]);
      if (cents === null) return null;
      entries.push({ text: row[0], cents });
    }
    children.push({ name, entries });
  }
  return children;
}

// Is anything saved under our key yet? If so, the old data was taken over before.
function alreadySaved(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return true;
  }
}

const wasSaved = alreadySaved();
persist(data, KEY, {
  validate: (saved: any) => !!saved && Array.isArray(saved.children) && saved.children.every(isChild),
});
if (!wasSaved) {
  // First open: take over the old children and their entries, in the same order.
  const old = readOld() ?? [];
  data.children = old.map(c => ({
    id: newId(),
    name: c.name,
    entries: c.entries.map(e => ({ id: newId(), text: e.text, cents: e.cents })),
  }));
  data.migrated = true;
}

// ---------- routes ----------

type View =
  | { name: "all" }
  | { name: "child"; childId: string }
  | { name: "new"; childId: string }
  | { name: "entry"; childId: string; entryId: string }
  | { name: "missing" };

function parseRoute(hash: string): View {
  const path = hash.replace(/^#/, "").replace(/\/+$/, "");
  if (path === "") return { name: "all" };
  let m = /^\/child\/([^/]+)$/.exec(path);
  if (m) return { name: "child", childId: m[1] };
  m = /^\/child\/([^/]+)\/new$/.exec(path);
  if (m) return { name: "new", childId: m[1] };
  m = /^\/child\/([^/]+)\/entry\/([^/]+)$/.exec(path);
  if (m) return { name: "entry", childId: m[1], entryId: m[2] };
  return { name: "missing" };
}

function findChild(id: string): Child | undefined {
  return data.children.find(c => c.id === id);
}

// Fills the form for a new entry (Gets, empty) or for a saved entry.
function openForm(v: View): void {
  form.kind = "gets";
  form.text = "";
  form.amount = "";
  form.error = "";
  if (v.name === "entry") {
    const entry = findChild(v.childId)?.entries.find(e => e.id === v.entryId);
    if (entry) {
      form.kind = entry.cents < 0 ? "spends" : "gets";
      form.text = entry.text;
      form.amount = (Math.abs(entry.cents) / 100).toFixed(2);
    }
  }
}

// Reads the address and sets up what that view needs. Runs on load and on hashchange.
function syncRoute(): void {
  route.hash = location.hash;
  const v = parseRoute(location.hash);
  if (v.name === "new" || v.name === "entry") openForm(v);
}

// Replace: the current history entry is changed, so Back does not return to the form.
function goTo(hash: string, replace = false): void {
  if (replace) {
    history.replaceState(null, "", hash);
    syncRoute();
  } else {
    location.hash = hash;
  }
}

// ---------- actions ----------

function addChild(): void {
  const name = draft.name.trim();
  if (name === "") return;
  if (data.children.some(c => c.name === name)) return;
  data.children.push({ id: newId(), name, entries: [] });
  draft.name = "";
}

function removeEntry(child: Child, entryId: string): void {
  const i = child.entries.findIndex(e => e.id === entryId);
  if (i >= 0) child.entries.splice(i, 1);
}

function saveForm(childId: string, entryId: string | null): void {
  const child = findChild(childId);
  const entry = entryId === null ? undefined : child?.entries.find(e => e.id === entryId);
  if (!child || (entryId !== null && !entry)) {
    syncRoute();
    return;
  }
  const text = form.text.trim();
  const cents = parseDollars(form.amount);
  if (text === "" || cents === null) {
    form.error = "Please fill in both fields";
    return;
  }
  const value = form.kind === "spends" ? -cents : cents;
  if (entry) {
    entry.text = text;
    entry.cents = value;
  } else {
    child.entries.push({ id: newId(), text, cents: value });
  }
  form.error = "";
  goTo(`#/child/${childId}`, true);
}

// ---------- views ----------

function allChildrenLink() {
  return html`<p><a href="#/">All children</a></p>`;
}

function homeView() {
  const total = data.children.reduce((sum, c) => sum + balance(c), 0);
  return html`
    <h1>Pocket money</h1>
    <ul aria-label="Children">
      ${data.children.map(
        c => html`<li key=${c.id}>
          <a href=${"#/child/" + c.id}>${c.name}</a> <span>${money(balance(c))}</span>
        </li>`
      )}
    </ul>
    <p>All together: ${money(total)}</p>
    <form @submit=${(e: Event) => { e.preventDefault(); addChild(); }}>
      <label>New child <input .value=${draft.name} @input=${(e: any) => (draft.name = e.target.value)} /></label>
      <button>Add</button>
    </form>
  `;
}

function childView(child: Child) {
  return html`
    <h1>${child.name}</h1>
    <p>Balance: ${money(balance(child))}</p>
    <p><a href=${"#/child/" + child.id + "/new"}>New entry</a></p>
    <ul aria-label="Entries">
      ${child.entries
        .slice()
        .reverse()
        .map(
          e => html`<li key=${e.id}>
            <span>${e.text}</span> <span>${signed(e.cents)}</span>
            <a href=${"#/child/" + child.id + "/entry/" + e.id}>Change</a>
            <button type="button" @click=${() => removeEntry(child, e.id)}>Remove</button>
          </li>`
        )}
    </ul>
    ${allChildrenLink()}
  `;
}

function formView(child: Child, entryId: string | null) {
  const childId = child.id;
  return html`
    <h1>${child.name}</h1>
    <form @submit=${(e: Event) => { e.preventDefault(); saveForm(childId, entryId); }}>
      <fieldset>
        <label><input type="radio" name="kind" .checked=${form.kind === "gets"} @change=${() => { form.kind = "gets"; }} /> Gets</label>
        <label><input type="radio" name="kind" .checked=${form.kind === "spends"} @change=${() => { form.kind = "spends"; }} /> Spends</label>
      </fieldset>
      <label>What for <input .value=${form.text} @input=${(e: any) => (form.text = e.target.value)} /></label>
      <label>Amount <input .value=${form.amount} @input=${(e: any) => (form.amount = e.target.value)} /></label>
      <p role="alert">${form.error}</p>
      <button>Save</button>
      <button type="button" @click=${() => goTo("#/child/" + childId, true)}>Cancel</button>
    </form>
    ${allChildrenLink()}
  `;
}

function missingView() {
  return html`
    <h1>Pocket money</h1>
    <p>There is nothing here</p>
    ${allChildrenLink()}
  `;
}

class PocketApp extends JodsElement {
  render() {
    const v = parseRoute(route.hash);
    switch (v.name) {
      case "all":
        return homeView();
      case "child": {
        const child = findChild(v.childId);
        return child ? childView(child) : missingView();
      }
      case "new": {
        const child = findChild(v.childId);
        return child ? formView(child, null) : missingView();
      }
      case "entry": {
        const child = findChild(v.childId);
        const entry = child?.entries.find(e => e.id === v.entryId);
        return child && entry ? formView(child, entry.id) : missingView();
      }
      default:
        return missingView();
    }
  }
}
PocketApp.define("pocket-app");

window.addEventListener("hashchange", syncRoute);
syncRoute();

const app = document.querySelector("#app")!;
app.append(document.createElement("pocket-app"));
