import { store } from "jods";
import { html, render } from "jods/html";
import { persist } from "jods/persist/local";

// ---------- data ----------

type Entry = { id: string; text: string; cents: number }; // cents < 0 means spent
type Child = { id: string; name: string; entries: Entry[] }; // entries: oldest first

// The new page's own key. "pocket-money" belongs to the old page and is only read, never written.
const STORE_KEY = "pocket-money-v2";
const LEGACY_KEY = "pocket-money";

const data = store({
  children: [] as Child[],
  migrated: false, // true once the old data has been taken over (or was found not to exist)
});

// What is typed or chosen in forms. Not saved.
const ui = store({
  newName: "",
  gets: true,
  text: "",
  amount: "",
  error: false,
});

function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function isValidData(d: any): boolean {
  return (
    typeof d?.migrated === "boolean" &&
    Array.isArray(d.children) &&
    d.children.every(
      (c: any) =>
        c &&
        typeof c.id === "string" &&
        typeof c.name === "string" &&
        Array.isArray(c.entries) &&
        c.entries.every(
          (e: any) =>
            e && typeof e.id === "string" && typeof e.text === "string" && Number.isSafeInteger(e.cents),
        ),
    )
  );
}

// ---------- old data ----------

// Keys of a JSON object in the order they are written. JSON.parse puts numeric-looking keys first,
// so the order is read from the text. The text must already be valid JSON.
function keysInTextOrder(text: string): string[] {
  const keys: string[] = [];
  const keyRe = /\s*("(?:[^"\\]|\\.)*")\s*:\s*/y;
  let i = text.indexOf("{") + 1;
  for (;;) {
    keyRe.lastIndex = i;
    const m = keyRe.exec(text);
    if (!m) break;
    keys.push(JSON.parse(m[1]));
    // Skip the value: stop at a comma or closing brace outside strings and brackets.
    let depth = 0;
    let inString = false;
    let j = keyRe.lastIndex;
    for (; j < text.length; j++) {
      const c = text[j];
      if (inString) {
        if (c === "\\") j++;
        else if (c === '"') inString = false;
      } else if (c === '"') inString = true;
      else if (c === "[" || c === "{") depth++;
      else if (c === "]" || c === "}") {
        if (depth === 0) break;
        depth--;
      } else if (c === "," && depth === 0) break;
    }
    if (text[j] !== ",") break;
    i = j + 1;
  }
  return keys;
}

