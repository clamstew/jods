import { store } from "jods";
import { persist } from "jods/persist/local";
import { html, render } from "jods/html";
import type { HtmlResult } from "jods/html";

type Entry = { id: string; text: string; amount: number }; // amount in cents, minus = spent
type Child = { id: string; name: string; entries: Entry[] }; // entries: oldest first

const OLD_KEY = "pocket-money"; // written by the old page; this page only reads it, once
const KEY = "pocket-money-v2";

let counter = 0;
function newId(): string {
  counter += 1;
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + counter.toString(36);
}

// ---------- money ----------

/** `$12.50` or `-$2.50` */
function money(cents: number): string {
  const abs = Math.abs(cents);
  const text = `$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? `-${text}` : text;
}

/** `+$5.00` or `-$2.50` */
function signed(cents: number): string {
  return `${cents < 0 ? "-" : "+"}${money(Math.abs(cents))}`;
}

/** `5.00`, for the amount field */
function toDollars(cents: number): string {
  const abs = Math.abs(cents);
  return `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** The amount field: a number above 0, at most cents precision is rounded. Null if not valid. */
function parseDollars(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

/** Old page amounts: "5.00", "-2.50". Null if not valid. */
function parseStoredCents(s: string): number | null {
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const cents = Number(m[2]) * 100 + Number((m[3] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) return null;
  return m[1] ? -cents : cents;
}

function balance(c: Child): number {
  return c.entries.reduce((sum, e) => sum + e.amount, 0);
}

// ---------- storage ----------

/** Can the data of this page be used? */
function isStored(d: any): boolean {
  if (typeof d !== "object" || d === null || typeof d.migrated !== "boolean" || !Array.isArray(d.children)) {
    return false;
  }
  return d.children.every(
    (c: any) =>
      typeof c === "object" &&
      c !== null &&
      typeof c.id === "string" &&
      typeof c.name === "string" &&
      Array.isArray(c.entries) &&
      c.entries.every(
        (e: any) =>
          typeof e === "object" &&
          e !== null &&
          typeof e.id === "string" &&
          typeof e.text === "string" &&
          Number.isSafeInteger(e.amount),
      ),
  );
}

/** The children of the old page, in their order. Null if nothing is there or it is damaged. */
function readOldChildren(): Child[] | null {
  let raw: string | null;
  try {
    raw = localStorage.getItem(OLD_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;

  const children: Child[] = [];
  for (const [name, rows] of Object.entries(parsed)) {
    if (!Array.isArray(rows)) return null;
    const entries: Entry[] = [];
    for (const row of rows) {
      if (
        !Array.isArray(row) ||
        row.length !== 2 ||
        typeof row[0] !== "string" ||
        typeof row[1] !== "string"
      ) {
        return null;
      }
      const amount = parseStoredCents(row[1]);
      if (amount === null) return null;
      entries.push({ id: newId(), text: row[0], amount });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

const data = store({ children: [] as Child[], migrated: false });
persist(data, KEY, { validate: isStored });

// The old page's children are taken over once. After that, this page's data is the truth.
if (!data.migrated) {
  const old = readOldChildren();
  if (old) data.children = old;
  data.migrated = true;
}

// ---------- view state (not saved) ----------

const view = store({
  hash: location.hash,
  newChild: "",
  text: "",
  amount: "",
  kind: "gets" as "gets" | "spends",
  error: false,
});

// ---------- routing ----------

type Route =
  | { page: "list" }
  | { page: "child"; cid: string }
  | { page: "new"; cid: string }
  | { page: "edit"; cid: string; eid: string }
  | { page: "none" };

function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#/, "").split("/").filter((p) => p !== "");
  if (parts.length === 0) return { page: "list" };
  if (parts[0] !== "child" || parts.length < 2) return { page: "none" };
  const cid = parts[1];
  if (parts.length === 2) return { page: "child", cid };
  if (parts.length === 3 && parts[2] === "new") return { page: "new", cid };
  if (parts.length === 4 && parts[2] === "entry") return { page: "edit", cid, eid: parts[3] };
  return { page: "none" };
}

function findChild(cid: string): Child | undefined {
  return data.children.find((c) => c.id === cid);
}

/** Shows the route. A form starts empty, or with what is saved, each time it is opened. */
function syncRoute(hash: string = location.hash): void {
  const route = parseRoute(hash);
  if (route.page === "new") {
    view.text = "";
    view.amount = "";
    view.kind = "gets";
    view.error = false;
  } else if (route.page === "edit") {
    const entry = findChild(route.cid)?.entries.find((e) => e.id === route.eid);
    view.text = entry ? entry.text : "";
    view.amount = entry ? toDollars(entry.amount) : "";
    view.kind = entry && entry.amount < 0 ? "spends" : "gets";
    view.error = false;
  }
  view.hash = hash;
}

/** Leaves a form without keeping it in the history, so "Back" does not lead to it again. */
function goTo(hash: string): void {
  location.replace(hash);
  syncRoute(hash);
}

// ---------- actions ----------

function addChild(): void {
  const name = view.newChild.trim();
  if (name === "" || data.children.some((c) => c.name === name)) return;
  data.children.push({ id: newId(), name, entries: [] });
  view.newChild = "";
}

function removeEntry(cid: string, eid: string): void {
  const c = findChild(cid);
  if (!c) return;
  c.entries = c.entries.filter((e) => e.id !== eid);
}

function saveEntry(cid: string, eid: string | null): void {
  const text = view.text.trim();
  const cents = parseDollars(view.amount);
  if (text === "" || cents === null) {
    view.error = true;
    return;
  }
  const c = findChild(cid);
  if (!c) return;
  const amount = view.kind === "spends" ? -cents : cents;
  if (eid === null) {
    c.entries.push({ id: newId(), text, amount });
  } else {
    const e = c.entries.find((x) => x.id === eid);
    if (!e) return;
    e.text = text;
    e.amount = amount;
  }
  goTo(`#/child/${cid}`);
}

// ---------- pages ----------

const allLink = (): HtmlResult => html`<p><a href="#/">All children</a></p>`;

function nothing(): HtmlResult {
  return html`<p>There is nothing here</p>${allLink()}`;
}

function listPage(): HtmlResult {
  const total = data.children.reduce((sum, c) => sum + balance(c), 0);
  return html`
    <h1>Pocket money</h1>
    <ul aria-label="Children">
      ${data.children.map(
        (c) => html`<li key=${c.id}><a href=${`#/child/${c.id}`}>${c.name}</a> ${money(balance(c))}</li>`,
      )}
    </ul>
    <p>All together: ${money(total)}</p>
    <form @submit=${(ev: Event) => {
      ev.preventDefault();
      addChild();
    }}>
      <label for="new-child">New child</label>
      <input id="new-child" .value=${view.newChild} @input=${(e: any) => {
        view.newChild = e.target.value;
      }} />
      <button>Add</button>
    </form>
  `;
}

function childPage(c: Child): HtmlResult {
  const newest = [...c.entries].reverse();
  return html`
    ${allLink()}
    <h1>${c.name}</h1>
    <p>Balance: ${money(balance(c))}</p>
    <p><a href=${`#/child/${c.id}/new`}>New entry</a></p>
    <ul aria-label="Entries">
      ${newest.map(
        (e) => html`<li key=${e.id}>${e.text} ${signed(e.amount)}
          <a href=${`#/child/${c.id}/entry/${e.id}`}>Change</a>
          <button type="button" @click=${() => removeEntry(c.id, e.id)}>Remove</button></li>`,
      )}
    </ul>
  `;
}

function formPage(cid: string, eid: string | null, title: string): HtmlResult {
  return html`
    ${allLink()}
    <h1>${title}</h1>
    <form @submit=${(ev: Event) => {
      ev.preventDefault();
      saveEntry(cid, eid);
    }}>
      <p>
        <label><input type="radio" name="kind" .checked=${view.kind === "gets"} @change=${() => {
          view.kind = "gets";
        }} /> Gets</label>
        <label><input type="radio" name="kind" .checked=${view.kind === "spends"} @change=${() => {
          view.kind = "spends";
        }} /> Spends</label>
      </p>
      <p>
        <label for="what">What for</label>
        <input id="what" .value=${view.text} @input=${(e: any) => {
          view.text = e.target.value;
        }} />
      </p>
      <p>
        <label for="amount">Amount</label>
        <input id="amount" .value=${view.amount} @input=${(e: any) => {
          view.amount = e.target.value;
        }} />
      </p>
      ${view.error && html`<p>Please fill in both fields</p>`}
      <p>
        <button>Save</button>
        <button type="button" @click=${() => goTo(`#/child/${cid}`)}>Cancel</button>
      </p>
    </form>
  `;
}

function page(): HtmlResult {
  const route = parseRoute(view.hash);
  switch (route.page) {
    case "list":
      return listPage();
    case "child": {
      const c = findChild(route.cid);
      return c ? childPage(c) : nothing();
    }
    case "new": {
      const c = findChild(route.cid);
      return c ? formPage(route.cid, null, "New entry") : nothing();
    }
    case "edit": {
      const c = findChild(route.cid);
      const e = c?.entries.find((x) => x.id === route.eid);
      return c && e ? formPage(route.cid, route.eid, "Change entry") : nothing();
    }
    default:
      return nothing();
  }
}

// ---------- start ----------

const app = document.querySelector<HTMLDivElement>("#app")!;

function draw(): void {
  render(app, page());
}

addEventListener("hashchange", () => syncRoute());
data.subscribe(draw);
view.subscribe(draw);
syncRoute();
