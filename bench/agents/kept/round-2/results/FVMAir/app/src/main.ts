import { store } from "jods";
import { html, render } from "jods/html";
import { persist } from "jods/persist/local";

type Entry = { id: string; text: string; cents: number }; // cents < 0 means spent
type Child = { id: string; name: string; entries: Entry[] }; // entries: oldest first
type Data = { children: Child[] };
type Kind = "gets" | "spends";

const LEGACY_KEY = "pocket-money"; // written by the old page; only read here, never changed
const KEY = "pocket-money-v2";

const app = document.querySelector<HTMLElement>("#app")!;

const newId = (): string => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

// ---------- Storage ----------

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isData(v: unknown): v is Data {
  return (
    isRecord(v) &&
    Array.isArray(v.children) &&
    v.children.every(
      (c: any) =>
        isRecord(c) &&
        typeof c.id === "string" &&
        typeof c.name === "string" &&
        Array.isArray(c.entries) &&
        c.entries.every(
          (e: any) =>
            isRecord(e) &&
            typeof e.id === "string" &&
            typeof e.text === "string" &&
            Number.isInteger(e.cents),
        ),
    )
  );
}

// The top-level keys of a JSON object, in the order they are written. JavaScript
// objects put keys like "2" first, so the order is read from the text itself.
// The text must already be valid JSON.
function keysInOrder(text: string): [string, string][] {
  const pairs: [string, string][] = [];
  let i = 0;
  const skipSpace = () => {
    while (i < text.length && /\s/.test(text.charAt(i))) i++;
  };
  const skipString = (): string => {
    const start = i;
    for (i++; i < text.length && text.charAt(i) !== '"'; i++) {
      if (text.charAt(i) === "\\") i++;
    }
    i++; // the closing quote
    return text.slice(start, i);
  };
  skipSpace();
  if (text.charAt(i) !== "{") throw new Error("not an object");
  i++;
  skipSpace();
  while (i < text.length && text.charAt(i) !== "}") {
    const key = skipString();
    skipSpace();
    i++; // the colon
    skipSpace();
    const start = i;
    let depth = 0;
    while (i < text.length) {
      const c = text.charAt(i);
      if (c === '"') skipString();
      else if (c === "{" || c === "[") {
        depth++;
        i++;
      } else if (c === "}" || c === "]") {
        if (depth === 0) break;
        depth--;
        i++;
      } else if (c === "," && depth === 0) break;
      else i++;
    }
    pairs.push([JSON.parse(key), text.slice(start, i).trim()]);
    if (text.charAt(i) === ",") {
      i++;
      skipSpace();
    }
  }
  return pairs;
}

// Entries of the old page: [text, amount] pairs, amounts like "5.00" or "-2.50".
// Anything wrong throws, and the whole old data is then not used.
function legacyEntries(value: unknown): Entry[] {
  if (!Array.isArray(value)) throw new Error("not a list");
  return value.map((item: any) => {
    if (
      !Array.isArray(item) ||
      item.length !== 2 ||
      typeof item[0] !== "string" ||
      typeof item[1] !== "string" ||
      !/^-?\d+(\.\d+)?$/.test(item[1])
    ) {
      throw new Error("bad entry");
    }
    return { id: newId(), text: item[0], cents: Math.round(Number(item[1]) * 100) };
  });
}

// The children of the old page, in their order. Damaged data gives none.
function readLegacy(): Child[] {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    const pairs = keysInOrder(raw);
    const names = new Set(pairs.map(([name]) => name));
    if (!isRecord(parsed) || names.size !== pairs.length) return [];
    return pairs.map(([name, value]) => ({
      id: newId(),
      name,
      entries: legacyEntries(JSON.parse(value)),
    }));
  } catch {
    return [];
  }
}

// ---------- State ----------

const data = store({ children: [] as Child[] });
const ui = store({
  hash: location.hash,
  newName: "",
  kind: "gets" as Kind,
  what: "",
  amount: "",
  error: "",
});

const findChild = (id: string) => data.children.find((c) => c.id === id);
const balance = (c: Child): number => c.entries.reduce((sum, e) => sum + e.cents, 0);

