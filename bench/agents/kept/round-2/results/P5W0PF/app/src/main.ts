import { store } from "jods";
import { persist } from "jods/persist/local";
import { html, render } from "jods/html";

// ---- Data -----------------------------------------------------------------

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] }; // entries: newest first

const KEY = "pocket-money-app"; // where this page saves
const OLD_KEY = "pocket-money"; // written by the old page; only read here

const app = document.querySelector<HTMLElement>("#app")!;
const db = store({ children: [] as Child[] });
const addForm = store({ name: "" });
const form = store({
  dir: "gets" as "gets" | "spends",
  text: "",
  amount: "",
  error: "",
});

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function findChild(id: string): Child | undefined {
  return db.children.find((c) => c.id === id);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

// ---- Money ----------------------------------------------------------------

function money(cents: number): string {
  const a = Math.abs(cents);
  const sign = cents < 0 ? "-" : "";
  return `${sign}$${Math.floor(a / 100)}.${String(a % 100).padStart(2, "0")}`;
}

function signed(cents: number): string {
  return (cents > 0 ? "+" : "") + money(cents);
}

/** Text from the form: a number above 0, at most rounded to cents. */
function parseAmount(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

/** An amount as the old page saves it, such as "5.00" or "-2.50". */
function parseSigned(text: string): number | null {
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

// ---- Old data -------------------------------------------------------------

function bad(): never {
  throw new SyntaxError("damaged pocket-money data");
}

/**
 * Reads the old page's data. A plain JSON.parse would put children with
 * number-like names first, so this reads the keys in their stored order.
 * Returns null when the data is damaged.
 */
function parseOld(raw: string): Child[] | null {
  let i = 0;
  const ws = () => {
    while (i < raw.length && /\s/.test(raw[i])) i++;
  };
  const peek = (): string => {
    ws();
    return raw[i] ?? "";
  };
  const eat = (c: string) => {
    if (peek() !== c) bad();
    i++;
  };
  const str = (): string => {
    if (peek() !== '"') bad();
    const start = i++;
    for (;;) {
      if (i >= raw.length) bad();
      if (raw[i] === "\\") i += 2;
      else if (raw[i] === '"') break;
      else i++;
    }
    i++;
    return JSON.parse(raw.slice(start, i)) as string;
  };

  try {
    const byName = new Map<string, [string, string][]>();
    eat("{");
    if (peek() !== "}") {
      for (;;) {
        const name = str();
        eat(":");
        eat("[");
        const list: [string, string][] = [];
        if (peek() !== "]") {
          for (;;) {
            eat("[");
            const text = str();
            eat(",");
            const amount = str();
            eat("]");
            list.push([text, amount]);
            if (peek() !== ",") break;
            i++;
          }
        }
        eat("]");
        byName.set(name, list); // a repeated name: the last one wins, as in JSON
        if (peek() !== ",") break;
        i++;
      }
    }
    eat("}");
    ws();
    if (i !== raw.length) bad();

    return [...byName].map(([name, list]) => ({
      id: newId(),
      name,
      // The old page keeps the newest entry last; this page keeps it first.
      entries: list.reverse().map(([text, amount]) => {
        const cents = parseSigned(amount);
        if (cents === null) bad();
        return { id: newId(), text, cents };
      }),
    }));
  } catch {
    return null;
  }
}

/** Once: when this page has no saved data yet, take over the old children. */
function migrate() {
  try {
    if (localStorage.getItem(KEY) !== null) return;
    const children = parseOld(localStorage.getItem(OLD_KEY) ?? "") ?? [];
    localStorage.setItem(KEY, JSON.stringify({ children }));
  } catch {
    // Storage is not usable: this page starts empty and keeps working in memory.
  }
}

function isEntry(e: any): boolean {
  return (
    typeof e?.id === "string" &&
    typeof e.text === "string" &&
    Number.isSafeInteger(e.cents)
  );
}

function isChild(c: any): boolean {
  return (
    typeof c?.id === "string" &&
    typeof c.name === "string" &&
    Array.isArray(c.entries) &&
    c.entries.every(isEntry)
  );
}

// ---- Routes ---------------------------------------------------------------

type Route =
  | { view: "home" }
  | { view: "child"; child: string }
  | { view: "new"; child: string }
  | { view: "edit"; child: string; entry: string }
  | { view: "missing" };

function safeDecode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

function parseRoute(hash: string): Route {
  const parts = hash
    .replace(/^#/, "")
    .split("/")
    .filter((p) => p !== "")
    .map(safeDecode);
  if (parts.length === 0) return { view: "home" };
  if (parts[0] !== "child" || parts.length < 2) return { view: "missing" };
  const child = parts[1];
  if (parts.length === 2) return { view: "child", child };
  if (parts.length === 3 && parts[2] === "new") return { view: "new", child };
  if (parts.length === 4 && parts[2] === "entry") {
    return { view: "edit", child, entry: parts[3] };
  }
  return { view: "missing" };
}

function childHash(id: string): string {
  return `#/child/${encodeURIComponent(id)}`;
}

/** Puts the form's values in place for the address that is open now. */
function openRoute() {
  form.error = "";
  const r = parseRoute(location.hash);
  if (r.view === "edit") {
    const entry = findChild(r.child)?.entries.find((e) => e.id === r.entry);
    if (entry) {
      form.dir = entry.cents < 0 ? "spends" : "gets";
      form.text = entry.text;
      form.amount = (Math.abs(entry.cents) / 100).toFixed(2);
      return;
    }
  }
  if (r.view === "new" || r.view === "edit") {
    form.dir = "gets";
    form.text = "";
    form.amount = "";
  }
}

/** Goes to another address without keeping the current one in history. */
function go(hash: string) {
  history.replaceState(null, "", hash);
  openRoute();
  draw();
}

// ---- Actions --------------------------------------------------------------

function addChild(e: Event) {
  e.preventDefault();
  const name = addForm.name.trim();
  if (name === "" || db.children.some((c) => c.name === name)) return;
  db.children.push({ id: newId(), name, entries: [] });
  addForm.name = "";
  draw();
}

function removeEntry(childId: string, entryId: string) {
  const child = findChild(childId);
  if (!child) return;
  child.entries = child.entries.filter((en) => en.id !== entryId);
}

function save(e: Event) {
  e.preventDefault();
  const r = parseRoute(location.hash);
  if (r.view !== "new" && r.view !== "edit") return;
  const child = findChild(r.child);
  if (!child) return draw();

  const text = form.text.trim();
  const amount = parseAmount(form.amount);
  if (text === "" || amount === null) {
    form.error = "Please fill in both fields";
    draw();
    return;
  }
  const cents = form.dir === "spends" ? -amount : amount;

  if (r.view === "new") {
    child.entries.unshift({ id: newId(), text, cents });
  } else {
    const entry = child.entries.find((en) => en.id === r.entry);
    if (!entry) return draw(); // removed meanwhile: the page says so
    entry.text = text;
    entry.cents = cents;
  }
  go(childHash(child.id));
}

function cancel() {
  const r = parseRoute(location.hash);
  if (r.view === "new" || r.view === "edit") go(childHash(r.child));
  else go("#/");
}

// ---- Views ----------------------------------------------------------------

type View = ReturnType<typeof html>;

function missingView(): View {
  return html`<p>There is nothing here</p>
    <p><a href="#/">All children</a></p>`;
}

function homeView(): View {
  const total = db.children.reduce((sum, c) => sum + balance(c), 0);
  return html`<h1>Pocket money</h1>
    <ul aria-label="Children">
      ${db.children.map(
        (c) => html`<li key=${c.id}>
          <a href=${childHash(c.id)}>${c.name}</a> ${money(balance(c))}
        </li>`,
      )}
    </ul>
    <p>All together: ${money(total)}</p>
    <form @submit=${addChild}>
      <label>New child <input .value=${addForm.name} @input=${(e) => (addForm.name = e.target.value)} /></label>
      <button>Add</button>
    </form>`;
}

function childView(child: Child): View {
  const id = encodeURIComponent(child.id);
  return html`<p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <p>Balance: ${money(balance(child))}</p>
    <p><a href=${`#/child/${id}/new`}>New entry</a></p>
    <ul aria-label="Entries">
      ${child.entries.map(
        (en) => html`<li key=${en.id}>
          ${en.text} ${signed(en.cents)}
          <a href=${`#/child/${id}/entry/${encodeURIComponent(en.id)}`}>Change</a>
          <button @click=${() => removeEntry(child.id, en.id)}>Remove</button>
        </li>`,
      )}
    </ul>`;
}

function formView(child: Child): View {
  return html`<p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <form @submit=${save}>
      <label><input type="radio" name="direction" .checked=${form.dir === "gets"} @change=${() => (form.dir = "gets")} /> Gets</label>
      <label><input type="radio" name="direction" .checked=${form.dir === "spends"} @change=${() => (form.dir = "spends")} /> Spends</label>
      <label>What for <input .value=${form.text} @input=${(e) => (form.text = e.target.value)} /></label>
      <label>Amount <input inputmode="decimal" .value=${form.amount} @input=${(e) => (form.amount = e.target.value)} /></label>
      <p role="alert">${form.error}</p>
      <button>Save</button>
      <button type="button" @click=${cancel}>Cancel</button>
    </form>`;
}

function page(): View {
  const r = parseRoute(location.hash);
  if (r.view === "home") return homeView();
  if (r.view === "missing") return missingView();
  const child = findChild(r.child);
  if (!child) return missingView();
  if (r.view === "child") return childView(child);
  if (r.view === "new") return formView(child);
  if (!child.entries.some((en) => en.id === r.entry)) return missingView();
  return formView(child);
}

function draw() {
  render(app, page());
}

// ---- Start ----------------------------------------------------------------

migrate();
persist(db, KEY, {
  validate: (data) =>
    Array.isArray(data.children) && data.children.every(isChild),
});
db.subscribe(() => draw(), { skipInitialCall: true });
window.addEventListener("hashchange", () => {
  openRoute();
  draw();
});
openRoute();
draw();
