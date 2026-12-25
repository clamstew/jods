import { store } from "jods";
import { persist } from "jods/persist/local";
import { html, render, type HtmlResult } from "jods/html";

// ---------- data ----------

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

const NEW_KEY = "pocket-money-v2"; // what this page saves
const OLD_KEY = "pocket-money"; // written by the old page; never touched here

const state = store({
  children: [] as Child[],
  nextId: 1,
});

// Transient values of the views (not saved)
const draft = store({
  newName: "",
  sign: "gets" as "gets" | "spends",
  text: "",
  amount: "",
  error: false,
});

function isSaved(d: any): boolean {
  return (
    Boolean(d) &&
    Number.isSafeInteger(d.nextId) &&
    Array.isArray(d.children) &&
    d.children.every(
      (c: any) =>
        typeof c?.id === "string" &&
        typeof c.name === "string" &&
        Array.isArray(c.entries) &&
        c.entries.every(
          (e: any) =>
            typeof e?.id === "string" &&
            typeof e.text === "string" &&
            Number.isSafeInteger(e.cents),
        ),
    )
  );
}

// The keys of the top-level object in the order they are written.
// (JSON.parse would put numbers like "2024" first.)
function topLevelKeys(text: string): string[] {
  const keys: string[] = [];
  let depth = 0;
  let expectKey = false;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      if (depth === 1 && expectKey) keys.push(JSON.parse(text.slice(i, j + 1)));
      expectKey = false;
      i = j + 1;
      continue;
    }
    if (c === "{" || c === "[") {
      depth++;
      if (c === "{" && depth === 1) expectKey = true;
    } else if (c === "}" || c === "]") {
      depth--;
    } else if (c === "," && depth === 1) {
      expectKey = true;
    }
    i++;
  }
  return [...new Set(keys)];
}

// Reads the old page's data. Anything damaged gives no children at all.
function readOldData(): { name: string; entries: { text: string; cents: number }[] }[] {
  let raw: string | null;
  try {
    raw = localStorage.getItem(OLD_KEY);
  } catch {
    return [];
  }
  if (raw === null) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null || Array.isArray(data)) return [];
    const obj = data as Record<string, unknown>;
    const out: { name: string; entries: { text: string; cents: number }[] }[] = [];
    for (const name of topLevelKeys(raw)) {
      const list = obj[name];
      if (!Array.isArray(list)) return [];
      const entries: { text: string; cents: number }[] = [];
      for (const pair of list as unknown[]) {
        if (!Array.isArray(pair) || pair.length !== 2) return [];
        const [text, amount] = pair as unknown[];
        if (typeof text !== "string" || typeof amount !== "string") return [];
        if (!/^-?\d+(\.\d+)?$/.test(amount)) return [];
        const cents = Math.round(Number(amount) * 100);
        if (!Number.isSafeInteger(cents)) return [];
        entries.push({ text, cents });
      }
      out.push({ name, entries });
    }
    return out;
  } catch {
    return [];
  }
}

// Saved under NEW_KEY from now on. Load it, or take over the old page's data once.
let alreadySaved = false;
try {
  alreadySaved = localStorage.getItem(NEW_KEY) !== null;
} catch {
  alreadySaved = false;
}
persist(state, NEW_KEY, { validate: isSaved });

if (!alreadySaved) {
  let n = 1;
  const children: Child[] = readOldData().map((c) => ({
    id: "c" + n++,
    name: c.name,
    entries: c.entries.map((e) => ({ id: "e" + n++, text: e.text, cents: e.cents })),
  }));
  state.children = children;
  state.nextId = n;
}

function newId(prefix: string): string {
  const id = prefix + state.nextId;
  state.nextId += 1;
  return id;
}

// ---------- helpers ----------

