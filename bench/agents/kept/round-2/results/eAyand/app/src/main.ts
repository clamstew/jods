import { store } from "jods";
import { html, render, type HtmlResult } from "jods/html";
import { persist } from "jods/persist/local";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };
type Route =
  | { kind: "home" }
  | { kind: "missing" }
  | { kind: "child"; cid: string }
  | { kind: "new"; cid: string }
  | { kind: "entry"; cid: string; eid: string };

// The old page keeps using OLD_KEY, so this page never writes to it.
const OLD_KEY = "pocket-money";
const NEW_KEY = "pocket-money-v2";

const data = store({ children: [] as Child[] });
const ui = store({
  hash: location.hash,
  newChild: "",
  draftText: "",
  draftAmount: "",
  draftGets: true,
  draftError: false,
});

const app = document.querySelector<HTMLDivElement>("#app")!;

// ---------- ids and money ----------

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function dollars(cents: number): string {
  const a = Math.abs(cents);
  return `$${Math.floor(a / 100)}.${String(a % 100).padStart(2, "0")}`;
}
const money = (cents: number) => (cents < 0 ? "-" : "") + dollars(cents);
const signed = (cents: number) => (cents < 0 ? "-" : "+") + dollars(cents);
const plainAmount = (cents: number) => dollars(cents).slice(1);

const balance = (child: Child) => child.entries.reduce((sum, e) => sum + e.cents, 0);

// What the user types: dollars, above 0, at most 2 decimals. Returns cents or null.
function parseDollars(s: string): number | null {
  const m = /^(\d{0,9})(?:\.(\d{0,2}))?$/.exec(s.trim());
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return cents > 0 ? cents : null;
}

// What the old page saved: "5.00", "-2.50". Returns signed cents or null.
function parseSigned(s: string): number | null {
  const m = /^(-?)(\d{1,9})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const cents = Number(m[2]) * 100 + Number((m[3] ?? "").padEnd(2, "0"));
  return m[1] ? -cents : cents;
}

// ---------- reading the old page's data, keeping key order ----------
// JSON.parse puts keys like "2024" first, so the order is read by hand.

type Json = null | boolean | number | string | Json[] | Map<string, Json>;

function parseJson(text: string): Json {
  let i = 0;
  const ws = () => {
    while (i < text.length && /\s/.test(text[i])) i++;
  };
  const str = (): string => {
    const m = /"(?:[^"\\\u0000-\u001f]|\\.)*"/y;
    m.lastIndex = i;
    const r = m.exec(text);
    if (!r) throw new SyntaxError("bad string");
    i += r[0].length;
    return JSON.parse(r[0]) as string;
  };
  const value = (): Json => {
    ws();
    const c = text[i];
    if (c === "{") {
      i++;
      const map = new Map<string, Json>();
      ws();
      if (text[i] === "}") {
        i++;
        return map;
      }
      for (;;) {
        ws();
        const key = str();
        ws();
        if (text[i] !== ":") throw new SyntaxError("expected :");
        i++;
        map.set(key, value());
        ws();
        if (text[i] === ",") {
          i++;
        } else if (text[i] === "}") {
          i++;
          return map;
        } else {
          throw new SyntaxError("expected , or }");
        }
      }
    }
    if (c === "[") {
      i++;
      const list: Json[] = [];
      ws();
      if (text[i] === "]") {
        i++;
        return list;
      }
      for (;;) {
        list.push(value());
        ws();
        if (text[i] === ",") {
          i++;
        } else if (text[i] === "]") {
          i++;
          return list;
        } else {
          throw new SyntaxError("expected , or ]");
        }
      }
    }
    if (c === '"') return str();
    const m = /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/y;
    m.lastIndex = i;
    const r = m.exec(text);
    if (!r) throw new SyntaxError("bad value");
    i += r[0].length;
    return JSON.parse(r[0]) as Json;
  };
  const result = value();
  ws();
  if (i !== text.length) throw new SyntaxError("trailing text");
  return result;
}

// Children of the old page, in its order. Anything damaged gives [] for the whole thing.
function takeOverOld(): Child[] {
  let raw: string | null;
  try {
    raw = localStorage.getItem(OLD_KEY);
  } catch {
    return [];
  }
  if (raw === null) return [];
  try {
    const parsed = parseJson(raw);
    if (!(parsed instanceof Map)) return [];
    const children: Child[] = [];
    for (const [name, list] of parsed) {
      if (!Array.isArray(list)) return [];
      const entries: Entry[] = [];
      for (const pair of list) {
        if (!Array.isArray(pair) || pair.length !== 2) return [];
        const [text, amount] = pair;
        if (typeof text !== "string" || typeof amount !== "string") return [];
        const cents = parseSigned(amount);
        if (cents === null) return [];
        entries.push({ id: newId(), text, cents });
      }
      children.push({ id: newId(), name, entries });
    }
    return children;
  } catch {
    return [];
  }
}