// 1234 -> "$12.34", -250 -> "-$2.50"
function dollars(cents: number): string {
  const abs = Math.abs(cents);
  const text = `$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? `-${text}` : text;
}

// 500 -> "+$5.00", -250 -> "-$2.50"
const signed = (cents: number): string => (cents < 0 ? dollars(cents) : `+${dollars(cents)}`);

// "12.5" -> 1250 cents. Null when it is not a number above 0.
function parseAmount(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 ? cents : null;
}

// ---------- Routes ----------

type Route =
  | { name: "home" }
  | { name: "child"; childId: string }
  | { name: "new"; childId: string }
  | { name: "edit"; childId: string; entryId: string }
  | { name: "missing" };

function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#/, "").split("/").filter((p) => p !== "");
  if (parts.length === 0) return { name: "home" };
  if (parts[0] !== "child" || parts.length < 2) return { name: "missing" };
  const childId = parts[1];
  if (parts.length === 2) return { name: "child", childId };
  if (parts.length === 3 && parts[2] === "new") return { name: "new", childId };
  if (parts.length === 4 && parts[2] === "entry") return { name: "edit", childId, entryId: parts[3] };
  return { name: "missing" };
}

// ---------- Actions ----------

function addChild(e: Event) {
  e.preventDefault();
  const name = ui.newName.trim();
  if (name === "" || data.children.some((c) => c.name.trim() === name)) return;
  data.children.push({ id: newId(), name, entries: [] });
  ui.newName = "";
}

function removeEntry(childId: string, entryId: string) {
  const child = findChild(childId);
  const i = child ? child.entries.findIndex((e) => e.id === entryId) : -1;
  if (child && i >= 0) child.entries.splice(i, 1);
}

// Leaves a form. It replaces the form in the history, so Back does not return to it.
function leave(hash: string) {
  ui.error = "";
  ui.what = "";
  ui.amount = "";
  ui.kind = "gets";
  location.replace(hash);
  onHashChange();
}

function saveForm(e: Event) {
  e.preventDefault();
  const r = parseRoute(location.hash);
  if (r.name !== "new" && r.name !== "edit") return;
  const text = ui.what.trim();
  const cents = parseAmount(ui.amount);
  if (text === "" || cents === null) {
    ui.error = "Please fill in both fields";
    return;
  }
  const child = findChild(r.childId);
  if (!child) return draw();
  const signedCents = ui.kind === "spends" ? -cents : cents;
  if (r.name === "edit") {
    const entry = child.entries.find((x) => x.id === r.entryId);
    if (!entry) return draw();
    entry.text = text;
    entry.cents = signedCents;
  } else {
    child.entries.push({ id: newId(), text, cents: signedCents });
  }
  leave(`#/child/${child.id}`);
}

// Fills the form when its route is opened. Typing is kept in `ui` after that.
function onHashChange() {
  const r = parseRoute(location.hash);
  ui.error = "";
  if (r.name === "new") {
    ui.kind = "gets";
    ui.what = "";
    ui.amount = "";
  }
  if (r.name === "edit") {
    const entry = findChild(r.childId)?.entries.find((x) => x.id === r.entryId);
    ui.kind = entry && entry.cents < 0 ? "spends" : "gets";
    ui.what = entry ? entry.text : "";
    ui.amount = entry ? (Math.abs(entry.cents) / 100).toFixed(2) : "";
  }
  ui.hash = location.hash;
  draw();
}

// ---------- Views ----------

function draw() {
  render(app, view());
}

function view() {
  const r = parseRoute(ui.hash);
  if (r.name === "home") return homeView();
  if (r.name === "missing") return missingView();
  const child = findChild(r.childId);
  if (!child) return missingView();
  if (r.name === "child") return childView(child);
  if (r.name === "new") return formView(child);
  const entry = child.entries.find((x) => x.id === r.entryId);
  return entry ? formView(child) : missingView();
}

function homeView() {
  const total = data.children.reduce((sum, c) => sum + balance(c), 0);
  return html`
    <h1>Pocket money</h1>
    <form @submit=${addChild}>
      <label>New child <input .value=${ui.newName} @input=${(e: Event) => (ui.newName = (e.target as HTMLInputElement).value)} /></label>
      <button>Add</button>
    </form>
    <ul aria-label="Children">
      ${data.children.map(
        (c) => html`<li key=${c.id}><a href=${"#/child/" + c.id}>${c.name}</a> <span>${dollars(balance(c))}</span></li>`,
      )}
    </ul>
    <p>All together: ${dollars(total)}</p>
  `;
}

function childView(child: Child) {
  return html`
    <p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <p>Balance: ${dollars(balance(child))}</p>
    <p><a href=${"#/child/" + child.id + "/new"}>New entry</a></p>
    <ul aria-label="Entries">
      ${[...child.entries].reverse().map(
        (e) => html`<li key=${e.id}>
          <span>${e.text}</span> <span>${signed(e.cents)}</span>
          <a href=${"#/child/" + child.id + "/entry/" + e.id}>Change</a>
          <button type="button" @click=${() => removeEntry(child.id, e.id)}>Remove</button>
        </li>`,
      )}
    </ul>
  `;
}

function formView(child: Child) {
  return html`
    <p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <form @submit=${saveForm}>
      <label><input type="radio" name="kind" .checked=${ui.kind === "gets"} @change=${() => (ui.kind = "gets")} /> Gets</label>
      <label><input type="radio" name="kind" .checked=${ui.kind === "spends"} @change=${() => (ui.kind = "spends")} /> Spends</label>
      <label>What for <input .value=${ui.what} @input=${(e: Event) => (ui.what = (e.target as HTMLInputElement).value)} /></label>
      <label>Amount <input inputmode="decimal" .value=${ui.amount} @input=${(e: Event) => (ui.amount = (e.target as HTMLInputElement).value)} /></label>
      ${ui.error && html`<p class="error">${ui.error}</p>`}
      <button>Save</button>
      <button type="button" @click=${() => leave("#/child/" + child.id)}>Cancel</button>
    </form>
  `;
}

function missingView() {
  return html`
    <p>There is nothing here</p>
    <p><a href="#/">All children</a></p>
  `;
}

// ---------- Start ----------

try {
  // The first start of this page takes over the old children, once. After that
  // the new key exists, and the old data is not read again.
  if (localStorage.getItem(KEY) === null) {
    localStorage.setItem(KEY, JSON.stringify({ children: readLegacy() }));
  }
} catch {
  // Storage is blocked: start empty.
}

persist(data, KEY, { validate: isData });
data.subscribe(() => draw());
ui.subscribe(() => draw());
addEventListener("hashchange", () => onHashChange());
onHashChange();
