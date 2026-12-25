import { store } from "jods";
import { persist } from "jods/persist/local";
import { html, render } from "jods/html";

// The old page's data. It is only read, never written.
const OLD_KEY = "pocket-money";
// The new page's own data.
const KEY = "pocket-money-v2";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };
type Kind = "gets" | "spends";

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function isPlainObject(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

// Old amounts are strings such as "5.00" or "-2.50".
function parseOldCents(s: string): number | null {
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

// The keys of the top-level object, in the order they are written in the text.
// JSON.parse would put numeric-looking names first, so the order is read from the text.
// Only used on text that JSON.parse has already accepted.
function topLevelKeys(raw: string): string[] {
  const keys: string[] = [];
  let depth = 0;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === '"') {
      let j = i + 1;
      while (raw[j] !== '"') j += raw[j] === "\\" ? 2 : 1;
      if (depth === 1) {
        let k = j + 1;
        while (k < raw.length && /\s/.test(raw[k])) k++;
        if (raw[k] === ":") keys.push(JSON.parse(raw.slice(i, j + 1)));
      }
      i = j;
    } else if (c === "{" || c === "[") {
      depth++;
    } else if (c === "}" || c === "]") {
      depth--;
    }
  }
  return keys;
}

// Reads the old page's data. If anything is damaged, nothing is taken over.
function migrate(raw: string | null): Child[] {
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!isPlainObject(parsed)) return [];
  const children: Child[] = [];
  const seen = new Set<string>();
  for (const name of topLevelKeys(raw)) {
    if (seen.has(name)) continue;
    seen.add(name);
    const list = parsed[name];
    if (!Array.isArray(list)) return [];
    const entries: Entry[] = [];
    for (const pair of list) {
      if (
        !Array.isArray(pair) ||
        pair.length !== 2 ||
        typeof pair[0] !== "string" ||
        typeof pair[1] !== "string"
      ) {
        return [];
      }
      const cents = parseOldCents(pair[1]);
      if (cents === null) return [];
      entries.push({ id: newId(), text: pair[0], cents });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

// Checks what the new page saved itself, when it loads.
function isStored(x: unknown): boolean {
  return (
    isPlainObject(x) &&
    Array.isArray(x.children) &&
    x.children.every(
      (c: any) =>
        isPlainObject(c) &&
        typeof c.id === "string" &&
        typeof c.name === "string" &&
        Array.isArray(c.entries) &&
        c.entries.every(
          (e: any) =>
            isPlainObject(e) &&
            typeof e.id === "string" &&
            typeof e.text === "string" &&
            Number.isSafeInteger(e.cents),
        ),
    )
  );
}

// The old data is taken over only once: when the new key does not exist yet.
let initial: Child[] = [];
try {
  if (localStorage.getItem(KEY) === null) {
    initial = migrate(localStorage.getItem(OLD_KEY));
    localStorage.setItem(KEY, JSON.stringify({ children: initial }));
  }
} catch {
  // Storage is blocked or full: start with no children.
}

const data = store({ children: initial });
persist(data, KEY, { validate: isStored });

const nav = store({ hash: location.hash });
const draft = store({ kind: "gets" as Kind, text: "", amount: "" });
const addField = store({ name: "" });
let formError = "";
let activeForm = "";

const app = document.querySelector<HTMLDivElement>("#app")!;

function money(cents: number): string {
  const abs = Math.abs(cents);
  const text = "$" + Math.floor(abs / 100) + "." + String(abs % 100).padStart(2, "0");
  return cents < 0 ? "-" + text : text;
}

function signed(cents: number): string {
  return (cents > 0 ? "+" : "") + money(cents);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

// Returns positive cents, or null when the text is not a number above 0.
function parseAmount(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

type Screen =
  | { view: "all" }
  | { view: "child"; child: Child }
  | { view: "form"; key: string; child: Child; entry: Entry | undefined }
  | { view: "missing" };

function screen(hash: string): Screen {
  const parts = hash
    .replace(/^#\/?/, "")
    .replace(/\/+$/, "")
    .split("/")
    .map(safeDecode);
  if (parts.length === 1 && parts[0] === "") return { view: "all" };
  if (parts[0] !== "child") return { view: "missing" };
  const child = data.children.find((c) => c.id === parts[1]);
  if (!child) return { view: "missing" };
  if (parts.length === 2) return { view: "child", child };
  if (parts.length === 3 && parts[2] === "new") {
    return { view: "form", key: "new/" + child.id, child, entry: undefined };
  }
  if (parts.length === 4 && parts[2] === "entry") {
    const entry = child.entries.find((e) => e.id === parts[3]);
    if (!entry) return { view: "missing" };
    return { view: "form", key: "entry/" + child.id + "/" + entry.id, child, entry };
  }
  return { view: "missing" };
}

function valueOf(e: Event): string {
  return (e.target as HTMLInputElement).value;
}

function addChild(): void {
  const name = addField.name.trim();
  if (name === "" || data.children.some((c) => c.name === name)) return;
  data.children.push({ id: newId(), name, entries: [] });
  addField.name = "";
  draw();
}

function removeEntry(childId: string, entryId: string): void {
  const child = data.children.find((c) => c.id === childId);
  if (!child) return;
  child.entries = child.entries.filter((e) => e.id !== entryId);
  draw();
}

function save(): void {
  const s = screen(nav.hash);
  if (s.view !== "form") return;
  const text = draft.text.trim();
  const cents = parseAmount(draft.amount);
  if (text === "" || cents === null) {
    formError = "Please fill in both fields";
    draw();
    return;
  }
  const value = draft.kind === "spends" ? -cents : cents;
  if (s.entry) {
    s.entry.text = text;
    s.entry.cents = value;
  } else {
    s.child.entries.push({ id: newId(), text, cents: value });
  }
  formError = "";
  go("#/child/" + s.child.id, true);
}

function cancel(): void {
  const s = screen(nav.hash);
  if (s.view !== "form") return;
  formError = "";
  go("#/child/" + s.child.id, true);
}

// Moves to another view. With replace, the old one is not in the history any more.
function go(hash: string, replace: boolean): void {
  if (replace) location.replace(hash);
  else location.hash = hash;
  nav.hash = hash;
  draw();
}

function allView() {
  const total = data.children.reduce((sum, c) => sum + balance(c), 0);
  return html`
    <h1>Pocket money</h1>
    <ul aria-label="Children">
      ${data.children.map(
        (c) => html`<li key=${c.id}>
          <a href=${"#/child/" + c.id}>${c.name}</a> <span>${money(balance(c))}</span>
        </li>`,
      )}
    </ul>
    <form @submit=${(e: Event) => { e.preventDefault(); addChild(); }}>
      <label>New child <input .value=${addField.name} @input=${(e: Event) => (addField.name = valueOf(e))} /></label>
      <button>Add</button>
    </form>
    <p>${"All together: " + money(total)}</p>
  `;
}

function childView(child: Child) {
  const rows = [...child.entries].reverse();
  return html`
    <p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <p>${"Balance: " + money(balance(child))}</p>
    <p><a href=${"#/child/" + child.id + "/new"}>New entry</a></p>
    <ul aria-label="Entries">
      ${rows.map(
        (e) => html`<li key=${e.id}>
          ${e.text} <span>${signed(e.cents)}</span>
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
    <form @submit=${(e: Event) => { e.preventDefault(); save(); }}>
      <label><input type="radio" name="kind" .checked=${draft.kind === "gets"} @change=${() => (draft.kind = "gets")} /> Gets</label>
      <label><input type="radio" name="kind" .checked=${draft.kind === "spends"} @change=${() => (draft.kind = "spends")} /> Spends</label>
      <label>What for <input .value=${draft.text} @input=${(e: Event) => (draft.text = valueOf(e))} /></label>
      <label>Amount <input .value=${draft.amount} @input=${(e: Event) => (draft.amount = valueOf(e))} /></label>
      ${formError && html`<p>${formError}</p>`}
      <button>Save</button>
      <button type="button" @click=${cancel}>Cancel</button>
    </form>
  `;
}

function missingView() {
  return html`
    <p>There is nothing here</p>
    <p><a href="#/">All children</a></p>
  `;
}

function draw(): void {
  const s = screen(nav.hash);
  if (s.view === "form") {
    if (s.key !== activeForm) {
      // A new form starts with what was saved, or with empty fields.
      activeForm = s.key;
      formError = "";
      draft.kind = s.entry && s.entry.cents < 0 ? "spends" : "gets";
      draft.text = s.entry ? s.entry.text : "";
      draft.amount = s.entry ? (Math.abs(s.entry.cents) / 100).toFixed(2) : "";
    }
  } else {
    activeForm = "";
  }

  let content;
  switch (s.view) {
    case "all":
      content = allView();
      break;
    case "child":
      content = childView(s.child);
      break;
    case "form":
      content = formView(s.child);
      break;
    default:
      content = missingView();
  }
  render(app, content);
}

window.addEventListener("hashchange", () => {
  nav.hash = location.hash;
  draw();
});
window.addEventListener("storage", () => draw());

draw();