function isStored(value: any): boolean {
  return (
    value !== null &&
    typeof value === "object" &&
    Array.isArray(value.children) &&
    value.children.every(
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

// ---------- routes ----------

function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, "");
  if (path === "" || path === "/") return { kind: "home" };
  let m = /^\/child\/([^/]+)$/.exec(path);
  if (m) return { kind: "child", cid: m[1] };
  m = /^\/child\/([^/]+)\/new$/.exec(path);
  if (m) return { kind: "new", cid: m[1] };
  m = /^\/child\/([^/]+)\/entry\/([^/]+)$/.exec(path);
  if (m) return { kind: "entry", cid: m[1], eid: m[2] };
  return { kind: "missing" };
}

const findChild = (cid: string) => data.children.find((c) => c.id === cid);
const findEntry = (cid: string, eid: string) => findChild(cid)?.entries.find((e) => e.id === eid);

// ---------- actions ----------

function addChild(e: Event) {
  e.preventDefault();
  const name = ui.newChild.trim();
  if (name === "" || data.children.some((c) => c.name === name)) return;
  data.children.push({ id: newId(), name, entries: [] });
  ui.newChild = "";
  draw();
}

function removeEntry(cid: string, eid: string) {
  const child = findChild(cid);
  const i = child ? child.entries.findIndex((e) => e.id === eid) : -1;
  if (child && i >= 0) child.entries.splice(i, 1);
  draw();
}

// Save: a new entry is added at the end, a changed one keeps its place.
// Then location.replace, so that Back does not lead to the form again.
function save(cid: string, eid: string | null) {
  const text = ui.draftText.trim();
  const cents = parseDollars(ui.draftAmount);
  if (text === "" || cents === null) {
    ui.draftError = true;
    return;
  }
  const amount = ui.draftGets ? cents : -cents;
  const child = findChild(cid);
  if (child) {
    if (eid === null) {
      child.entries.push({ id: newId(), text, cents: amount });
    } else {
      const entry = child.entries.find((e) => e.id === eid);
      if (entry) {
        entry.text = text;
        entry.cents = amount;
      }
    }
  }
  location.replace(`#/child/${cid}`);
  draw();
}

function cancel(cid: string) {
  location.replace(`#/child/${cid}`);
}

// Fill the form for the current address: blank for a new entry, the saved values for a changed one.
function startDraft() {
  const r = parseRoute(location.hash);
  const entry = r.kind === "entry" ? findEntry(r.cid, r.eid) : undefined;
  ui.draftText = entry?.text ?? "";
  ui.draftAmount = entry ? plainAmount(entry.cents) : "";
  ui.draftGets = entry ? entry.cents >= 0 : true;
  ui.draftError = false;
}

// ---------- views ----------

function homeView(): HtmlResult {
  const total = data.children.reduce((sum, c) => sum + balance(c), 0);
  return html`<h1>Pocket money</h1>
    <ul aria-label="Children">
      ${data.children.map(
        (c) =>
          html`<li key=${c.id}><a href=${`#/child/${c.id}`}>${c.name}</a> ${money(balance(c))}</li>`,
      )}
    </ul>
    <p>All together: ${money(total)}</p>
    <form @submit=${addChild}>
      <label>New child
        <input .value=${ui.newChild} @input=${(e: Event) => (ui.newChild = (e.target as HTMLInputElement).value)} />
      </label>
      <button>Add</button>
    </form>`;
}

function childView(child: Child): HtmlResult {
  const entries = [...child.entries].reverse();
  return html`<p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <p>Balance: ${money(balance(child))}</p>
    <p><a href=${`#/child/${child.id}/new`}>New entry</a></p>
    <ul aria-label="Entries">
      ${entries.map(
        (e) =>
          html`<li key=${e.id}>${e.text} ${signed(e.cents)}
            <a href=${`#/child/${child.id}/entry/${e.id}`}>Change</a>
            <button type="button" @click=${() => removeEntry(child.id, e.id)}>Remove</button></li>`,
      )}
    </ul>`;
}

function formView(child: Child, entryId: string | null): HtmlResult {
  return html`<p><a href="#/">All children</a></p>
    <h1>${child.name}</h1>
    <form @submit=${(e: Event) => {
      e.preventDefault();
      save(child.id, entryId);
    }}>
      <p>
        <label><input type="radio" name="kind" .checked=${ui.draftGets} @change=${() => (ui.draftGets = true)} /> Gets</label>
        <label><input type="radio" name="kind" .checked=${!ui.draftGets} @change=${() => (ui.draftGets = false)} /> Spends</label>
      </p>
      <p><label>What for <input .value=${ui.draftText} @input=${(e: Event) => (ui.draftText = (e.target as HTMLInputElement).value)} /></label></p>
      <p><label>Amount <input inputmode="decimal" .value=${ui.draftAmount} @input=${(e: Event) => (ui.draftAmount = (e.target as HTMLInputElement).value)} /></label></p>
      ${ui.draftError && html`<p class="error">Please fill in both fields</p>`}
      <p>
        <button>Save</button>
        <button type="button" @click=${() => cancel(child.id)}>Cancel</button>
      </p>
    </form>`;
}

function missingView(): HtmlResult {
  return html`<p>There is nothing here</p>
    <p><a href="#/">All children</a></p>`;
}

function view(): HtmlResult {
  const r = parseRoute(ui.hash);
  if (r.kind === "home") return homeView();
  if (r.kind === "missing") return missingView();
  const child = findChild(r.cid);
  if (!child) return missingView();
  if (r.kind === "child") return childView(child);
  if (r.kind === "new") return formView(child, null);
  const entry = child.entries.find((e) => e.id === r.eid);
  return entry ? formView(child, entry.id) : missingView();
}

function draw(): void {
  render(app, view());
}

// ---------- start ----------

// Only when the new key is missing is the old data taken over, and that happens once:
// the new key is saved right after, and the old key is never written.
let fresh = false;
try {
  fresh = localStorage.getItem(NEW_KEY) === null;
} catch {
  fresh = false;
}
persist(data, NEW_KEY, { validate: isStored });
if (fresh) data.children = takeOverOld();

data.subscribe(draw);
ui.subscribe(draw);
addEventListener("hashchange", () => {
  startDraft();
  ui.hash = location.hash;
  draw();
});
startDraft();
draw();
