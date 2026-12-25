import { store } from "jods";
import { html, render, type HtmlResult } from "jods/html";

// ---------- Types ----------

type Kind = "gets" | "spends";
type Entry = { id: string; text: string; cents: number }; // cents < 0 means spent
type Child = { id: string; name: string; entries: Entry[] }; // entries: oldest first
type Route =
  | { name: "all" }
  | { name: "child"; childId: string }
  | { name: "new"; childId: string }
  | { name: "entry"; childId: string; entryId: string }
  | { name: "missing" };
type Draft = { kind: Kind; text: string; amount: string; error: string };

// ---------- Storage ----------

const NEW_KEY = "pocket-money-app"; // what this page saves
const OLD_KEY = "pocket-money"; // what the old page saved; only read, never written

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Full or blocked: the page keeps working without saving.
  }
}

function makeId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function parseSaved(raw: string): Child[] | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(data) || !Array.isArray(data.children)) return null;
  const children: Child[] = [];
  for (const c of data.children as unknown[]) {
    if (!isRecord(c) || typeof c.id !== "string" || typeof c.name !== "string" || !Array.isArray(c.entries)) {
      return null;
    }
    const entries: Entry[] = [];
    for (const e of c.entries as unknown[]) {
      if (
        !isRecord(e) ||
        typeof e.id !== "string" ||
        typeof e.text !== "string" ||
        typeof e.cents !== "number" ||
        !Number.isSafeInteger(e.cents)
      ) {
        return null;
      }
      entries.push({ id: e.id, text: e.text, cents: e.cents });
    }
    children.push({ id: c.id, name: c.name, entries });
  }
  return children;
}

// A JSON object that keeps the order of its keys. JSON.parse would move keys
// like "2024" to the front, and the old page's children must keep their order.
class Ordered {
  pairs: [string, unknown][];
  constructor(pairs: [string, unknown][]) {
    this.pairs = pairs;
  }
}

function parseOrdered(text: string): unknown {
  let i = 0;
  const skip = (): void => {
    while (i < text.length && " \t\n\r".includes(text[i])) i++;
  };
  const str = (): string => {
    const re = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
    re.lastIndex = i;
    const m = re.exec(text);
    if (!m) throw new Error("bad string");
    i += m[0].length;
    return JSON.parse(m[0]) as string;
  };
  const value = (): unknown => {
    skip();
    const c = text[i];
    if (c === "{") {
      i++;
      const pairs: [string, unknown][] = [];
      skip();
      if (text[i] === "}") {
        i++;
        return new Ordered(pairs);
      }
      for (;;) {
        skip();
        const key = str();
        skip();
        if (text[i] !== ":") throw new Error("expected colon");
        i++;
        pairs.push([key, value()]);
        skip();
        if (text[i] === ",") {
          i++;
          continue;
        }
        if (text[i] === "}") {
          i++;
          return new Ordered(pairs);
        }
        throw new Error("bad object");
      }
    }
    if (c === "[") {
      i++;
      const items: unknown[] = [];
      skip();
      if (text[i] === "]") {
        i++;
        return items;
      }
      for (;;) {
        items.push(value());
        skip();
        if (text[i] === ",") {
          i++;
          continue;
        }
        if (text[i] === "]") {
          i++;
          return items;
        }
        throw new Error("bad array");
      }
    }
    if (c === '"') return str();
    const re = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/y;
    re.lastIndex = i;
    const m = re.exec(text);
    if (!m) throw new Error("bad value");
    i += m[0].length;
    return JSON.parse(m[0]);
  };
  const result = value();
  skip();
  if (i !== text.length) throw new Error("trailing text");
  return result;
}

function parseOldAmount(s: string): number | null {
  const t = s.trim();
  if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100) + 0; // + 0 turns -0 into 0
  return Number.isSafeInteger(cents) ? cents : null;
}

// Takes over the old page's data. If anything in it is damaged, nothing is taken.
function importOld(raw: string | null): Child[] {
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = parseOrdered(raw);
  } catch {
    return [];
  }
  if (!(parsed instanceof Ordered)) return [];
  const children: Child[] = [];
  const names = new Set<string>();
  for (const [name, list] of parsed.pairs) {
    if (names.has(name) || !Array.isArray(list)) return [];
    names.add(name);
    const entries: Entry[] = [];
    for (const item of list as unknown[]) {
      if (!Array.isArray(item) || item.length !== 2 || typeof item[0] !== "string" || typeof item[1] !== "string") {
        return [];
      }
      const cents = parseOldAmount(item[1]);
      if (cents === null) return [];
      entries.push({ id: makeId(), text: item[0], cents });
    }
    children.push({ id: makeId(), name, entries });
  }
  return children;
}

