import { store } from "jods";
import { html, render } from "jods/html";

// ---------- Types ----------

type Entry = { id: string; text: string; cents: number }; // cents < 0 means spent
type Child = { id: string; name: string; entries: Entry[] }; // entries: oldest first

type Route =
  | { view: "all" }
  | { view: "child"; child: string }
  | { view: "new"; child: string }
  | { view: "entry"; child: string; entry: string }
  | { view: "missing" };

type Form = { kind: "gets" | "spends"; text: string; amount: string; error: string };

// ---------- Storage ----------

// The old page uses "pocket-money" and must not be touched, so the new page uses its own key.
const KEY = "pocket-money-v2";
const OLD_KEY = "pocket-money";

// "5", "5.5", "5.50", "-2.50": at most two decimals
const AMOUNT = /^(-?)(\d+)(?:\.(\d{1,2}))?$/;

function parseAmount(text: string): number | null {
  const m = AMOUNT.exec(text);
  if (!m) return null;
  const abs = Number(m[2]) * 100 + Number((m[3] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(abs)) return null;
  return m[1] ? -abs : abs;
}

function isObj(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

// Reads the new format. Returns null if it cannot be used.
function readChildren(raw: unknown): Child[] | null {
  if (!isObj(raw) || !Array.isArray(raw.children)) return null;
  const children: Child[] = [];
  for (const c of raw.children) {
    if (!isObj(c) || typeof c.id !== "string" || typeof c.name !== "string" || !Array.isArray(c.entries)) return null;
    const entries: Entry[] = [];
    for (const e of c.entries) {
      if (!isObj(e) || typeof e.id !== "string" || typeof e.text !== "string") return null;
      if (typeof e.cents !== "number" || !Number.isSafeInteger(e.cents)) return null;
      entries.push({ id: e.id, text: e.text, cents: e.cents });
    }
    children.push({ id: c.id, name: c.name, entries });
  }
  return children;
}

// Reads the old format {"Mia": [["Pocket money", "5.00"], ...]}. Returns [] if it cannot be used.
function migrateOld(): Child[] {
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
  if (!isObj(data)) return [];

  const children: Child[] = [];
  for (const [name, list] of Object.entries(data)) {
    if (!Array.isArray(list)) return [];
    const entries: Entry[] = [];
    for (const item of list) {
      if (!Array.isArray(item) || item.length !== 2) return [];
      const [text, amount] = item;
      if (typeof text !== "string" || typeof amount !== "string") return [];
      const cents = parseAmount(amount);
      if (cents === null) return [];
      entries.push({ id: newId(), text, cents });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

function startChildren(): Child[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return [];
  }
  // Nothing stored under the new key yet: this is the first start, so take over the old data once.
  if (raw === null) return migrateOld();

  try {
    const children = readChildren(JSON.parse(raw));
    if (children) return children;
  } catch {
    // damaged, handled below
  }
  try {
    if (localStorage.getItem(KEY + ".backup") === null) localStorage.setItem(KEY + ".backup", raw);
  } catch {
    // storage blocked: nothing to keep
  }
  return [];
}

function save(children: Child[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ children }));
  } catch {
    // storage full or blocked: the page keeps working in memory
  }
}

// ---------- Helpers ----------

function plain(cents: number): string {
  const abs = Math.abs(cents);
  return `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

// "$12.50", "-$2.50"; with signed: "+$5.00" for money received
function money(cents: number, signed = false): string {
  const sign = cents < 0 ? "-" : signed && cents > 0 ? "+" : "";
  return `${sign}$${plain(cents)}`;
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, "");
  if (path === "" || path === "/") return { view: "all" };
  const entry = /^\/child\/([^/]+)\/entry\/([^/]+)$/.exec(path);
  if (entry) return { view: "entry", child: entry[1], entry: entry[2] };
  const fresh = /^\/child\/([^/]+)\/new$/.exec(path);
  if (fresh) return { view: "new", child: fresh[1] };
  const child = /^\/child\/([^/]+)$/.exec(path);
  if (child) return { view: "child", child: child[1] };
  return { view: "missing" };
}

function blankForm(): Form {
  return { kind: "gets", text: "", amount: "", error: "" };
}

// A form starts with what was saved for a changed entry, and empty for a new one.
function formFor(route: Route, children: Child[]): Form {
  if (route.view !== "entry") return blankForm();
  const entry = children.find((c) => c.id === route.child)?.entries.find((e) => e.id === route.entry);
  if (!entry) return blankForm();
  return {
    kind: entry.cents < 0 ? "spends" : "gets",
    text: entry.text,
    amount: plain(entry.cents),
    error: "",
  };
}

const valueOf = (e: Event): string => (e.target as HTMLInputElement).value;

// ---------- State ----------

const root = document.querySelector<HTMLElement>("#app")!;

const app = store({
  children: [] as Child[],
  route: { view: "all" } as Route,
  form: blankForm(),
  newName: "",
});

// Sets the route and the form from the address. Called on every address change.
function syncRoute(): void {
  const route = parseRoute(location.hash);
  app.form = formFor(route, app.children);
  app.route = route;
}

// Writes the children and draws the page. Runs after every change of the store.
function update(): void {
  save(app.children);
  render(root, view());
}

// Changes an address without a new history entry, so "Back" does not lead to the form again.
function leaveFormFor(childId: string): void {
  history.replaceState(null, "", `#/child/${childId}`);
  syncRoute();
}

// ---------- Actions ----------

function addChild(e: Event): void {
  e.preventDefault();
  const name = app.newName.trim();
  if (name === "" || app.children.some((c) => c.name === name)) return;
  app.children = [...app.children, { id: newId(), name, entries: [] }];
  app.newName = "";
}

function removeEntry(childId: string, entryId: string): void {
  app.children = app.children.map((c) =>
    c.id === childId ? { ...c, entries: c.entries.filter((e) => e.id !== entryId) } : c,
  );
}

function saveEntry(e: Event, route: Route): void {
  e.preventDefault();
  if (route.view !== "new" && route.view !== "entry") return;
  const form = app.form;
  const text = form.text.trim();
  const amount = parseAmount(form.amount.trim());
  if (text === "" || amount === null || amount <= 0) {
    app.form = { ...form, error: "Please fill in both fields" };
    return;
  }
  const cents = form.kind === "spends" ? -amount : amount;
  const childId = route.child;

  if (route.view === "new") {
    app.children = app.children.map((c) =>
      c.id === childId ? { ...c, entries: [...c.entries, { id: newId(), text, cents }] } : c,
    );
  } else {
    app.children = app.children.map((c) =>
      c.id === childId
        ? { ...c, entries: c.entries.map((en) => (en.id === route.entry ? { ...en, text, cents } : en)) }
        : c,
    );
  }
  leaveFormFor(childId);
}

function cancelForm(childId: string): void {
  leaveFormFor(childId);
}

// ---------- Views ----------

const nothingHere = () => html`
  <p><a href="#/">All children</a></p>
  <p>There is nothing here</p>
`;

function view() {
  const route = app.route;
  const children = app.children;
  const find = (id: string) => children.find((c) => c.id === id);

  switch (route.view) {
    case "all": {
      const total = children.reduce((sum, c) => sum + balance(c), 0);
      return html`
        <h1>Pocket money</h1>
        <ul aria-label="Children">
          ${children.map(
            (c) => html`<li key=${c.id}><a href=${`#/child/${c.id}`}>${c.name}</a> <span>${money(balance(c))}</span></li>`,
          )}
        </ul>
        <form @submit=${addChild}>
          <label>New child <input .value=${app.newName} @input=${(e: Event) => (app.newName = valueOf(e))} /></label>
          <button>Add</button>
        </form>
        <p>All together: ${money(total)}</p>
      `;
    }

    case "child": {
      const child = find(route.child);
      if (!child) return nothingHere();
      return html`
        <p><a href="#/">All children</a></p>
        <h1>${child.name}</h1>
        <p>Balance: ${money(balance(child))}</p>
        <p><a href=${`#/child/${child.id}/new`}>New entry</a></p>
        <ul aria-label="Entries">
          ${[...child.entries].reverse().map(
            (en) => html`<li key=${en.id}>
              <span>${en.text}</span> <span>${money(en.cents, true)}</span>
              <a href=${`#/child/${child.id}/entry/${en.id}`}>Change</a>
              <button type="button" @click=${() => removeEntry(child.id, en.id)}>Remove</button>
            </li>`,
          )}
        </ul>
      `;
    }

    case "new":
    case "entry": {
      const child = find(route.child);
      if (!child) return nothingHere();
      if (route.view === "entry" && !child.entries.some((en) => en.id === route.entry)) return nothingHere();
      const form = app.form;
      return html`
        <p><a href="#/">All children</a></p>
        <h1>${child.name}</h1>
        <form @submit=${(e: Event) => saveEntry(e, route)}>
          <label><input type="radio" name="kind" .checked=${form.kind === "gets"} @change=${() => (app.form = { ...app.form, kind: "gets" })} /> Gets</label>
          <label><input type="radio" name="kind" .checked=${form.kind === "spends"} @change=${() => (app.form = { ...app.form, kind: "spends" })} /> Spends</label>
          <p><label>What for <input .value=${form.text} @input=${(e: Event) => (app.form = { ...app.form, text: valueOf(e) })} /></label></p>
          <p><label>Amount <input inputmode="decimal" .value=${form.amount} @input=${(e: Event) => (app.form = { ...app.form, amount: valueOf(e) })} /></label></p>
          <p role="alert">${form.error}</p>
          <button>Save</button>
          <button type="button" @click=${() => cancelForm(child.id)}>Cancel</button>
        </form>
      `;
    }

    default:
      return nothingHere();
  }
}

// ---------- Start ----------

app.children = startChildren();
syncRoute();
app.subscribe(update, { skipInitialCall: true });
window.addEventListener("hashchange", syncRoute);
update();