// "5.00" -> 500, "-2.50" -> -250. Null if it is not an amount.
function parseLegacyCents(s: string): number | null {
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

function readLegacy(): Child[] {
  let text: string | null;
  try {
    text = localStorage.getItem(LEGACY_KEY);
  } catch {
    return [];
  }
  if (text === null) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return [];
  const obj = parsed as Record<string, unknown>;

  const children: Child[] = [];
  for (const name of new Set(keysInTextOrder(text))) {
    const raw = obj[name];
    if (!Array.isArray(raw)) continue;
    const entries: Entry[] = [];
    for (const item of raw) {
      if (!Array.isArray(item) || item.length !== 2) continue;
      const [entryText, amount] = item;
      if (typeof entryText !== "string" || typeof amount !== "string") continue;
      const cents = parseLegacyCents(amount);
      if (cents === null) continue;
      entries.push({ id: newId(), text: entryText, cents }); // the old list is also oldest first
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

// ---------- helpers ----------

function balance(c: Child): number {
  return c.entries.reduce((sum, e) => sum + e.cents, 0);
}

// 1250 -> "$12.50", -250 -> "-$2.50"
function money(cents: number): string {
  const abs = Math.abs(cents);
  const sign = cents < 0 ? "-" : "";
  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

// 500 -> "+$5.00", -250 -> "-$2.50"
function signed(cents: number): string {
  const sign = cents > 0 ? "+" : cents < 0 ? "-" : "";
  return sign + money(Math.abs(cents));
}

// "2.50" -> 250. Null unless it is a number above 0.
function parseDollars(s: string): number | null {
  const t = s.trim();
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

type Route =
  | { name: "home" }
  | { name: "child"; childId: string }
  | { name: "new"; childId: string }
  | { name: "entry"; childId: string; entryId: string }
  | { name: "missing" };

function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, "").replace(/\/+$/, "");
  if (path === "") return { name: "home" };
  const parts = path.split("/"); // "", "child", id, ...
  if (parts[0] !== "" || parts[1] !== "child" || parts.length < 3) return { name: "missing" };
  const childId = parts[2];
  if (parts.length === 3) return { name: "child", childId };
  if (parts.length === 4 && parts[3] === "new") return { name: "new", childId };
  if (parts.length === 5 && parts[3] === "entry") return { name: "entry", childId, entryId: parts[4] };
  return { name: "missing" };
}

function findChild(id: string): Child | undefined {
  return data.children.find(c => c.id === id);
}

// Called when the address changes. A form starts from the saved entry, or empty.
function onRoute() {
  ui.error = false;
  const r = parseRoute(location.hash);
  if (r.name === "new") {
    ui.gets = true;
    ui.text = "";
    ui.amount = "";
  } else if (r.name === "entry") {
    const entry = findChild(r.childId)?.entries.find(e => e.id === r.entryId);
    if (entry) {
      ui.gets = entry.cents >= 0;
      ui.text = entry.text;
      ui.amount = (Math.abs(entry.cents) / 100).toFixed(2);
    }
  }
}

// Leads back to a child's page. replace, so Back does not return to the form.
function leaveTo(childId: string) {
  location.replace(`#/child/${childId}`);
  draw();
}

// ---------- actions ----------

function addChild() {
  const name = ui.newName.trim();
  if (!name) return;
  if (data.children.some(c => c.name === name)) return;
  data.children.push({ id: newId(), name, entries: [] });
  ui.newName = "";
}

function removeEntry(child: Child, entryId: string) {
  const i = child.entries.findIndex(e => e.id === entryId);
  if (i >= 0) child.entries.splice(i, 1);
}

function saveEntry() {
  const r = parseRoute(location.hash);
  if (r.name !== "new" && r.name !== "entry") return;
  const child = findChild(r.childId);
  if (!child) return draw();

  const text = ui.text.trim();
  const cents = parseDollars(ui.amount);
  if (!text || cents === null) {
    ui.error = true;
    return;
  }
  const value = ui.gets ? cents : -cents;

  if (r.name === "entry") {
    const entry = child.entries.find(e => e.id === r.entryId);
    if (entry) {
      entry.text = text;
      entry.cents = value;
    }
  } else {
    child.entries.push({ id: newId(), text, cents: value });
  }
  leaveTo(child.id);
}

// ---------- views ----------

function homeView() {
  const total = data.children.reduce((sum, c) => sum + balance(c), 0);
  return html`
    <h1>Pocket money</h1>
    <ul aria-label="Children">
      ${data.children.map(
        c => html`<li key=${c.id}><a href=${"#/child/" + c.id}>${c.name}</a> ${money(balance(c))}</li>`,
      )}
    </ul>
    <p>All together: ${money(total)}</p>
    <form @submit=${addChild}>
      <label>New child <input .value=${ui.newName} @input=${e => (ui.newName = e.target.value)} /></label>
      <button>Add</button>
    </form>
  `;
}

function childView(c: Child) {
  const newestFirst = [...c.entries].reverse();
  return html`
    <p><a href="#/">All children</a></p>
    <h1>${c.name}</h1>
    <p>Balance: ${money(balance(c))}</p>
    <p><a href=${"#/child/" + c.id + "/new"}>New entry</a></p>
    <ul aria-label="Entries">
      ${newestFirst.map(
        e => html`<li key=${e.id}>
          ${e.text} ${signed(e.cents)}
          <a href=${"#/child/" + c.id + "/entry/" + e.id}>Change</a>
          <button type="button" @click=${() => removeEntry(c, e.id)}>Remove</button>
        </li>`,
      )}
    </ul>
  `;
}

function formView(c: Child) {
  return html`
    <p><a href="#/">All children</a></p>
    <h1>${c.name}</h1>
    <form @submit=${saveEntry}>
      <label><input type="radio" name="kind" .checked=${ui.gets} @change=${() => (ui.gets = true)} /> Gets</label>
      <label><input type="radio" name="kind" .checked=${!ui.gets} @change=${() => (ui.gets = false)} /> Spends</label>
      <label>What for <input .value=${ui.text} @input=${e => (ui.text = e.target.value)} /></label>
      <label>Amount <input .value=${ui.amount} inputmode="decimal" @input=${e => (ui.amount = e.target.value)} /></label>
      ${ui.error ? html`<p role="alert">Please fill in both fields</p>` : null}
      <button>Save</button>
      <button type="button" @click=${() => leaveTo(c.id)}>Cancel</button>
    </form>
  `;
}

function missingView() {
  return html`
    <p>There is nothing here</p>
    <p><a href="#/">All children</a></p>
  `;
}

function content() {
  const r = parseRoute(location.hash);
  if (r.name === "home") return homeView();
  if (r.name === "child") {
    const c = findChild(r.childId);
    if (c) return childView(c);
  } else if (r.name === "new") {
    const c = findChild(r.childId);
    if (c) return formView(c);
  } else if (r.name === "entry") {
    const c = findChild(r.childId);
    if (c && c.entries.some(e => e.id === r.entryId)) return formView(c);
  }
  return missingView();
}

const app = document.querySelector<HTMLDivElement>("#app")!;

function draw() {
  render(app, html`${content()}`);
}

// ---------- start ----------

persist(data, STORE_KEY, { validate: isValidData });

if (!data.migrated) {
  data.children = readLegacy();
  data.migrated = true;
}

onRoute();
ui.subscribe(draw);
data.subscribe(draw);
window.addEventListener("hashchange", () => {
  onRoute();
  draw();
});
draw();
