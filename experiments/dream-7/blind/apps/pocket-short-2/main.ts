import { bind, html, listOf, mount, saved, store } from "jods/web";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };
type Kind = "gets" | "spends";

// The old page keeps its data under OLD_KEY. This page never writes there.
const OLD_KEY = "pocket-money";

const data = saved("pocket-money-app", {
  migrated: false,
  children: listOf<Child>({ id: "", name: "", entries: listOf<Entry>({ id: "", text: "", cents: 0 }) }),
});

// What someone is typing: not saved, not part of the data.
const newChild = store({ name: "" });
const draft = store({ kind: "gets" as Kind, what: "", amount: "", error: false });
const nav = store({ hash: location.hash });

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// ---- money: stored as whole cents, shown as dollars ----

function money(cents: number): string {
  const abs = Math.abs(cents);
  const text = `$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? `-${text}` : text;
}

function signed(cents: number): string {
  return (cents < 0 ? "" : "+") + money(cents);
}

function plain(cents: number): string {
  const abs = Math.abs(cents);
  return `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

// A positive amount in dollars, at most two decimals. Null if not valid.
function parseAmount(text: string): number | null {
  const m = /^(\d*)(?:\.(\d*))?$/.exec(text.trim());
  if (!m) return null;
  const whole = m[1] ?? "";
  const frac = m[2] ?? "";
  if (whole === "" && frac === "") return null;
  if (frac.length > 2) return null;
  const cents = Number(whole || "0") * 100 + Number(frac.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

// An amount as the old page saved it, such as "5.00" or "-2.50". Null if not valid.
function parseOldAmount(text: string): number | null {
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

// ---- the old data, taken over once ----

function readOld(): Child[] {
  let raw: string | null;
  try {
    raw = localStorage.getItem(OLD_KEY);
  } catch {
    return [];
  }
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isObject(parsed)) return [];
    const children: Child[] = [];
    for (const [name, list] of Object.entries(parsed)) {
      if (!Array.isArray(list)) return [];
      const entries: Entry[] = [];
      for (const item of list as unknown[]) {
        if (
          !Array.isArray(item) ||
          item.length !== 2 ||
          typeof item[0] !== "string" ||
          typeof item[1] !== "string"
        ) {
          return [];
        }
        const cents = parseOldAmount(item[1]);
        if (cents === null) return [];
        entries.push({ id: newId(), text: item[0], cents });
      }
      // The old page keeps the newest entry last; this page shows the newest first.
      entries.reverse();
      children.push({ id: newId(), name, entries });
    }
    return children;
  } catch {
    return [];
  }
}

if (!data.migrated) {
  data.children.push(...readOld());
  data.migrated = true;
}

// ---- addresses ----

type Route =
  | { name: "all" }
  | { name: "child"; child: string }
  | { name: "new"; child: string }
  | { name: "entry"; child: string; entry: string }
  | { name: "missing" };

function parseRoute(hash: string): Route {
  try {
    const parts = hash
      .replace(/^#/, "")
      .split("/")
      .filter(p => p !== "")
      .map(p => decodeURIComponent(p));
    if (parts.length === 0) return { name: "all" };
    if (parts[0] !== "child" || parts.length < 2) return { name: "missing" };
    const child = parts[1]!;
    if (parts.length === 2) return { name: "child", child };
    if (parts.length === 3 && parts[2] === "new") return { name: "new", child };
    if (parts.length === 4 && parts[2] === "entry") return { name: "entry", child, entry: parts[3]! };
    return { name: "missing" };
  } catch {
    return { name: "missing" };
  }
}

function findChild(id: string): Child | undefined {
  return data.children.find(c => c.id === id);
}

function findEntry(child: Child, id: string): Entry | undefined {
  return child.entries.find(e => e.id === id);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

// Go to an address without leaving the form in the history, and show it.
function go(childId: string): void {
  location.replace(`#/child/${childId}`);
  nav.hash = location.hash;
  resetDraft();
}

// Fill the form for the address that is open now.
function resetDraft(): void {
  const route = parseRoute(location.hash);
  draft.kind = "gets";
  draft.what = "";
  draft.amount = "";
  draft.error = false;
  if (route.name === "entry") {
    const child = findChild(route.child);
    const entry = child ? findEntry(child, route.entry) : undefined;
    if (entry) {
      draft.kind = entry.cents < 0 ? "spends" : "gets";
      draft.what = entry.text;
      draft.amount = plain(entry.cents);
    }
  }
}

// ---- actions ----

function addChild(): void {
  const name = newChild.name.trim();
  if (!name) return;
  if (data.children.some(c => c.name === name)) return;
  data.children.push({ id: newId(), name, entries: [] });
  newChild.name = "";
}

function saveEntry(childId: string, entryId: string | undefined): void {
  const text = draft.what.trim();
  const cents = parseAmount(draft.amount);
  if (!text || cents === null) {
    draft.error = true;
    return;
  }
  const child = findChild(childId);
  if (!child) return;
  const value = draft.kind === "spends" ? -cents : cents;
  if (entryId === undefined) {
    child.entries.unshift({ id: newId(), text, cents: value });
  } else {
    const entry = findEntry(child, entryId);
    if (entry) {
      entry.text = text;
      entry.cents = value;
    }
  }
  go(childId);
}

function removeEntry(childId: string, entryId: string): void {
  const child = findChild(childId);
  if (!child) return;
  const index = child.entries.findIndex(e => e.id === entryId);
  if (index >= 0) child.entries.splice(index, 1);
}

// ---- views ----

function entryRow(child: Child, entry: Entry) {
  return html`<li key=${entry.id}>
    ${entry.text} <span>${signed(entry.cents)}</span>
    <a href=${`#/child/${child.id}/entry/${entry.id}`}>Change</a>
    <button @click=${() => removeEntry(child.id, entry.id)}>Remove</button>
  </li>`;
}

function allView() {
  const total = data.children.reduce((sum, c) => sum + balance(c), 0);
  return html`
    <form @submit=${addChild}>
      <label>New child <input value=${bind(newChild, "name")} /></label>
      <button>Add</button>
    </form>
    <ul aria-label="Children">
      ${data.children.map(
        c => html`<li key=${c.id}><a href=${`#/child/${c.id}`}>${c.name}</a> <span>${money(balance(c))}</span></li>`,
      )}
    </ul>
    <p>All together: ${money(total)}</p>
  `;
}

function childView(child: Child) {
  return html`
    <p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <p>Balance: ${money(balance(child))}</p>
    <p><a href=${`#/child/${child.id}/new`}>New entry</a></p>
    <ul aria-label="Entries">
      ${child.entries.map(e => entryRow(child, e))}
    </ul>
  `;
}

function formView(child: Child, entry: Entry | undefined) {
  return html`
    <p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <form @submit=${() => saveEntry(child.id, entry?.id)}>
      <label><input type="radio" name="kind" .checked=${draft.kind === "gets"} @change=${() => { draft.kind = "gets"; }} /> Gets</label>
      <label><input type="radio" name="kind" .checked=${draft.kind === "spends"} @change=${() => { draft.kind = "spends"; }} /> Spends</label>
      <label>What for <input value=${bind(draft, "what")} /></label>
      <label>Amount <input value=${bind(draft, "amount")} inputmode="decimal" /></label>
      ${draft.error ? html`<p>Please fill in both fields</p>` : null}
      <button>Save</button>
      <button type="button" @click=${() => go(child.id)}>Cancel</button>
    </form>
  `;
}

function missing() {
  return html`<p>There is nothing here</p>
    <p><a href="#/">All children</a></p>`;
}

// ---- start ----

window.addEventListener("hashchange", () => {
  nav.hash = location.hash;
  resetDraft();
});

resetDraft();

mount("#app", () => {
  const route = parseRoute(nav.hash);
  if (route.name === "all") return allView();
  if (route.name === "child") {
    const child = findChild(route.child);
    return child ? childView(child) : missing();
  }
  if (route.name === "new") {
    const child = findChild(route.child);
    return child ? formView(child, undefined) : missing();
  }
  if (route.name === "entry") {
    const child = findChild(route.child);
    const entry = child ? findEntry(child, route.entry) : undefined;
    return child && entry ? formView(child, entry) : missing();
  }
  return missing();
});