// First open: take over the old data, once. Later opens read only the new key.
function loadChildren(): Child[] {
  const saved = readStorage(NEW_KEY);
  if (saved === null) return importOld(readStorage(OLD_KEY));
  const children = parseSaved(saved);
  if (children) return children;
  writeStorage(NEW_KEY + ".backup", saved); // damaged: keep a copy, start without it
  return [];
}

function saveChildren(): void {
  writeStorage(
    NEW_KEY,
    JSON.stringify({
      children: app.children.map(c => ({
        id: c.id,
        name: c.name,
        entries: c.entries.map(e => ({ id: e.id, text: e.text, cents: e.cents })),
      })),
    }),
  );
}

// ---------- Money ----------

function plain(absCents: number): string {
  return `${Math.floor(absCents / 100)}.${String(absCents % 100).padStart(2, "0")}`;
}

function money(cents: number): string {
  return (cents < 0 ? "-$" : "$") + plain(Math.abs(cents));
}

function signed(cents: number): string {
  return (cents > 0 ? "+" : "") + money(cents);
}

function balance(c: Child): number {
  return c.entries.reduce((sum, e) => sum + e.cents, 0);
}

// Dollars typed in the form, as cents. Null if not a number above 0.
function parseAmount(s: string): number | null {
  const t = s.trim();
  if (!/^(\d+(\.\d+)?|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

// ---------- Routing ----------

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#/, "").split("/").filter(p => p !== "").map(safeDecode);
  if (parts.length === 0) return { name: "all" };
  if (parts[0] !== "child" || parts.length < 2) return { name: "missing" };
  const childId = parts[1];
  if (parts.length === 2) return { name: "child", childId };
  if (parts.length === 3 && parts[2] === "new") return { name: "new", childId };
  if (parts.length === 4 && parts[2] === "entry") return { name: "entry", childId, entryId: parts[3] };
  return { name: "missing" };
}

function onRoute(): void {
  const route = parseRoute(location.hash);
  // Set the draft first, so the form never shows the last form's text.
  if (route.name === "new") {
    app.draft = { kind: "gets", text: "", amount: "", error: "" };
  } else if (route.name === "entry") {
    const en = findChild(route.childId)?.entries.find(x => x.id === route.entryId);
    if (en) {
      app.draft = {
        kind: en.cents < 0 ? "spends" : "gets",
        text: en.text,
        amount: plain(Math.abs(en.cents)),
        error: "",
      };
    }
  }
  app.route = route;
}

// After Save or Cancel: replace the form in the history, so Back does not return to it.
function go(hash: string): void {
  location.replace(hash);
  onRoute();
}

// ---------- Actions ----------

function findChild(id: string): Child | undefined {
  return app.children.find(c => c.id === id);
}

function addChild(e: Event): void {
  e.preventDefault();
  const name = app.newName.trim();
  if (name === "") {
    app.newError = "Please type a name";
    return;
  }
  if (app.children.some(c => c.name === name)) {
    app.newError = "A child with this name is already there";
    return;
  }
  app.children.push({ id: makeId(), name, entries: [] });
  app.newName = "";
  app.newError = "";
}

function removeEntry(child: Child, entryId: string): void {
  child.entries = child.entries.filter(e => e.id !== entryId);
}

function saveEntry(e: Event): void {
  e.preventDefault();
  const r = app.route;
  if (r.name !== "new" && r.name !== "entry") return;
  const child = findChild(r.childId);
  if (!child) return;
  const d = app.draft;
  const text = d.text.trim();
  const amount = parseAmount(d.amount);
  if (text === "" || amount === null) {
    d.error = "Please fill in both fields";
    return;
  }
  const cents = d.kind === "spends" ? -amount : amount;
  if (r.name === "new") {
    child.entries.push({ id: makeId(), text, cents });
  } else {
    const entry = child.entries.find(x => x.id === r.entryId);
    if (entry) {
      entry.text = text;
      entry.cents = cents;
    }
  }
  go(`#/child/${child.id}`);
}

function cancelEntry(): void {
  const r = app.route;
  if (r.name === "new" || r.name === "entry") go(`#/child/${r.childId}`);
}

// ---------- Views ----------

function missingView(): HtmlResult {
  return html`
    <p>There is nothing here</p>
    <p><a href="#/">All children</a></p>
  `;
}

function allView(): HtmlResult {
  const total = app.children.reduce((sum, c) => sum + balance(c), 0);
  return html`
    <h1>Pocket money</h1>
    <ul aria-label="Children">
      ${app.children.map(
        c => html`<li key=${c.id}><a href=${"#/child/" + c.id}>${c.name}</a> ${money(balance(c))}</li>`,
      )}
    </ul>
    <form @submit=${addChild}>
      <label for="new-child">New child</label>
      <input
        id="new-child"
        .value=${app.newName}
        @input=${(e: Event) => {
          app.newName = (e.target as HTMLInputElement).value;
        }}
      />
      <button>Add</button>
    </form>
    ${app.newError ? html`<p role="alert">${app.newError}</p>` : null}
    <p>All together: ${money(total)}</p>
  `;
}

function childView(c: Child): HtmlResult {
  const newest = [...c.entries].reverse();
  return html`
    <p><a href="#/">All children</a></p>
    <h1>${c.name}</h1>
    <p>Balance: ${money(balance(c))}</p>
    <p><a href=${"#/child/" + c.id + "/new"}>New entry</a></p>
    <ul aria-label="Entries">
      ${newest.map(
        en => html`<li key=${en.id}>
          ${en.text} ${signed(en.cents)}
          <a href=${"#/child/" + c.id + "/entry/" + en.id}>Change</a>
          <button type="button" @click=${() => removeEntry(c, en.id)}>Remove</button>
        </li>`,
      )}
    </ul>
  `;
}

function formView(c: Child, en: Entry | undefined): HtmlResult {
  const d = app.draft;
  return html`
    <p><a href="#/">All children</a></p>
    <h1>${c.name}</h1>
    <h2>${en ? "Change entry" : "New entry"}</h2>
    <form @submit=${saveEntry}>
      <fieldset>
        <label>
          <input
            type="radio"
            name="kind"
            .checked=${d.kind === "gets"}
            @change=${() => {
              app.draft.kind = "gets";
            }}
          />
          Gets
        </label>
        <label>
          <input
            type="radio"
            name="kind"
            .checked=${d.kind === "spends"}
            @change=${() => {
              app.draft.kind = "spends";
            }}
          />
          Spends
        </label>
      </fieldset>
      <p>
        <label for="what">What for</label>
        <input
          id="what"
          .value=${d.text}
          @input=${(e: Event) => {
            app.draft.text = (e.target as HTMLInputElement).value;
          }}
        />
      </p>
      <p>
        <label for="amount">Amount</label>
        <input
          id="amount"
          inputmode="decimal"
          .value=${d.amount}
          @input=${(e: Event) => {
            app.draft.amount = (e.target as HTMLInputElement).value;
          }}
        />
      </p>
      <button>Save</button>
      <button type="button" @click=${cancelEntry}>Cancel</button>
    </form>
    ${d.error ? html`<p role="alert">${d.error}</p>` : null}
  `;
}

function view(): HtmlResult {
  const r = app.route;
  if (r.name === "all") return allView();
  if (r.name === "child") {
    const c = findChild(r.childId);
    return c ? childView(c) : missingView();
  }
  if (r.name === "new") {
    const c = findChild(r.childId);
    return c ? formView(c, undefined) : missingView();
  }
  if (r.name === "entry") {
    const c = findChild(r.childId);
    const en = c?.entries.find(x => x.id === r.entryId);
    return c && en ? formView(c, en) : missingView();
  }
  return missingView();
}

// ---------- Start ----------

const root = document.querySelector<HTMLDivElement>("#app")!;

const app = store({
  children: loadChildren() as Child[],
  route: { name: "all" } as Route,
  draft: { kind: "gets", text: "", amount: "", error: "" } as Draft,
  newName: "",
  newError: "",
});

app.subscribe(() => saveChildren()); // runs now too: this is also the first save of the new key
app.subscribe(() => render(root, view()));
window.addEventListener("hashchange", onRoute);
onRoute();
