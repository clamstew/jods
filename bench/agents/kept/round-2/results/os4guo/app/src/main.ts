import { store } from "jods";
import { html, render, type HtmlResult } from "jods/html";
import { persist } from "jods/persist/local";

// Amounts are whole cents. Minus means the child spent the money.
type Entry = { id: string; text: string; amount: number };
// Entries are kept oldest first, like the old page did. They are shown newest first.
type Child = { id: string; name: string; entries: Entry[] };
type Kind = "gets" | "spends";
type Route =
  | { view: "home" }
  | { view: "child"; child: string }
  | { view: "new"; child: string }
  | { view: "entry"; child: string; entry: string }
  | { view: "missing" };
type FormRoute = Extract<Route, { view: "new" | "entry" }>;

// The old page's data. This app never writes to it.
const OLD_KEY = "pocket-money";
const NEW_KEY = "pocket-money-v2";
const FORM_ERROR = "Please fill in both fields";

const app = document.querySelector<HTMLElement>("#app")!;

const state = store({
  children: [] as Child[],
  migrated: false, // true once the old page's data has been taken over
});

// Not saved: the address and what is typed in the forms.
const ui = store({
  hash: "",
  newName: "",
  kind: "gets" as Kind,
  text: "",
  amount: "",
  formError: "",
});

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function isChild(c: any): boolean {
  return (
    typeof c === "object" &&
    c !== null &&
    typeof c.id === "string" &&
    typeof c.name === "string" &&
    Array.isArray(c.entries) &&
    c.entries.every(
      (e: any) =>
        typeof e === "object" &&
        e !== null &&
        typeof e.id === "string" &&
        typeof e.text === "string" &&
        Number.isSafeInteger(e.amount),
    )
  );
}

// "5", "5.5", "5.50", and with allowMinus "-2.50". Returns cents, or null.
function parseAmount(s: string, allowMinus: boolean): number | null {
  const m = /^(-?)(\d+\.?\d*|\.\d+)$/.exec(s.trim());
  if (!m || (m[1] === "-" && !allowMinus)) return null;
  const cents = Math.round(Number(m[2]) * 100);
  if (!Number.isSafeInteger(cents)) return null;
  return m[1] === "-" ? -cents : cents;
}

