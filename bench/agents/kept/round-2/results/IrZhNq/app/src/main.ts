import { store } from "jods";
import { html, render } from "jods/html";
import type { HtmlResult } from "jods/html";
import { persist } from "jods/persist/local";

// ---------- Data ----------

type Entry = { id: string; text: string; cents: number }; // cents < 0 means spent
type Child = { id: string; name: string; entries: Entry[] }; // entries: oldest first

const OLD_KEY = "pocket-money"; // written by the older page, never changed here
const KEY = "pocket-money-v2";

const notes = store({ children: [] as Child[] });
const ui = store({ newName: "" }); // not saved
const form = store({ gets: true, text: "", amount: "", error: false }); // not saved
let formKey = ""; // the address the form was last filled for

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function isEntry(x: any): x is Entry {
  return typeof x === "object" && x !== null && typeof x.id === "string"
    && typeof x.text === "string" && Number.isSafeInteger(x.cents);
}

function isChild(x: any): x is Child {
  return typeof x === "object" && x !== null && typeof x.id === "string"
    && typeof x.name === "string" && Array.isArray(x.entries) && x.entries.every(isEntry);
}

function parseOldAmount(s: string): number | null {
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

// Reads the old page's data. If any part of it cannot be used, nothing is taken over.
function readOld(): Child[] {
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
  for (const [name, list] of Object.entries(data)) {
    if (!Array.isArray(list)) return [];
    const entries: Entry[] = [];
    for (const item of list) {
      if (!Array.isArray(item) || item.length !== 2 || typeof item[0] !== "string" || typeof item[1] !== "string") {
        return [];
      }
      const cents = parseOldAmount(item[1]);
      if (cents === null) return [];
      entries.push({ id: newId(), text: item[0], cents });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

// Once: if the new key was never written, take over the old data and write it now.
try {
  if (localStorage.getItem(KEY) === null) {
    localStorage.setItem(KEY, JSON.stringify({ children: readOld() }));
  }
} catch {
  // Storage is blocked: start empty.
}

persist(notes, KEY, {
  validate: (data: any) =>
    typeof data === "object" && data !== null && Array.isArray(data.children) && data.children.every(isChild),
});

// ---------- Money ----------

function money(cents: number): string {
  const abs = Math.abs(cents);
  return (cents < 0 ? "-" : "") + "$" + Math.floor(abs / 100) + "." + String(abs % 100).padStart(2, "0");
}

function signed(cents: number): string {
  return cents > 0 ? "+" + money(cents) : money(cents);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

// "5", "5.5", "5.50" are accepted. Returns cents above 0, or null.
function parseDollars(s: string): number | null {
  const t = s.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents >= 1 && Number.isSafeInteger(cents) ? cents : null;
}

// ---------- Routes ----------

type Route =
  | { kind: "home" }
  | { kind: "child"; child: Child }
  | { kind: "new"; child: Child }
  | { kind: "entry"; child: Child; entry: Entry }
  | { kind: "missing" };

function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#/, "").split("/").filter((p) => p !== "");
  if (parts.length === 0) return { kind: "home" };
  if (parts[0] !== "child" || parts.length < 2) return { kind: "missing" };
  const child = notes.children.find((c) => c.id === parts[1]);
  if (!child) return { kind: "missing" };
  if (parts.length === 2) return { kind: "child", child };
  if (parts.length === 3 && parts[2] === "new") return { kind: "new", child };
  if (parts.length === 4 && parts[2] === "entry") {
    const entry = child.entries.find((e) => e.id === parts[3]);
    if (entry) return { kind: "entry", child, entry };
  }
  return { kind: "missing" };
}

// ---------- Actions ----------

function addChild(): void {
  const name = ui.newName.trim();
  if (name === "" || notes.children.some((c) => c.name === name)) return;
  notes.children.push({ id: newId(), name, entries: [] });
  ui.newName = "";
}

function removeEntry(childId: string, entryId: string): void {
  const child = notes.children.find((c) => c.id === childId);
  if (!child) return;
  const i = child.entries.findIndex((e) => e.id === entryId);
  if (i >= 0) child.entries.splice(i, 1);
}

function saveForm(): void {
  const route = parseRoute(location.hash);
  if (route.kind !== "new" && route.kind !== "entry") return;
  const text = form.text.trim();
  const amount = parseDollars(form.amount);
  if (text === "" || amount === null) {
    form.error = true;
    draw();
    return;
  }
  const cents = form.gets ? amount : -amount;
  if (route.kind === "new") {
    route.child.entries.push({ id: newId(), text, cents });
  } else {
    route.entry.text = text;
    route.entry.cents = cents;
  }
  // replace: Back must not lead to the form again
  location.replace("#/child/" + route.child.id);
}

function cancelForm(): void {
  const route = parseRoute(location.hash);
  if (route.kind !== "new" && route.kind !== "entry") return;
  location.replace("#/child/" + route.child.id);
}

// ---------- Views ----------

const allChildrenLink = () => html`<p><a href="#/">All children</a></p>`;

function homeView(): HtmlResult {
  const total = notes.children.reduce((sum, c) => sum + balance(c), 0);
  return html`
    <h1>Pocket money</h1>
    <ul aria-label="Children">
      ${notes.children.map((c) => html`<li key=${c.id}>
        <a href=${"#/child/" + c.id}>${c.name}</a> ${money(balance(c))}
      </li>`)}
    </ul>
    <form @submit=${(e: Event) => { e.preventDefault(); addChild(); draw(); }}>
      <label>New child <input .value=${ui.newName} @input=${(e: Event & { target: any }) => ui.newName = e.target.value} /></label>
      <button>Add</button>
    </form>
    <p>${"All together: " + money(total)}</p>
  `;
}

function childView(child: Child): HtmlResult {
  return html`
    ${allChildrenLink()}
    <h1>${child.name}</h1>
    <p>${"Balance: " + money(balance(child))}</p>
    <p><a href=${"#/child/" + child.id + "/new"}>New entry</a></p>
    <ul aria-label="Entries">
      ${child.entries.slice().reverse().map((e) => html`<li key=${e.id}>
        ${e.text} ${signed(e.cents)}
        <a href=${"#/child/" + child.id + "/entry/" + e.id}>Change</a>
        <button type="button" @click=${() => { removeEntry(child.id, e.id); draw(); }}>Remove</button>
      </li>`)}
    </ul>
  `;
}

function formView(child: Child): HtmlResult {
  return html`
    ${allChildrenLink()}
    <h1>${child.name}</h1>
    <form @submit=${(e: Event) => { e.preventDefault(); saveForm(); draw(); }}>
      <label><input type="radio" name="kind" .checked=${form.gets} @change=${() => { form.gets = true; }} /> Gets</label>
      <label><input type="radio" name="kind" .checked=${!form.gets} @change=${() => { form.gets = false; }} /> Spends</label>
      <label>What for <input .value=${form.text} @input=${(e: Event & { target: any }) => form.text = e.target.value} /></label>
      <label>Amount <input .value=${form.amount} @input=${(e: Event & { target: any }) => form.amount = e.target.value} /></label>
      ${form.error ? html`<p>Please fill in both fields</p>` : null}
      <button>Save</button>
      <button type="button" @click=${() => cancelForm()}>Cancel</button>
    </form>
  `;
}

function missingView(): HtmlResult {
  return html`
    <p>There is nothing here</p>
    ${allChildrenLink()}
  `;
}

// Fills the form when its address is opened, not on every redraw
function prepareForm(route: Route): void {
  if (route.kind !== "new" && route.kind !== "entry") {
    formKey = "";
    return;
  }
  if (formKey === location.hash) return;
  formKey = location.hash;
  form.error = false;
  if (route.kind === "entry") {
    form.gets = route.entry.cents >= 0;
    form.text = route.entry.text;
    form.amount = (Math.abs(route.entry.cents) / 100).toFixed(2);
  } else {
    form.gets = true;
    form.text = "";
    form.amount = "";
  }
}

const app = document.querySelector<HTMLDivElement>("#app")!;

function draw(): void {
  const route = parseRoute(location.hash);
  prepareForm(route);
  let view: HtmlResult;
  switch (route.kind) {
    case "home":
      view = homeView();
      break;
    case "child":
      view = childView(route.child);
      break;
    case "new":
    case "entry":
      view = formView(route.child);
      break;
    default:
      view = missingView();
  }
  render(app, view);
}

notes.subscribe(() => draw());
addEventListener("hashchange", () => draw());
draw();
