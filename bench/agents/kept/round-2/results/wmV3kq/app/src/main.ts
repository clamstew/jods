import { store } from "jods";
import { html, render, type HtmlResult } from "jods/html";
import { persist } from "jods/persist/local";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

// The old page's key. It is only read here, never written.
const OLD_KEY = "pocket-money";
// The key of this page. It must differ from OLD_KEY.
const NEW_KEY = "pocket-money-app";

const state = store({
  migrated: false,
  nextId: 1,
  children: [] as Child[],
});

// Typed text and other things that are not saved.
const ui = store({
  newChild: "",
  formKey: "",
  kind: "gets" as "gets" | "spends",
  what: "",
  amount: "",
  error: "",
});

const app = document.querySelector<HTMLElement>("#app")!;

type Route =
  | { view: "home" }
  | { view: "child"; childId: string }
  | { view: "new"; childId: string }
  | { view: "entry"; childId: string; entryId: string }
  | { view: "missing" };

function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#/, "").split("/").filter(part => part !== "");
  if (parts.length === 0) return { view: "home" };
  if (parts[0] !== "child" || parts.length < 2) return { view: "missing" };
  const childId = parts[1];
  if (parts.length === 2) return { view: "child", childId };
  if (parts.length === 3 && parts[2] === "new") return { view: "new", childId };
  if (parts.length === 4 && parts[2] === "entry") {
    return { view: "entry", childId, entryId: parts[3] };
  }
  return { view: "missing" };
}

function newId(): string {
  const id = String(state.nextId);
  state.nextId += 1;
  return id;
}

function findChild(id: string): Child | undefined {
  return state.children.find(child => child.id === id);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, entry) => sum + entry.cents, 0);
}

// 1234 -> "$12.34", -250 -> "-$2.50"
function money(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

// An entry: "+$5.00" or "-$2.50"
function signed(cents: number): string {
  return (cents < 0 ? "" : "+") + money(cents);
}

// Text such as "5", "5.5", "5.00" or "-2.50" to cents. Null if it is not a number.
function toCents(text: string): number | null {
  const t = text.trim();
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100) + 0; // + 0 turns -0 into 0
  return Number.isSafeInteger(cents) ? cents : null;
}

