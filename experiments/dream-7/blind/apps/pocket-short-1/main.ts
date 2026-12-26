import { bind, html, listOf, mount, saved, store } from "jods/web";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

// The old page's data. It is only read here, never written, so it stays as it is.
const OLD_KEY = "pocket-money";
// The data of this page.
const KEY = "pocket-money-app";

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const money = (cents: number) => `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`;
const signed = (cents: number) => (cents > 0 ? "+" : "") + money(cents);
const balance = (c: Child) => c.entries.reduce((sum, e) => sum + e.cents, 0);
const childHref = (id: string) => "#/child/" + encodeURIComponent(id);

/** Reads the children of the old page. Damaged parts are left out. Never throws. */
function fromOld(): Child[] {
  let data: unknown;
  try {
    const raw = localStorage.getItem(OLD_KEY);
    data = raw === null ? null : JSON.parse(raw);
  } catch {
    data = null;
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return [];

  const children: Child[] = [];
  const names = new Set<string>();
  for (const [rawName, list] of Object.entries(data)) {
    const name = rawName.trim();
    if (!name || names.has(name) || !Array.isArray(list)) continue;
    names.add(name);
    const entries: Entry[] = [];
    for (const item of list) {
      if (!Array.isArray(item) || typeof item[0] !== "string") continue;
      const amount = item[1];
      const value =
        typeof amount === "number"
          ? amount
          : typeof amount === "string" && amount.trim() !== ""
            ? Number(amount)
            : NaN;
      if (!Number.isFinite(value)) continue;
      entries.push({ id: newId(), text: item[0], cents: Math.round(value * 100) });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

const db = saved(KEY, {
  migrated: false,
  children: listOf({ id: "", name: "", entries: listOf({ id: "", text: "", cents: 0 }) }),
});

// Takes over the old children once. Later changes here are never taken over again.
if (!db.migrated) {
  db.children.push(...fromOld());
  db.migrated = true;
}

const nav = store({ hash: location.hash });
const add = store({ name: "" });
const form = store({ kind: "gets" as "gets" | "spends", text: "", amount: "", error: false });

type Route =
  | { view: "all" }
  | { view: "child"; child: string }
  | { view: "new"; child: string }
  | { view: "entry"; child: string; entry: string }
  | { view: "missing" };

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function parse(hash: string): Route {
  const parts = hash.replace(/^#/, "").split("/").filter(p => p !== "").map(safeDecode);
  if (parts.length === 0) return { view: "all" };
  if (parts[0] !== "child" || parts.length < 2) return { view: "missing" };
  const child = parts[1];
  if (parts.length === 2) return { view: "child", child };
  if (parts.length === 3 && parts[2] === "new") return { view: "new", child };
  if (parts.length === 4 && parts[2] === "entry") return { view: "entry", child, entry: parts[3] };
  return { view: "missing" };
}

const findChild = (id: string) => db.children.find(c => c.id === id);
const findEntry = (c: Child, id: string) => c.entries.find(e => e.id === id);

/** Fills the form for a new entry (empty, "Gets") or for a changed one (what was saved). */
function prepareForm(r: Route) {
  form.error = false;
  if (r.view === "new") {
    form.kind = "gets";
    form.text = "";
    form.amount = "";
  } else if (r.view === "entry") {
    const c = findChild(r.child);
    const e = c ? findEntry(c, r.entry) : undefined;
    if (e) {
      form.kind = e.cents < 0 ? "spends" : "gets";
      form.text = e.text;
      form.amount = (Math.abs(e.cents) / 100).toFixed(2);
    }
  }
}

/** Shows the address in the browser: the form stays out of the history. */
function goReplace(hash: string) {
  history.replaceState(null, "", hash);
  sync();
}

function sync() {
  nav.hash = location.hash;
  prepareForm(parse(location.hash));
}

function addChild() {
  const name = add.name.trim();
  if (!name || db.children.some(c => c.name === name)) return;
  db.children.push({ id: newId(), name, entries: [] });
  add.name = "";
}

function removeEntry(c: Child, e: Entry) {
  const i = c.entries.findIndex(x => x.id === e.id);
  if (i >= 0) c.entries.splice(i, 1);
}

function save(childId: string, entryId: string | null) {
  const c = findChild(childId);
  if (!c) return;
  const text = form.text.trim();
  const amount = Number(form.amount.trim());
  const cents = Math.round(amount * 100);
  if (!text || !Number.isFinite(amount) || cents <= 0) {
    form.error = true;
    return;
  }
  const value = form.kind === "spends" ? -cents : cents;
  if (entryId === null) {
    c.entries.push({ id: newId(), text, cents: value });
  } else {
    const e = findEntry(c, entryId);
    if (!e) return;
    e.text = text;
    e.cents = value;
  }
  goReplace(childHref(c.id));
}

function cancel(childId: string) {
  goReplace(childHref(childId));
}

const allLink = () => html`<p><a href="#/">All children</a></p>`;
const missing = () => html`<p>There is nothing here</p>${allLink()}`;

function viewAll() {
  const total = db.children.reduce((sum, c) => sum + balance(c), 0);
  return html`
    <h1>Pocket money</h1>
    <form @submit=${addChild}>
      <label>New child <input value=${bind(add, "name")} /></label>
      <button>Add</button>
    </form>
    <ul aria-label="Children">
      ${db.children.map(
        c => html`<li key=${c.id}><a href=${childHref(c.id)}>${c.name}</a> ${money(balance(c))}</li>`,
      )}
    </ul>
    <p>All together: ${money(total)}</p>
  `;
}

function viewChild(c: Child) {
  const base = childHref(c.id);
  const entries = c.entries.slice().reverse();
  return html`
    <h1>${c.name}</h1>
    <p>Balance: ${money(balance(c))}</p>
    <p><a href=${base + "/new"}>New entry</a></p>
    <ul aria-label="Entries">
      ${entries.map(
        e => html`<li key=${e.id}>
          ${e.text} ${signed(e.cents)}
          <a href=${base + "/entry/" + encodeURIComponent(e.id)}>Change</a>
          <button @click=${() => removeEntry(c, e)}>Remove</button>
        </li>`,
      )}
    </ul>
    ${allLink()}
  `;
}

function viewForm(childId: string, entryId: string | null) {
  const c = findChild(childId);
  if (!c) return missing();
  return html`
    <h1>${c.name}</h1>
    <form @submit=${() => save(childId, entryId)}>
      <fieldset>
        <label><input type="radio" name="kind" .checked=${form.kind === "gets"} @change=${() => (form.kind = "gets")} /> Gets</label>
        <label><input type="radio" name="kind" .checked=${form.kind === "spends"} @change=${() => (form.kind = "spends")} /> Spends</label>
      </fieldset>
      <label>What for <input value=${bind(form, "text")} /></label>
      <label>Amount <input inputmode="decimal" value=${bind(form, "amount")} /></label>
      <p>${form.error ? "Please fill in both fields" : ""}</p>
      <button>Save</button>
      <button type="button" @click=${() => cancel(childId)}>Cancel</button>
    </form>
    ${allLink()}
  `;
}

mount("#app", () => {
  const r = parse(nav.hash);
  if (r.view === "all") return viewAll();
  const c = r.view === "missing" ? undefined : findChild(r.child);
  if (!c) return missing();
  if (r.view === "child") return viewChild(c);
  if (r.view === "new") return viewForm(c.id, null);
  if (r.view === "entry") return findEntry(c, r.entry) ? viewForm(c.id, r.entry) : missing();
  return missing();
});

window.addEventListener("hashchange", sync);
sync();
