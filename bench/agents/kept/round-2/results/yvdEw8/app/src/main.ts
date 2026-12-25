import { store } from "jods";
import { html, render, type HtmlResult } from "jods/html";
import { persist } from "jods/persist/local";

// ---------- Data ----------

type Entry = { id: string; text: string; cents: number }; // cents below 0 means money spent
type Child = { id: string; name: string; entries: Entry[] }; // entries: oldest first
type Kind = "gets" | "spends";

type Route =
  | { name: "home" }
  | { name: "child"; childId: string }
  | { name: "new"; childId: string }
  | { name: "entry"; childId: string; entryId: string }
  | { name: "missing" };

const STORAGE_KEY = "pocket-money-v2";
const OLD_KEY = "pocket-money";

const state = store({ children: [] as Child[] });
const draft = store({ kind: "gets" as Kind, text: "", amount: "", error: false });
const addForm = store({ name: "" });

const app = document.querySelector<HTMLElement>("#app")!;
let route: Route = { name: "missing" };

let seq = 0;
function newId(): string {
  return Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 7);
}

// ---------- Money ----------

// 1234 -> "12.34" (no sign)
function pad(cents: number): string {
  const abs = Math.abs(cents);
  return `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}
const money = (cents: number) => (cents < 0 ? "-$" : "$") + pad(cents);
const signedMoney = (cents: number) => (cents < 0 ? "-$" : "+$") + pad(cents);

// Dollars typed by the user -> positive cents, or null if not a number above 0
function parseDollars(text: string): number | null {
  const t = text.trim();
  if (!/^\d*\.?\d+$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents >= 1 && Number.isSafeInteger(cents) ? cents : null;
}

// Amount as the old page wrote it, such as "5.00" or "-2.50" -> cents, or null
function parseOldAmount(text: string): number | null {
  if (!/^[-+]?\d+(\.\d+)?$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

function copyEntry(e: Entry): Entry {
  return { id: e.id, text: e.text, cents: e.cents };
}
function copyChild(c: Child): Child {
  return { id: c.id, name: c.name, entries: c.entries.map(copyEntry) };
}

// ---------- Old data ----------

function isObject(v: unknown): v is Record<string, any> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// Lists the members of a JSON object in the order they are written. JSON.parse would move
// names such as "2" to the front, so the text is read here. `text` must already be valid JSON.
function topLevelMembers(text: string): [string, string][] {
  let i = 0;
  const skip = () => {
    while (i < text.length && " \t\r\n".includes(text[i])) i++;
  };
  const readString = (): string => {
    const start = i;
    i++; // opening quote
    while (text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
    i++; // closing quote
    return text.slice(start, i);
  };
  const readValue = (): string => {
    const start = i;
    let depth = 0;
    while (i < text.length) {
      const ch = text[i];
      if (ch === '"') {
        readString();
        continue;
      }
      if (ch === "{" || ch === "[") depth++;
      else if (ch === "}" || ch === "]") {
        if (depth === 0) break;
        depth--;
      } else if (ch === "," && depth === 0) break;
      i++;
    }
    return text.slice(start, i).trim();
  };

  const members: [string, string][] = [];
  skip();
  i++; // the opening {
  skip();
  if (text[i] === "}") return members;
  for (;;) {
    skip();
    const key = readString();
    skip();
    i++; // the colon
    skip();
    members.push([key, readValue()]);
    skip();
    if (text[i] !== ",") return members;
    i++;
  }
}

// Children from the old page, in its order. Anything damaged gives no children at all.
function importOld(raw: string | null): Child[] {
  if (raw === null) return [];
  try {
    if (!isObject(JSON.parse(raw))) return [];
    const byName = new Map<string, Entry[]>();
    for (const [keyText, valueText] of topLevelMembers(raw)) {
      const name = JSON.parse(keyText) as string;
      const list: unknown = JSON.parse(valueText);
      if (!Array.isArray(list)) return [];
      const entries: Entry[] = [];
      for (const pair of list) {
        if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== "string" || typeof pair[1] !== "string") {
          return [];
        }
        const cents = parseOldAmount(pair[1]);
        if (cents === null) return [];
        entries.push({ id: newId(), text: pair[0], cents });
      }
      byName.set(name, entries); // a repeated name keeps its first place, like JSON.parse
    }
    return [...byName].map(([name, entries]) => ({ id: newId(), name, entries }));
  } catch {
    return [];
  }
}

// What the new key must look like. Anything else is not loaded.
function isStoredState(data: any): boolean {
  return (
    isObject(data) &&
    Array.isArray(data.children) &&
    data.children.every(
      (c: any) =>
        isObject(c) &&
        typeof c.id === "string" &&
        typeof c.name === "string" &&
        Array.isArray(c.entries) &&
        c.entries.every(
          (e: any) => isObject(e) && typeof e.id === "string" && typeof e.text === "string" && Number.isSafeInteger(e.cents),
        ),
    )
  );
}

// The old key is only read. Its children are copied to the new key once, the first time.
try {
  if (localStorage.getItem(STORAGE_KEY) === null) {
    const children = importOld(localStorage.getItem(OLD_KEY));
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ children }));
  }
} catch {
  // Storage is blocked: the page starts empty and nothing is saved.
}
persist(state, STORAGE_KEY, { validate: isStoredState });

// ---------- Changes ----------

function addChild() {
  const name = addForm.name.trim();
  if (name === "" || state.children.some(c => c.name === name)) return;
  state.children = [
    ...state.children.map(copyChild),
    { id: newId(), name, entries: [] },
  ];
  addForm.name = "";
  draw();
}

function removeEntry(childId: string, entryId: string) {
  state.children = state.children.map(c => {
    const copy = copyChild(c);
    if (c.id === childId) copy.entries = copy.entries.filter(e => e.id !== entryId);
    return copy;
  });
  draw();
}

function saveEntry(childId: string, entryId: string | null) {
  const text = draft.text.trim();
  const dollars = parseDollars(draft.amount);
  if (text === "" || dollars === null) {
    draft.error = true;
    draw();
    return;
  }
  const cents = draft.kind === "gets" ? dollars : -dollars;
  const child = state.children.find(c => c.id === childId);
  if (!child || (entryId !== null && !child.entries.some(e => e.id === entryId))) {
    draw(); // gone in the meantime: the page shows "There is nothing here"
    return;
  }
  state.children = state.children.map(c => {
    const copy = copyChild(c);
    if (c.id === childId) {
      if (entryId === null) {
        copy.entries.push({ id: newId(), text, cents });
      } else {
        copy.entries = copy.entries.map(e => (e.id === entryId ? { id: e.id, text, cents } : copyEntry(e)));
      }
    }
    return copy;
  });
  leave("#/child/" + childId);
}

// Goes to another view without leaving the form in the history, so "Back" skips it.
function leave(hash: string) {
  route = parseRoute(hash);
  draw();
  location.replace(hash);
}

// ---------- Routes ----------

function parseRoute(hash: string): Route {
  const p = hash.replace(/^#/, "").split("/").filter(s => s !== "");
  if (p.length === 0) return { name: "home" };
  if (p[0] !== "child" || p.length < 2) return { name: "missing" };
  const childId = p[1];
  if (p.length === 2) return { name: "child", childId };
  if (p.length === 3 && p[2] === "new") return { name: "new", childId };
  if (p.length === 4 && p[2] === "entry") return { name: "entry", childId, entryId: p[3] };
  return { name: "missing" };
}

function loadDraft(r: Route) {
  draft.kind = "gets";
  draft.text = "";
  draft.amount = "";
  draft.error = false;
  if (r.name === "entry") {
    const child = state.children.find(c => c.id === r.childId);
    const entry = child?.entries.find(e => e.id === r.entryId);
    if (entry) {
      draft.kind = entry.cents < 0 ? "spends" : "gets";
      draft.text = entry.text;
      draft.amount = pad(entry.cents);
    }
  }
}

function navigate() {
  route = parseRoute(location.hash);
  if (route.name === "new" || route.name === "entry") loadDraft(route);
  draw();
}

// ---------- Views ----------

function homePage(): HtmlResult {
  const total = state.children.reduce((sum, c) => sum + balance(c), 0);
  return html`
    <h1>Pocket money</h1>
    <ul aria-label="Children">
      ${state.children.map(
        c => html`<li key=${c.id}><a href=${"#/child/" + c.id}>${c.name}</a> ${money(balance(c))}</li>`,
      )}
    </ul>
    <p>All together: ${money(total)}</p>
    <form @submit=${(e: Event) => {
      e.preventDefault();
      addChild();
    }}>
      <label>New child <input .value=${addForm.name} @input=${(e: Event) => {
        addForm.name = (e.target as HTMLInputElement).value;
      }} /></label>
      <button>Add</button>
    </form>
  `;
}

function childPage(child: Child): HtmlResult {
  return html`
    <h1>${child.name}</h1>
    <p>Balance: ${money(balance(child))}</p>
    <p><a href=${"#/child/" + child.id + "/new"}>New entry</a> <a href="#/">All children</a></p>
    <ul aria-label="Entries">
      ${[...child.entries].reverse().map(
        e => html`<li key=${e.id}>
          ${e.text} ${signedMoney(e.cents)}
          <a href=${"#/child/" + child.id + "/entry/" + e.id}>Change</a>
          <button type="button" @click=${() => removeEntry(child.id, e.id)}>Remove</button>
        </li>`,
      )}
    </ul>
  `;
}

function formPage(child: Child, entryId: string | null): HtmlResult {
  return html`
    <h1>${child.name}</h1>
    <form @submit=${(e: Event) => {
      e.preventDefault();
      saveEntry(child.id, entryId);
    }}>
      <p>
        <label><input type="radio" name="kind" .checked=${draft.kind === "gets"} @change=${() => {
          draft.kind = "gets";
        }} /> Gets</label>
        <label><input type="radio" name="kind" .checked=${draft.kind === "spends"} @change=${() => {
          draft.kind = "spends";
        }} /> Spends</label>
      </p>
      <p><label>What for <input .value=${draft.text} @input=${(e: Event) => {
        draft.text = (e.target as HTMLInputElement).value;
      }} /></label></p>
      <p><label>Amount <input inputmode="decimal" .value=${draft.amount} @input=${(e: Event) => {
        draft.amount = (e.target as HTMLInputElement).value;
      }} /></label></p>
      ${draft.error && html`<p class="error" role="alert">Please fill in both fields</p>`}
      <p>
        <button>Save</button>
        <button type="button" @click=${() => leave("#/child/" + child.id)}>Cancel</button>
      </p>
    </form>
    <p><a href="#/">All children</a></p>
  `;
}

function missingPage(): HtmlResult {
  return html`
    <p>There is nothing here</p>
    <p><a href="#/">All children</a></p>
  `;
}

function view(): HtmlResult {
  const r = route;
  if (r.name === "home") return homePage();
  if (r.name === "missing") return missingPage();
  const childId = r.childId;
  const child = state.children.find(c => c.id === childId);
  if (!child) return missingPage();
  if (r.name === "child") return childPage(child);
  if (r.name === "new") return formPage(child, null);
  const entryId = r.entryId;
  if (!child.entries.some(e => e.id === entryId)) return missingPage();
  return formPage(child, entryId);
}

function draw() {
  render(app, view());
}

addEventListener("hashchange", navigate);
addEventListener("storage", () => draw());
navigate();