// Reads the old page's data once. If anything in it is damaged, nothing is taken over.
function readOldChildren(): Child[] {
  let raw: string | null;
  try {
    raw = localStorage.getItem(OLD_KEY);
  } catch {
    return [];
  }
  if (raw === null) return [];

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return [];

  const children: Child[] = [];
  for (const [name, rows] of Object.entries(data)) {
    if (name.trim() === "" || !Array.isArray(rows)) return [];
    const entries: Entry[] = [];
    for (const row of rows) {
      if (
        !Array.isArray(row) ||
        row.length !== 2 ||
        typeof row[0] !== "string" ||
        typeof row[1] !== "string"
      ) {
        return [];
      }
      const amount = parseAmount(row[1], true);
      if (amount === null) return [];
      entries.push({ id: newId(), text: row[0], amount });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

persist(state, NEW_KEY, {
  validate: (d: any) =>
    Array.isArray(d?.children) &&
    typeof d.migrated === "boolean" &&
    d.children.every(isChild),
});

if (!state.migrated) {
  state.children.push(...readOldChildren());
  state.migrated = true;
}

function parseRoute(hash: string): Route {
  const path = hash.startsWith("#") ? hash.slice(1) : hash;
  if (path === "" || path === "/") return { view: "home" };
  const p = path.split("/"); // "/child/<id>/entry/<id>" gives ["", "child", id, "entry", id]
  if (p[0] === "" && p[1] === "child" && p[2]) {
    if (p.length === 3) return { view: "child", child: p[2] };
    if (p.length === 4 && p[3] === "new") return { view: "new", child: p[2] };
    if (p.length === 5 && p[3] === "entry" && p[4]) {
      return { view: "entry", child: p[2], entry: p[4] };
    }
  }
  return { view: "missing" };
}

function findChild(id: string): Child | undefined {
  return state.children.find((c) => c.id === id);
}

function balance(c: Child): number {
  return c.entries.reduce((sum, e) => sum + e.amount, 0);
}

function money(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

function signedMoney(cents: number): string {
  return (cents > 0 ? "+" : "") + money(cents);
}

function addChild() {
  const name = ui.newName.trim();
  if (name === "" || state.children.some((c) => c.name.trim() === name)) return;
  state.children.push({ id: newId(), name, entries: [] });
  ui.newName = "";
}

function removeEntry(c: Child, id: string) {
  c.entries = c.entries.filter((e) => e.id !== id);
}

// Fills the form from the entry being changed, or from empty values for a new one.
function loadDraft(route: FormRoute) {
  ui.formError = "";
  if (route.view === "new") {
    ui.kind = "gets";
    ui.text = "";
    ui.amount = "";
    return;
  }
  const entry = findChild(route.child)?.entries.find((e) => e.id === route.entry);
  if (entry) {
    ui.kind = entry.amount < 0 ? "spends" : "gets";
    ui.text = entry.text;
    ui.amount = (Math.abs(entry.amount) / 100).toFixed(2);
  }
}

function save(route: FormRoute) {
  const child = findChild(route.child);
  if (!child) return;
  const cents = parseAmount(ui.amount, false);
  const text = ui.text.trim();
  if (text === "" || cents === null || cents <= 0) {
    ui.formError = FORM_ERROR;
    return;
  }
  const amount = ui.kind === "spends" ? -cents : cents;
  if (route.view === "new") {
    child.entries.push({ id: newId(), text, amount });
  } else {
    const entry = child.entries.find((e) => e.id === route.entry);
    if (!entry) return;
    entry.text = text;
    entry.amount = amount;
  }
  ui.formError = "";
  // replace: Back must not lead to the form again
  location.replace(`#/child/${child.id}`);
}

function cancel(childId: string) {
  ui.formError = "";
  location.replace(`#/child/${childId}`);
}

function missingView(): HtmlResult {
  return html`<p>There is nothing here</p>
    <p><a href="#/">All children</a></p>`;
}

function homeView(): HtmlResult {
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
    <form @submit=${(e) => { e.preventDefault(); addChild(); }}>
      <label for="new-child">New child</label>
      <input id="new-child" .value=${ui.newName} @input=${(e) => { ui.newName = e.target.value; }} />
      <button>Add</button>
    </form>
    <p>All together: ${money(total)}</p>
  `;
}

function childView(c: Child): HtmlResult {
  const newestFirst = [...c.entries].reverse();
  return html`
    <p><a href="#/">All children</a></p>
    <h1>${c.name}</h1>
    <p>Balance: ${money(balance(c))}</p>
    <p><a href=${"#/child/" + c.id + "/new"}>New entry</a></p>
    <ul aria-label="Entries">
      ${newestFirst.map(
        (e) => html`<li key=${e.id}>
          ${e.text} ${signedMoney(e.amount)}
          <a href=${"#/child/" + c.id + "/entry/" + e.id}>Change</a>
          <button type="button" @click=${() => removeEntry(c, e.id)}>Remove</button>
        </li>`,
      )}
    </ul>
  `;
}

function formView(route: FormRoute, c: Child): HtmlResult {
  return html`
    <p><a href="#/">All children</a></p>
    <form @submit=${(e) => { e.preventDefault(); save(route); }}>
      <input type="radio" id="kind-gets" name="kind" .checked=${ui.kind === "gets"}
        @change=${() => { ui.kind = "gets"; }} />
      <label for="kind-gets">Gets</label>
      <input type="radio" id="kind-spends" name="kind" .checked=${ui.kind === "spends"}
        @change=${() => { ui.kind = "spends"; }} />
      <label for="kind-spends">Spends</label>
      <label for="what">What for</label>
      <input id="what" .value=${ui.text} @input=${(e) => { ui.text = e.target.value; }} />
      <label for="amount">Amount</label>
      <input id="amount" inputmode="decimal" .value=${ui.amount}
        @input=${(e) => { ui.amount = e.target.value; }} />
      <button>Save</button>
      <button type="button" @click=${() => cancel(c.id)}>Cancel</button>
    </form>
    ${ui.formError && html`<p role="alert">${ui.formError}</p>`}
  `;
}

function currentView(route: Route): HtmlResult {
  if (route.view === "home") return homeView();
  if (route.view === "missing") return missingView();
  const c = findChild(route.child);
  if (!c) return missingView();
  if (route.view === "child") return childView(c);
  if (route.view === "entry" && !c.entries.some((e) => e.id === route.entry)) {
    return missingView();
  }
  return formView(route, c);
}

function draw() {
  render(app, currentView(parseRoute(ui.hash)));
}

function onHash() {
  const route = parseRoute(location.hash);
  if (route.view === "new" || route.view === "entry") loadDraft(route);
  ui.hash = location.hash;
}

onHash();
addEventListener("hashchange", onHash);
state.subscribe(draw);
ui.subscribe(draw);
