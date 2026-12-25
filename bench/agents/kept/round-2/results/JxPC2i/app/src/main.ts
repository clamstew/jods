import { store } from "jods";
import { persist } from "jods/persist/local";
import { html, render } from "jods/html";

type Kind = "gets" | "spends";
type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

// The new data lives under its own key. The old page's key is only read, never written.
const DATA_KEY = "pocket-money-app";
const OLD_KEY = "pocket-money";

const app = document.querySelector<HTMLDivElement>("#app")!;

// Saved data: children and their entries (newest entry first).
const state = store({
  migrated: false,
  children: [] as Child[],
});

// Screen-only data: the new child field and the entry form.
const ui = store({
  newChild: "",
  formError: "",
  draft: { kind: "gets" as Kind, what: "", amount: "" },
});

// ---------- helpers ----------

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

// Cents as digits without sign: 1250 -> "12.50"
function digits(cents: number): string {
  const abs = Math.abs(cents);
  return `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

function money(cents: number): string {
  return (cents < 0 ? "-" : "") + "$" + digits(cents);
}

function signedMoney(cents: number): string {
  return cents < 0 ? money(cents) : "+" + money(cents);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

// Returns cents above 0, or null when the text is not a number above 0.
function parseAmount(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

function targetValue(e: Event): string {
  return (e.target as HTMLInputElement).value;
}

function findChild(id: string): Child | undefined {
  return state.children.find((c) => c.id === id);
}

function childHref(childId: string): string {
  return `#/child/${childId}`;
}

function entryHref(childId: string, entryId: string): string {
  return `#/child/${childId}/entry/${entryId}`;
}

// ---------- saved data: check and migration ----------

function isSavedState(data: any): boolean {
  if (typeof data !== "object" || data === null) return false;
  if (typeof data.migrated !== "boolean" || !Array.isArray(data.children)) return false;
  return data.children.every(
    (c: any) =>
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
          Number.isSafeInteger(e.cents),
      ),
  );
}

// Reads the old page's data. Returns null when it is missing or cannot be used.
function readOldData(): Child[] | null {
  let raw: string | null;
  try {
    raw = localStorage.getItem(OLD_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;

  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null || Array.isArray(data)) return null;

    const children: Child[] = [];
    for (const [name, rows] of Object.entries(data)) {
      if (name.trim() === "" || !Array.isArray(rows)) return null;
      const entries: Entry[] = [];
      // The old list has the newest last; the new list has the newest first.
      for (const row of rows) {
        if (!Array.isArray(row) || row.length !== 2) return null;
        const [text, amount] = row;
        if (typeof text !== "string" || typeof amount !== "string") return null;
        if (!/^[+-]?\d+(\.\d+)?$/.test(amount)) return null;
        const cents = Math.round(Number(amount) * 100);
        if (!Number.isSafeInteger(cents)) return null;
        entries.unshift({ id: newId(), text, cents });
      }
      children.push({ id: newId(), name, entries });
    }
    return children;
  } catch {
    return null;
  }
}

// ---------- routes ----------

type Route =
  | { view: "all" }
  | { view: "child"; child: Child }
  | { view: "new"; child: Child }
  | { view: "entry"; child: Child; entry: Entry }
  | { view: "missing" };