function money(cents: number): string {
  const abs = Math.abs(cents);
  const sign = cents < 0 ? "-" : "";
  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

function signedMoney(cents: number): string {
  return (cents > 0 ? "+" : "") + money(cents);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

// "5", "5.5", "5,50" -> cents above 0, otherwise null
function parseAmount(s: string): number | null {
  const t = s.trim().replace(",", ".");
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

function go(hash: string): void {
  location.replace(hash); // replaces the form in the history, so Back does not return to it
  onRoute();
}

// ---------- routing ----------

type Route =
  | { page: "all" }
  | { page: "child"; child: Child }
  | { page: "new"; child: Child }
  | { page: "edit"; child: Child; entry: Entry }
  | { page: "missing" };

function currentRoute(): Route {
  const parts = location.hash
    .replace(/^#\/?/, "")
    .split("/")
    .filter((p) => p !== "");
  if (parts.length === 0) return { page: "all" };
  if (parts[0] !== "child" || parts.length < 2) return { page: "missing" };
  const child = state.children.find((c) => c.id === parts[1]);
  if (!child) return { page: "missing" };
  if (parts.length === 2) return { page: "child", child };
  if (parts.length === 3 && parts[2] === "new") return { page: "new", child };
  if (parts.length === 4 && parts[2] === "entry") {
    const entry = child.entries.find((e) => e.id === parts[3]);
    if (entry) return { page: "edit", child, entry };
  }
  return { page: "missing" };
}

let formHash = "";

function onRoute(): void {
  const r = currentRoute();
  if (r.page === "new" || r.page === "edit") {
    // Load the form only when it is opened, not on every change
    if (formHash !== location.hash) {
      formHash = location.hash;
      const e = r.page === "edit" ? r.entry : undefined;
      draft.setState({
        sign: e && e.cents < 0 ? "spends" : "gets",
        text: e ? e.text : "",
        amount: e ? (Math.abs(e.cents) / 100).toFixed(2) : "",
        error: false,
      });
    }
  } else {
    formHash = "";
  }
  draw();
}

// ---------- actions ----------

function addChild(e: Event): void {
  e.preventDefault();
  const name = draft.newName.trim();
  if (name === "") return;
  if (state.children.some((c) => c.name === name)) return;
  state.children.push({ id: newId("c"), name, entries: [] });
  draft.newName = "";
}

function removeEntry(child: Child, id: string): void {
  const i = child.entries.findIndex((e) => e.id === id);
  if (i >= 0) child.entries.splice(i, 1);
}

function saveForm(child: Child, entry: Entry | undefined): void {
  const text = draft.text.trim();
  const cents = parseAmount(draft.amount);
  if (text === "" || cents === null) {
    draft.error = true;
    return;
  }
  const signed = draft.sign === "spends" ? -cents : cents;
  if (entry) {
    entry.text = text;
    entry.cents = signed;
  } else {
    child.entries.push({ id: newId("e"), text, cents: signed });
  }
  go(`#/child/${child.id}`);
}

// ---------- views ----------

const allLink = () => html`<a href="#/">All children</a>`;

function page(r: Route): HtmlResult {
  switch (r.page) {
    case "all": {
      const total = state.children.reduce((sum, c) => sum + balance(c), 0);
      return html`<h1>Pocket money</h1>
        <ul aria-label="Children">
          ${state.children.map(
            (c) => html`<li key=${c.id}><a href=${"#/child/" + c.id}>${c.name}</a> ${money(balance(c))}</li>`,
          )}
        </ul>
        <p>All together: ${money(total)}</p>
        <form @submit=${addChild}>
          <label>New child <input .value=${draft.newName} @input=${(e: any) => (draft.newName = e.target.value)} /></label>
          <button>Add</button>
        </form>`;
    }

    case "child": {
      const c = r.child;
      return html`<h1>${c.name}</h1>
        <p>Balance: ${money(balance(c))}</p>
        <ul aria-label="Entries">
          ${[...c.entries].reverse().map(
            (e) => html`<li key=${e.id}>${e.text} ${signedMoney(e.cents)}
              <a href=${"#/child/" + c.id + "/entry/" + e.id}>Change</a>
              <button type="button" @click=${() => removeEntry(c, e.id)}>Remove</button></li>`,
          )}
        </ul>
        <p><a href=${"#/child/" + c.id + "/new"}>New entry</a></p>
        ${allLink()}`;
    }

    case "new":
    case "edit": {
      const c = r.child;
      const entry = r.page === "edit" ? r.entry : undefined;
      return html`<h1>${c.name}</h1>
        <form @submit=${(e: Event) => {
          e.preventDefault();
          saveForm(c, entry);
        }}>
          <label><input type="radio" name="sign" .checked=${draft.sign === "gets"}
            @change=${() => (draft.sign = "gets")} /> Gets</label>
          <label><input type="radio" name="sign" .checked=${draft.sign === "spends"}
            @change=${() => (draft.sign = "spends")} /> Spends</label>
          <label>What for <input .value=${draft.text} @input=${(e: any) => (draft.text = e.target.value)} /></label>
          <label>Amount <input .value=${draft.amount} @input=${(e: any) => (draft.amount = e.target.value)} /></label>
          ${draft.error && html`<p>Please fill in both fields</p>`}
          <button>Save</button>
          <button type="button" @click=${() => go("#/child/" + c.id)}>Cancel</button>
        </form>
        ${allLink()}`;
    }

    default:
      return html`<p>There is nothing here</p>${allLink()}`;
  }
}

// ---------- start ----------

const app = document.querySelector<HTMLElement>("#app")!;

function draw(): void {
  render(app, page(currentRoute()));
}

state.subscribe(draw, { skipInitialCall: true });
draft.subscribe(draw, { skipInitialCall: true });
addEventListener("hashchange", onRoute);
onRoute();
