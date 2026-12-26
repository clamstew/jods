import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { persist } from "jods/persist/local";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

const KEY = "pocket-money-2";
const OLD_KEY = "pocket-money";

// Saved data: children and their entries. Entries are kept oldest first.
const data = store({ children: [] as Child[], migrated: false });

// The current address, after "#". Not saved.
const nav = store({ hash: null as string | null });

// What the user is typing. Not saved, and no undo steps.
const ui = store({
  newChild: "",
  kind: "gets" as "gets" | "spends",
  text: "",
  amount: "",
  error: false,
});

let seq = 0;
function newId(): string {
  seq += 1;
  return Date.now().toString(36) + seq.toString(36) + Math.random().toString(36).slice(2, 7);
}

function isSaved(d: any): boolean {
  return (
    Array.isArray(d.children) &&
    typeof d.migrated === "boolean" &&
    d.children.every(
      (c: any) =>
        c &&
        typeof c.id === "string" &&
        typeof c.name === "string" &&
        Array.isArray(c.entries) &&
        c.entries.every(
          (en: any) =>
            en && typeof en.id === "string" && typeof en.text === "string" && Number.isInteger(en.cents),
        ),
    )
  );
}

persist(data, KEY, { validate: isSaved });

// The old page saved { "Mia": [["Pocket money", "5.00"], ...], ... }, newest entry last.
// Anything damaged means nothing is taken over.
function readOld(): Child[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(OLD_KEY);
  } catch {
    return [];
  }
  if (raw === null) return [];
  let old: unknown;
  try {
    old = JSON.parse(raw);
  } catch {
    return [];
  }
  if (typeof old !== "object" || old === null || Array.isArray(old)) return [];
  const children: Child[] = [];
  for (const name of Object.keys(old)) {
    const list = (old as Record<string, unknown>)[name];
    if (!Array.isArray(list)) return [];
    const entries: Entry[] = [];
    for (const item of list) {
      if (!Array.isArray(item) || item.length !== 2) return [];
      const [text, amount] = item;
      if (typeof text !== "string") return [];
      if (typeof amount === "string" && amount.trim() === "") return [];
      if (typeof amount !== "string" && typeof amount !== "number") return [];
      const n = Number(amount);
      if (!Number.isFinite(n)) return [];
      entries.push({ id: newId(), text, cents: Math.round(n * 100) });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

// Taken over only once. Later changes in the new page are not undone by this.
if (!data.migrated) {
  data.children = readOld();
  data.migrated = true;
}

function money(cents: number): string {
  const abs = Math.abs(cents);
  const s = `$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? "-" + s : s;
}

function signed(cents: number): string {
  return cents > 0 ? "+" + money(cents) : money(cents);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, en) => sum + en.cents, 0);
}

type Route =
  | { view: "all" }
  | { view: "child"; child: Child }
  | { view: "new"; child: Child }
  | { view: "entry"; child: Child; entry: Entry }
  | { view: "missing" };

function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#/, "").split("/").filter(p => p !== "");
  if (parts.length === 0) return { view: "all" };
  if (parts[0] !== "child" || parts.length < 2) return { view: "missing" };
  const child = data.children.find(c => c.id === parts[1]);
  if (!child) return { view: "missing" };
  if (parts.length === 2) return { view: "child", child };
  if (parts.length === 3 && parts[2] === "new") return { view: "new", child };
  if (parts.length === 4 && parts[2] === "entry") {
    const entry = child.entries.find(en => en.id === parts[3]);
    if (entry) return { view: "entry", child, entry };
  }
  return { view: "missing" };
}

function setHash(hash: string) {
  nav.hash = hash;
  const route = parseRoute(hash);
  ui.error = false;
  if (route.view === "new") {
    ui.kind = "gets";
    ui.text = "";
    ui.amount = "";
  } else if (route.view === "entry") {
    ui.kind = route.entry.cents < 0 ? "spends" : "gets";
    ui.text = route.entry.text;
    ui.amount = (Math.abs(route.entry.cents) / 100).toFixed(2);
  }
}

// Replaces the current history entry, so "Back" does not return to the form.
function goTo(hash: string) {
  history.replaceState(null, "", hash);
  setHash(hash);
}

const inputValue = (e: Event) => (e.target as HTMLInputElement).value;

function addChild() {
  const name = ui.newChild.trim();
  if (!name) return;
  if (data.children.some(c => c.name === name)) return;
  data.children.push({ id: newId(), name, entries: [] });
  ui.newChild = "";
}

function removeEntry(childId: string, entryId: string) {
  const child = data.children.find(c => c.id === childId);
  if (child) child.entries = child.entries.filter(en => en.id !== entryId);
}

function save() {
  const route = parseRoute(nav.hash ?? "");
  if (route.view !== "new" && route.view !== "entry") return;
  const text = ui.text.trim();
  const amount = Number(ui.amount.trim());
  const cents = Math.round(amount * 100);
  if (!text || !Number.isFinite(amount) || cents <= 0) {
    ui.error = true;
    return;
  }
  const value = ui.kind === "spends" ? -cents : cents;
  if (route.view === "new") {
    route.child.entries.push({ id: newId(), text, cents: value });
  } else {
    route.entry.text = text;
    route.entry.cents = value;
  }
  goTo(`#/child/${route.child.id}`);
}

function cancel() {
  const route = parseRoute(nav.hash ?? "");
  if (route.view === "new" || route.view === "entry") goTo(`#/child/${route.child.id}`);
}

function view(route: Route) {
  if (route.view === "all") {
    const total = data.children.reduce((sum, c) => sum + balance(c), 0);
    return html`
      <h1>Pocket money</h1>
      <form @submit=${addChild}>
        <label for="pm-child">New child</label>
        <input id="pm-child" .value=${ui.newChild} @input=${(e: Event) => (ui.newChild = inputValue(e))} />
        <button>Add</button>
      </form>
      <ul aria-label="Children">
        ${data.children.map(
          c => html`<li key=${c.id}>
            <a href=${"#/child/" + c.id}>${c.name}</a> <span>${money(balance(c))}</span>
          </li>`,
        )}
      </ul>
      <p>All together: ${money(total)}</p>
    `;
  }

  if (route.view === "child") {
    const child = route.child;
    return html`
      <p><a href="#/">All children</a></p>
      <h1>${child.name}</h1>
      <p>Balance: ${money(balance(child))}</p>
      <p><a href=${"#/child/" + child.id + "/new"}>New entry</a></p>
      <ul aria-label="Entries">
        ${child.entries.slice().reverse().map(
          en => html`<li key=${en.id}>
            ${en.text} <span>${signed(en.cents)}</span>
            <a href=${"#/child/" + child.id + "/entry/" + en.id}>Change</a>
            <button type="button" @click=${() => removeEntry(child.id, en.id)}>Remove</button>
          </li>`,
        )}
      </ul>
    `;
  }

  if (route.view === "new" || route.view === "entry") {
    return html`
      <p><a href="#/">All children</a></p>
      <h1>${route.child.name}</h1>
      <form @submit=${save}>
        <p>
          <label><input type="radio" name="kind" .checked=${ui.kind === "gets"} @change=${() => (ui.kind = "gets")} /> Gets</label>
          <label><input type="radio" name="kind" .checked=${ui.kind === "spends"} @change=${() => (ui.kind = "spends")} /> Spends</label>
        </p>
        <p>
          <label for="pm-what">What for</label>
          <input id="pm-what" .value=${ui.text} @input=${(e: Event) => (ui.text = inputValue(e))} />
        </p>
        <p>
          <label for="pm-amount">Amount</label>
          <input id="pm-amount" inputmode="decimal" .value=${ui.amount} @input=${(e: Event) => (ui.amount = inputValue(e))} />
        </p>
        ${ui.error ? html`<p role="alert">Please fill in both fields</p>` : null}
        <p>
          <button>Save</button>
          <button type="button" @click=${cancel}>Cancel</button>
        </p>
      </form>
    `;
  }

  return html`
    <p>There is nothing here</p>
    <p><a href="#/">All children</a></p>
  `;
}

class PocketApp extends JodsElement {
  render() {
    return view(parseRoute(nav.hash ?? ""));
  }
}
PocketApp.define("pocket-app");

setHash(location.hash);
window.addEventListener("hashchange", () => {
  if (location.hash !== nav.hash) setHash(location.hash);
});

document.querySelector("#app")!.append(document.createElement("pocket-app"));
