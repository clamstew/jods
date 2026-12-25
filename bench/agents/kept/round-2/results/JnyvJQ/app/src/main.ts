import { store } from "jods";
import { persist } from "jods/persist/local";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

// The old page's key is only read. The new page saves under its own key.
const OLD_KEY = "pocket-money";
const NEW_KEY = "pocket-money-app";

const app = document.querySelector<HTMLDivElement>("#app")!;
const data = store({ children: [] as Child[] });

// Form state that must survive a re-render (for example, a change from another tab).
let newChildName = "";
let draft = { kind: "gets" as "gets" | "spends", text: "", amount: "" };
let draftFor: string | null = null; // the hash that the draft belongs to
let formError = "";

// ---------- helpers ----------

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const esc = (s: string): string => s.replace(/[&<>"']/g, c => ESCAPES[c]);

function money(cents: number): string {
  const abs = Math.abs(cents);
  const sign = cents < 0 ? "-" : "";
  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

function signed(cents: number): string {
  return `${cents < 0 ? "-" : "+"}${money(Math.abs(cents))}`;
}

function amountText(cents: number): string {
  const abs = Math.abs(cents);
  return `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

// Form input: a positive number, at least one cent. Returns cents or null.
function parseAmount(s: string): number | null {
  const t = s.trim();
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

// Old data: "5.00", "-2.50". Returns signed cents or null.
function parseOldAmount(s: string): number | null {
  const t = s.trim();
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

function balance(c: Child): number {
  return c.entries.reduce((sum, e) => sum + e.cents, 0);
}

function childHash(id: string): string {
  return `#/child/${encodeURIComponent(id)}`;
}

function entryHash(childId: string, entryId: string): string {
  return `${childHash(childId)}/entry/${encodeURIComponent(entryId)}`;
}

function findChild(id: string): Child | undefined {
  return data.children.find(c => c.id === id);
}

function findEntry(c: Child, id: string): Entry | undefined {
  return c.entries.find(e => e.id === id);
}

// ---------- old data ----------

// The keys of the top-level object, in the order they are written in the text.
// JSON.parse would move keys such as "2024" to the front.
function topLevelKeys(raw: string): string[] {
  const keys: string[] = [];
  let depth = 0;
  let i = 0;
  while (i < raw.length) {
    const c = raw[i];
    if (c === '"') {
      let j = i + 1;
      while (raw[j] !== '"') j += raw[j] === "\\" ? 2 : 1;
      const end = j + 1;
      let k = end;
      while (k < raw.length && /\s/.test(raw[k])) k++;
      if (depth === 1 && raw[k] === ":") keys.push(JSON.parse(raw.slice(i, end)));
      i = end;
      continue;
    }
    if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") depth--;
    i++;
  }
  return keys;
}

// Returns the children of the old page, or [] if the data cannot be used.
function migrateOld(): Child[] {
  let raw: string | null;
  try {
    raw = localStorage.getItem(OLD_KEY);
  } catch {
    return [];
  }
  if (raw === null) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return [];
  const old = parsed as Record<string, unknown>;

  const children: Child[] = [];
  for (const name of new Set(topLevelKeys(raw))) {
    const list = old[name];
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
      const cents = parseOldAmount(pair[1]);
      if (cents === null) return [];
      entries.push({ id: newId(), text: pair[0], cents });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

function isData(d: any): boolean {
  return (
    d !== null &&
    typeof d === "object" &&
    Array.isArray(d.children) &&
    d.children.every(
      (c: any) =>
        c !== null &&
        typeof c === "object" &&
        typeof c.id === "string" &&
        typeof c.name === "string" &&
        Array.isArray(c.entries) &&
        c.entries.every(
          (e: any) =>
            e !== null &&
            typeof e === "object" &&
            typeof e.id === "string" &&
            typeof e.text === "string" &&
            Number.isSafeInteger(e.cents),
        ),
    )
  );
}

function startData(): void {
  try {
    // Migrate only once: the first time the new key is missing.
    if (localStorage.getItem(NEW_KEY) === null) {
      const children = migrateOld();
      data.children = children;
      localStorage.setItem(NEW_KEY, JSON.stringify({ children }));
    }
  } catch {
    // Storage is blocked: nothing is read or saved.
  }
  persist(data, NEW_KEY, { validate: isData });
}

// ---------- routing ----------

type Route =
  | { view: "home" }
  | { view: "child"; child: string }
  | { view: "new"; child: string }
  | { view: "entry"; child: string; entry: string }
  | { view: "missing" };

function parseRoute(): Route {
  const segments = location.hash
    .replace(/^#/, "")
    .split("/")
    .filter(p => p !== "");
  let parts: string[];
  try {
    parts = segments.map(p => decodeURIComponent(p));
  } catch {
    return { view: "missing" };
  }
  if (parts.length === 0) return { view: "home" };
  if (parts[0] !== "child" || parts.length < 2) return { view: "missing" };
  const child = parts[1];
  if (parts.length === 2) return { view: "child", child };
  if (parts.length === 3 && parts[2] === "new") return { view: "new", child };
  if (parts.length === 4 && parts[2] === "entry") {
    return { view: "entry", child, entry: parts[3] };
  }
  return { view: "missing" };
}

// ---------- views ----------

const ALL_LINK = `<a href="#/">All children</a>`;

function missingView(): string {
  return `<p>There is nothing here</p><p>${ALL_LINK}</p>`;
}

function homeView(): string {
  const rows = data.children
    .map(c => `<li><a href="${childHash(c.id)}">${esc(c.name)}</a> ${money(balance(c))}</li>`)
    .join("");
  const total = data.children.reduce((sum, c) => sum + balance(c), 0);
  return `
    <h1>Pocket money</h1>
    <form data-form="add-child">
      <label>New child <input type="text" data-field="new-child" value="${esc(newChildName)}"></label>
      <button type="submit">Add</button>
    </form>
    <ul aria-label="Children">${rows}</ul>
    <p>All together: ${money(total)}</p>`;
}

function childView(c: Child): string {
  const rows = c.entries
    .slice()
    .reverse()
    .map(
      e => `
    <li>
      <span>${esc(e.text)}</span>
      <span>${signed(e.cents)}</span>
      <a href="${entryHash(c.id, e.id)}">Change</a>
      <button type="button" data-action="remove" data-entry="${esc(e.id)}">Remove</button>
    </li>`,
    )
    .join("");
  return `
    <p>${ALL_LINK}</p>
    <h1>${esc(c.name)}</h1>
    <p>Balance: ${money(balance(c))}</p>
    <p><a href="${childHash(c.id)}/new">New entry</a></p>
    <ul aria-label="Entries">${rows}</ul>`;
}

// The form for a new entry (draft) or for a changed one (draft filled from the saved entry).
function formView(c: Child): string {
  const error = formError ? `<p role="alert">${esc(formError)}</p>` : "";
  return `
    <p>${ALL_LINK}</p>
    <h1>${esc(c.name)}</h1>
    <form data-form="entry">
      <label><input type="radio" name="kind" value="gets" data-field="kind" ${draft.kind === "gets" ? "checked" : ""}> Gets</label>
      <label><input type="radio" name="kind" value="spends" data-field="kind" ${draft.kind === "spends" ? "checked" : ""}> Spends</label>
      <label>What for <input type="text" data-field="text" value="${esc(draft.text)}"></label>
      <label>Amount <input type="text" inputmode="decimal" data-field="amount" value="${esc(draft.amount)}"></label>
      ${error}
      <button type="submit">Save</button>
      <button type="button" data-action="cancel">Cancel</button>
    </form>`;
}

function viewHtml(route: Route): string {
  switch (route.view) {
    case "home":
      return homeView();
    case "child": {
      const c = findChild(route.child);
      return c ? childView(c) : missingView();
    }
    case "new": {
      const c = findChild(route.child);
      return c ? formView(c) : missingView();
    }
    case "entry": {
      const c = findChild(route.child);
      return c && findEntry(c, route.entry) ? formView(c) : missingView();
    }
    default:
      return missingView();
  }
}

function startDraft(route: Route): void {
  formError = "";
  draft = { kind: "gets", text: "", amount: "" };
  if (route.view === "entry") {
    const c = findChild(route.child);
    const e = c ? findEntry(c, route.entry) : undefined;
    if (e) {
      draft = {
        kind: e.cents < 0 ? "spends" : "gets",
        text: e.text,
        amount: amountText(e.cents),
      };
    }
  }
}

function render(): void {
  const route = parseRoute();
  if (route.view === "new" || route.view === "entry") {
    if (draftFor !== location.hash) {
      startDraft(route);
      draftFor = location.hash;
    }
  } else {
    draftFor = null;
  }
  app.innerHTML = viewHtml(route);
}

// ---------- actions ----------

function addChild(): void {
  const name = newChildName.trim();
  if (name !== "" && !data.children.some(c => c.name === name)) {
    data.children.push({ id: newId(), name, entries: [] });
    newChildName = "";
  }
  render();
}

function saveEntry(): void {
  const route = parseRoute();
  if (route.view !== "new" && route.view !== "entry") {
    render();
    return;
  }
  const c = findChild(route.child);
  const existing = route.view === "entry" && c ? findEntry(c, route.entry) : undefined;
  if (!c || (route.view === "entry" && !existing)) {
    render();
    return;
  }

  const text = draft.text.trim();
  const cents = parseAmount(draft.amount);
  if (text === "" || cents === null) {
    formError = "Please fill in both fields";
    render();
    return;
  }

  const signedCents = draft.kind === "spends" ? -cents : cents;
  if (existing) {
    existing.text = text;
    existing.cents = signedCents;
  } else {
    c.entries.push({ id: newId(), text, cents: signedCents });
  }
  // replace, so that Back does not lead to the form again
  history.replaceState(null, "", childHash(c.id));
  render();
}

function removeEntry(entryId: string): void {
  const route = parseRoute();
  if (route.view !== "child") return;
  const c = findChild(route.child);
  if (!c) return;
  c.entries = c.entries.filter(e => e.id !== entryId);
  render();
}

// ---------- wiring ----------

app.addEventListener("click", e => {
  if (!(e.target instanceof Element)) return;
  const btn = e.target.closest<HTMLElement>("[data-action]");
  if (!btn) return;
  if (btn.dataset.action === "remove") {
    removeEntry(btn.dataset.entry ?? "");
  } else if (btn.dataset.action === "cancel") {
    const route = parseRoute();
    if (route.view === "new" || route.view === "entry") {
      history.replaceState(null, "", childHash(route.child));
      render();
    }
  }
});

app.addEventListener("submit", e => {
  e.preventDefault();
  const form = e.target as HTMLFormElement;
  if (form.dataset.form === "add-child") addChild();
  else if (form.dataset.form === "entry") saveEntry();
});

app.addEventListener("input", e => {
  const t = e.target as HTMLInputElement;
  switch (t.dataset.field) {
    case "new-child":
      newChildName = t.value;
      break;
    case "text":
      draft.text = t.value;
      break;
    case "amount":
      draft.amount = t.value;
      break;
  }
});

app.addEventListener("change", e => {
  const t = e.target as HTMLInputElement;
  if (t.dataset.field === "kind") {
    draft.kind = t.value === "spends" ? "spends" : "gets";
  }
});

window.addEventListener("hashchange", render);

startData();
data.subscribe(render);
render();