function isValidState(data: any): boolean {
  if (!data || typeof data !== "object") return false;
  if (typeof data.migrated !== "boolean") return false;
  if (!Number.isSafeInteger(data.nextId)) return false;
  if (!Array.isArray(data.children)) return false;
  return data.children.every(
    (child: any) =>
      child &&
      typeof child.id === "string" &&
      typeof child.name === "string" &&
      Array.isArray(child.entries) &&
      child.entries.every(
        (entry: any) =>
          entry &&
          typeof entry.id === "string" &&
          typeof entry.text === "string" &&
          Number.isSafeInteger(entry.cents),
      ),
  );
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

// Takes over the children of the old page. Its key is read only, and only once.
// If the old data cannot be used, nothing is taken over.
function importOldPage(): void {
  state.migrated = true;
  const raw = readStorage(OLD_KEY);
  if (raw === null) return;

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return;

  let id = state.nextId;
  const children: Child[] = [];
  for (const [name, list] of Object.entries(data)) {
    if (!Array.isArray(list)) return;
    const entries: Entry[] = [];
    for (const pair of list) {
      if (
        !Array.isArray(pair) ||
        pair.length !== 2 ||
        typeof pair[0] !== "string" ||
        typeof pair[1] !== "string"
      ) {
        return;
      }
      const cents = toCents(pair[1]);
      if (cents === null) return;
      // In the old page the newest entry is the last one. Here, too, the list is kept in that order.
      entries.push({ id: String(id++), text: pair[0], cents });
    }
    children.push({ id: String(id++), name, entries });
  }
  state.children = children;
  state.nextId = id;
}

function goTo(hash: string): void {
  // Replace the form in the history, so that Back does not lead to it again.
  history.replaceState(null, "", hash);
  draw();
}

function addChild(event: Event): void {
  event.preventDefault();
  const name = ui.newChild.trim();
  if (name !== "" && !state.children.some(child => child.name === name)) {
    state.children.push({ id: newId(), name, entries: [] });
    ui.newChild = "";
  }
  draw();
}

function removeEntry(childId: string, entryId: string): void {
  const child = findChild(childId);
  if (child) child.entries = child.entries.filter(entry => entry.id !== entryId);
  draw();
}

function saveEntry(childId: string, entryId: string | null): void {
  const text = ui.what.trim();
  const cents = toCents(ui.amount);
  if (text === "" || cents === null || cents <= 0) {
    ui.error = "Please fill in both fields";
    draw();
    return;
  }
  const child = findChild(childId);
  if (child) {
    const signedCents = ui.kind === "spends" ? -cents : cents;
    if (entryId === null) {
      child.entries.push({ id: newId(), text, cents: signedCents });
    } else {
      const entry = child.entries.find(en => en.id === entryId);
      if (entry) {
        entry.text = text;
        entry.cents = signedCents;
      }
    }
  }
  ui.error = "";
  goTo(`#/child/${childId}`);
}

function cancelForm(childId: string): void {
  ui.error = "";
  goTo(`#/child/${childId}`);
}

function missingView(): HtmlResult {
  return html`<p>There is nothing here</p>
    <p><a href="#/">All children</a></p>`;
}

function homeView(): HtmlResult {
  const total = state.children.reduce((sum, child) => sum + balance(child), 0);
  return html`<h1>Pocket money</h1>
    <form @submit=${addChild}>
      <label>New child <input .value=${ui.newChild} @input=${(e: any) => { ui.newChild = e.target.value; }} /></label>
      <button type="submit">Add</button>
    </form>
    <ul aria-label="Children">
      ${state.children.map(
        child => html`<li key=${child.id}>
          <a href=${`#/child/${child.id}`}>${child.name}</a> ${money(balance(child))}
        </li>`,
      )}
    </ul>
    <p>All together: ${money(total)}</p>`;
}

function childView(child: Child): HtmlResult {
  return html`<h1>${child.name}</h1>
    <p>Balance: ${money(balance(child))}</p>
    <p><a href=${`#/child/${child.id}/new`}>New entry</a></p>
    <ul aria-label="Entries">
      ${child.entries.slice().reverse().map(
        entry => html`<li key=${entry.id}>
          ${entry.text} ${signed(entry.cents)}
          <a href=${`#/child/${child.id}/entry/${entry.id}`}>Change</a>
          <button type="button" @click=${() => removeEntry(child.id, entry.id)}>Remove</button>
        </li>`,
      )}
    </ul>
    <p><a href="#/">All children</a></p>`;
}

function formView(child: Child, entry: Entry | null): HtmlResult {
  return html`<h1>${child.name}</h1>
    <form @submit=${(e: Event) => { e.preventDefault(); saveEntry(child.id, entry ? entry.id : null); }}>
      <fieldset>
        <label><input type="radio" name="kind" .checked=${ui.kind === "gets"} @change=${() => { ui.kind = "gets"; }} /> Gets</label>
        <label><input type="radio" name="kind" .checked=${ui.kind === "spends"} @change=${() => { ui.kind = "spends"; }} /> Spends</label>
      </fieldset>
      <label>What for <input .value=${ui.what} @input=${(e: any) => { ui.what = e.target.value; }} /></label>
      <label>Amount <input inputmode="decimal" .value=${ui.amount} @input=${(e: any) => { ui.amount = e.target.value; }} /></label>
      ${ui.error !== "" && html`<p class="error" role="alert">${ui.error}</p>`}
      <button type="submit">Save</button>
      <button type="button" @click=${() => cancelForm(child.id)}>Cancel</button>
    </form>
    <p><a href="#/">All children</a></p>`;
}

function draw(): void {
  const route = parseRoute(location.hash);
  const child = route.view === "home" || route.view === "missing" ? undefined : findChild(route.childId);
  const entry =
    route.view === "entry" && child ? child.entries.find(en => en.id === route.entryId) : undefined;

  // When the form is opened, or another form is opened, its fields start with the saved values.
  const formKey =
    route.view === "new" ? `new:${route.childId}` :
    route.view === "entry" ? `entry:${route.childId}:${route.entryId}` : "";
  if (formKey !== ui.formKey) {
    ui.formKey = formKey;
    ui.error = "";
    ui.what = entry ? entry.text : "";
    ui.kind = entry && entry.cents < 0 ? "spends" : "gets";
    ui.amount = entry ? (Math.abs(entry.cents) / 100).toFixed(2) : "";
  }

  let body: HtmlResult;
  if (route.view === "home") body = homeView();
  else if (!child) body = missingView();
  else if (route.view === "child") body = childView(child);
  else if (route.view === "new") body = formView(child, null);
  else if (route.view === "entry" && entry) body = formView(child, entry);
  else body = missingView();

  render(app, body);
}

// Start: load what is saved, take over the old page once, then show the view.
// persist() writes the state at once, so the migrated flag is what tells whether the import is done.
persist(state, NEW_KEY, { validate: isValidState });
if (!state.migrated) importOldPage();

state.subscribe(() => draw(), { skipInitialCall: true });
window.addEventListener("hashchange", () => draw());
draw();