function currentRoute(): Route {
  const path = location.hash.replace(/^#/, "");
  if (path === "" || path === "/") return { view: "all" };

  let m = /^\/child\/([^/]+)$/.exec(path);
  if (m) {
    const child = findChild(m[1]);
    return child ? { view: "child", child } : { view: "missing" };
  }

  m = /^\/child\/([^/]+)\/new$/.exec(path);
  if (m) {
    const child = findChild(m[1]);
    return child ? { view: "new", child } : { view: "missing" };
  }

  m = /^\/child\/([^/]+)\/entry\/([^/]+)$/.exec(path);
  if (m) {
    const child = findChild(m[1]);
    const entryId = m[2];
    const entry = child?.entries.find((en) => en.id === entryId);
    return child && entry ? { view: "entry", child, entry } : { view: "missing" };
  }

  return { view: "missing" };
}

// ---------- actions ----------

function addChild(e: Event): void {
  e.preventDefault();
  const name = ui.newChild.trim();
  if (name === "" || state.children.some((c) => c.name === name)) return;
  state.children.push({ id: newId(), name, entries: [] });
  ui.newChild = "";
}

function removeEntry(childId: string, entryId: string): void {
  const child = findChild(childId);
  if (!child) return;
  const i = child.entries.findIndex((en) => en.id === entryId);
  if (i >= 0) child.entries.splice(i, 1);
}

// Goes to the child page without a history entry for the form, so Back does not return to it.
function leave(childId: string): void {
  history.replaceState(null, "", childHref(childId));
  ui.formError = "";
  show();
}

function saveDraft(childId: string, entryId: string | null): void {
  const text = ui.draft.what.trim();
  const amount = parseAmount(ui.draft.amount);
  if (text === "" || amount === null) {
    ui.formError = "Please fill in both fields";
    return;
  }

  const child = findChild(childId);
  if (child) {
    const cents = ui.draft.kind === "spends" ? -amount : amount;
    if (entryId === null) {
      child.entries.unshift({ id: newId(), text, cents });
    } else {
      const entry = child.entries.find((en) => en.id === entryId);
      if (entry) {
        entry.text = text;
        entry.cents = cents;
      }
    }
  }
  leave(childId);
}

// ---------- views ----------

function allView() {
  const total = state.children.reduce((sum, c) => sum + balance(c), 0);
  const rows = state.children.map(
    (c) => html`<li key=${c.id}><a href=${childHref(c.id)}>${c.name}</a> ${money(balance(c))}</li>`,
  );
  return html`
    <h1>Pocket money</h1>
    <ul aria-label="Children">${rows}</ul>
    <form @submit=${addChild}>
      <label for="new-child">New child</label>
      <input id="new-child" .value=${ui.newChild} @input=${(e: Event) => { ui.newChild = targetValue(e); }} />
      <button type="submit">Add</button>
    </form>
    <p>All together: ${money(total)}</p>
  `;
}

function childView(child: Child) {
  const rows = child.entries.map(
    (en) => html`
      <li key=${en.id}>
        <span>${en.text}</span> <span>${signedMoney(en.cents)}</span>
        <a href=${entryHref(child.id, en.id)}>Change</a>
        <button type="button" @click=${() => removeEntry(child.id, en.id)}>Remove</button>
      </li>`,
  );
  return html`
    <p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <p>Balance: ${money(balance(child))}</p>
    <p><a href=${childHref(child.id) + "/new"}>New entry</a></p>
    <ul aria-label="Entries">${rows}</ul>
  `;
}

function formView(child: Child, entry: Entry | null) {
  const d = ui.draft;
  const entryId = entry ? entry.id : null;
  return html`
    <p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <form @submit=${(e: Event) => { e.preventDefault(); saveDraft(child.id, entryId); }}>
      <input type="radio" id="gets" name="kind" .checked=${d.kind === "gets"} @change=${() => { ui.draft.kind = "gets"; }} />
      <label for="gets">Gets</label>
      <input type="radio" id="spends" name="kind" .checked=${d.kind === "spends"} @change=${() => { ui.draft.kind = "spends"; }} />
      <label for="spends">Spends</label>
      <label for="what">What for</label>
      <input id="what" .value=${d.what} @input=${(e: Event) => { ui.draft.what = targetValue(e); }} />
      <label for="amount">Amount</label>
      <input id="amount" inputmode="decimal" .value=${d.amount} @input=${(e: Event) => { ui.draft.amount = targetValue(e); }} />
      ${ui.formError ? html`<p class="error">${ui.formError}</p>` : null}
      <button type="submit">Save</button>
      <button type="button" @click=${() => leave(child.id)}>Cancel</button>
    </form>
  `;
}

function missingView() {
  return html`
    <h1>There is nothing here</h1>
    <p><a href="#/">All children</a></p>
  `;
}

function show(): void {
  const route = currentRoute();
  let view;
  if (route.view === "all") view = allView();
  else if (route.view === "child") view = childView(route.child);
  else if (route.view === "new") view = formView(route.child, null);
  else if (route.view === "entry") view = formView(route.child, route.entry);
  else view = missingView();
  render(app, view);
}

// Called when the address changes (link, Back, Forward, or a new tab).
function onRouteChange(): void {
  const route = currentRoute();
  ui.formError = "";
  if (route.view === "new") {
    ui.draft = { kind: "gets", what: "", amount: "" };
  } else if (route.view === "entry") {
    const e = route.entry;
    ui.draft = {
      kind: e.cents < 0 ? "spends" : "gets",
      what: e.text,
      amount: digits(e.cents),
    };
  }
  show();
}

// ---------- start ----------

persist(state, DATA_KEY, { validate: isSavedState });

if (!state.migrated) {
  // Done once. What comes after is kept only in the new key.
  state.children = readOldData() ?? [];
  state.migrated = true;
}

state.subscribe(show);
ui.subscribe(show);
window.addEventListener("hashchange", onRouteChange);
onRouteChange();
