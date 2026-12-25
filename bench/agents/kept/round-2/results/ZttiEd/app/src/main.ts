import { store } from "jods";
import { persist } from "jods/persist/local";
import { html, render } from "jods/html";

// ---------- Data ----------

// Amounts are whole cents, signed: + the child gets, - the child spends.
// Entries are kept oldest first; the page shows the newest first.
type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };
type Kind = "gets" | "spends";

const KEY = "pocket-money-v2"; // the new page's own key
const OLD_KEY = "pocket-money"; // read once, never written
const app = document.querySelector<HTMLDivElement>("#app")!;

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// Signed decimal text such as "5.00" or "-2.50". Returns cents, or null.
function toCents(text: string): number | null {
  const t = text.trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

function isChild(v: any): v is Child {
  return (
    typeof v === "object" &&
    v !== null &&
    typeof v.id === "string" &&
    typeof v.name === "string" &&
    Array.isArray(v.entries) &&
    v.entries.every(
      (e: any) =>
        typeof e === "object" &&
        e !== null &&
        typeof e.id === "string" &&
        typeof e.text === "string" &&
        Number.isSafeInteger(e.cents),
    )
  );
}

// Takes over the old page's data. Damaged data gives no children at all.
function importOld(): Child[] {
  let raw: string | null;
  try {
    raw = localStorage.getItem(OLD_KEY);
  } catch {
    return [];
  }
  if (raw === null) return [];
  try {
    const old = JSON.parse(raw);
    if (typeof old !== "object" || old === null || Array.isArray(old)) return [];
    const children: Child[] = [];
    for (const [name, list] of Object.entries(old)) {
      if (!Array.isArray(list)) return [];
      const entries: Entry[] = [];
      for (const pair of list) {
        if (
          !Array.isArray(pair) ||
          pair.length !== 2 ||
          typeof pair[0] !== "string" ||
          typeof pair[1] !== "string"
        )
          return [];
        const cents = toCents(pair[1]);
        if (cents === null) return [];
        entries.push({ id: newId(), text: pair[0], cents });
      }
      children.push({ id: newId(), name, entries });
    }
    return children;
  } catch {
    return [];
  }
}

// On the first open, the old data is copied under the new key. After that the
// new key exists, so the old data is never looked at again.
let initial: Child[] = [];
let hasNew: boolean;
try {
  hasNew = localStorage.getItem(KEY) !== null;
} catch {
  hasNew = true;
}
if (!hasNew) {
  initial = importOld();
  try {
    localStorage.setItem(KEY, JSON.stringify({ children: initial }));
  } catch {
    // Storage is not available: the data stays in memory only.
  }
}

const data = store({ children: initial });
persist(data, KEY, {
  validate: (s: any) => Array.isArray(s?.children) && s.children.every(isChild),
});

// Form and field values. Kept here, so a re-render does not lose what was typed.
const ui = store({
  newName: "",
  kind: "gets" as Kind,
  text: "",
  amount: "",
  error: "",
});

// ---------- Helpers ----------

function money(cents: number): string {
  const abs = Math.abs(cents);
  const sign = cents < 0 ? "-" : "";
  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

function signedMoney(cents: number): string {
  return (cents > 0 ? "+" : "") + money(cents);
}

const balance = (c: Child) => c.entries.reduce((sum, e) => sum + e.cents, 0);
const findChild = (id: string) => data.children.find(c => c.id === id);
const findEntry = (cid: string, eid: string) =>
  findChild(cid)?.entries.find(e => e.id === eid);
const inputValue = (e: Event) => (e.target as HTMLInputElement).value;

// ---------- Routing ----------

type Route =
  | { view: "all" }
  | { view: "child"; child: string }
  | { view: "new"; child: string }
  | { view: "entry"; child: string; entry: string }
  | { view: "missing" };

function parseHash(hash: string): Route {
  const parts = hash.replace(/^#/, "").split("/");
  if (parts[0] === "") parts.shift();
  if (parts.length > 0 && parts[parts.length - 1] === "") parts.pop();

  let seg: string[];
  try {
    seg = parts.map(p => decodeURIComponent(p));
  } catch {
    return { view: "missing" };
  }

  if (seg.length === 0) return { view: "all" };
  if (seg[0] !== "child" || seg.length < 2) return { view: "missing" };
  if (seg.length === 2) return { view: "child", child: seg[1] };
  if (seg.length === 3 && seg[2] === "new") return { view: "new", child: seg[1] };
  if (seg.length === 4 && seg[2] === "entry")
    return { view: "entry", child: seg[1], entry: seg[3] };
  return { view: "missing" };
}

// Replaces the current history entry, so "Back" does not lead to the form again.
function go(hash: string) {
  location.replace(hash);
}

// ---------- Actions ----------

function addChild(e: Event) {
  e.preventDefault();
  const name = ui.newName.trim();
  if (name !== "" && !data.children.some(c => c.name === name)) {
    data.children = [...data.children, { id: newId(), name, entries: [] }];
    ui.newName = "";
  }
  draw();
}

function removeEntry(cid: string, eid: string) {
  data.children = data.children.map(c =>
    c.id === cid ? { ...c, entries: c.entries.filter(e => e.id !== eid) } : c,
  );
  draw();
}

function saveEntry(e: Event, cid: string, eid: string | null) {
  e.preventDefault();
  const text = ui.text.trim();
  // A sign is not allowed in the field: the radio buttons decide the sign.
  const amount = /^[+-]/.test(ui.amount.trim()) ? null : toCents(ui.amount);
  if (text === "" || amount === null || amount <= 0) {
    ui.error = "Please fill in both fields";
    draw();
    return;
  }
  const cents = ui.kind === "spends" ? -amount : amount;
  if (findChild(cid)) {
    if (eid === null) {
      data.children = data.children.map(c =>
        c.id === cid
          ? { ...c, entries: [...c.entries, { id: newId(), text, cents }] }
          : c,
      );
    } else {
      data.children = data.children.map(c =>
        c.id !== cid
          ? c
          : {
              ...c,
              entries: c.entries.map(en =>
                en.id === eid ? { ...en, text, cents } : en,
              ),
            },
      );
    }
  }
  ui.error = "";
  go(`#/child/${cid}`);
}

// Fills the form for the current address. Only runs when the address changes.
function loadForm() {
  const r = parseHash(location.hash);
  ui.error = "";
  ui.kind = "gets";
  ui.text = "";
  ui.amount = "";
  if (r.view === "entry") {
    const en = findEntry(r.child, r.entry);
    if (en) {
      ui.kind = en.cents < 0 ? "spends" : "gets";
      ui.text = en.text;
      ui.amount = (Math.abs(en.cents) / 100).toFixed(2);
    }
  }
}

// ---------- Views ----------

const allLink = () => html`<p><a href="#/">All children</a></p>`;

function allView() {
  const total = data.children.reduce((sum, c) => sum + balance(c), 0);
  return html`
    <h1>Pocket money</h1>
    <ul aria-label="Children">
      ${data.children.map(
        c => html`<li key=${c.id}>
          <a href=${"#/child/" + c.id}>${c.name}</a> ${money(balance(c))}
        </li>`,
      )}
    </ul>
    <p>All together: ${money(total)}</p>
    <form @submit=${addChild}>
      <label for="new-child">New child</label>
      <input id="new-child" .value=${ui.newName}
        @input=${(e: Event) => { ui.newName = inputValue(e); }} />
      <button>Add</button>
    </form>
  `;
}

function childView(c: Child) {
  return html`
    <h1>${c.name}</h1>
    <p>Balance: ${money(balance(c))}</p>
    <p><a href=${"#/child/" + c.id + "/new"}>New entry</a></p>
    <ul aria-label="Entries">
      ${[...c.entries].reverse().map(
        en => html`<li key=${en.id}>
          ${en.text} <span>${signedMoney(en.cents)}</span>
          <a href=${"#/child/" + c.id + "/entry/" + en.id}>Change</a>
          <button type="button" @click=${() => removeEntry(c.id, en.id)}>Remove</button>
        </li>`,
      )}
    </ul>
    ${allLink()}
  `;
}

function formView(cid: string, eid: string | null) {
  return html`
    <h1>${eid === null ? "New entry" : "Change entry"}</h1>
    <form @submit=${(e: Event) => saveEntry(e, cid, eid)}>
      <div>
        <input type="radio" id="gets" name="kind" .checked=${ui.kind === "gets"}
          @change=${() => { ui.kind = "gets"; draw(); }} />
        <label for="gets">Gets</label>
        <input type="radio" id="spends" name="kind" .checked=${ui.kind === "spends"}
          @change=${() => { ui.kind = "spends"; draw(); }} />
        <label for="spends">Spends</label>
      </div>
      <div>
        <label for="what-for">What for</label>
        <input id="what-for" .value=${ui.text}
          @input=${(e: Event) => { ui.text = inputValue(e); }} />
      </div>
      <div>
        <label for="amount">Amount</label>
        <input id="amount" inputmode="decimal" .value=${ui.amount}
          @input=${(e: Event) => { ui.amount = inputValue(e); }} />
      </div>
      <button>Save</button>
      <button type="button" @click=${() => go(`#/child/${cid}`)}>Cancel</button>
      ${ui.error !== "" && html`<p role="alert">${ui.error}</p>`}
    </form>
    ${allLink()}
  `;
}

function missingView() {
  return html`
    <h1>There is nothing here</h1>
    ${allLink()}
  `;
}

function view() {
  const r = parseHash(location.hash);
  switch (r.view) {
    case "all":
      return allView();
    case "child": {
      const c = findChild(r.child);
      return c ? childView(c) : missingView();
    }
    case "new": {
      const c = findChild(r.child);
      return c ? formView(c.id, null) : missingView();
    }
    case "entry": {
      const c = findChild(r.child);
      return c && findEntry(c.id, r.entry) ? formView(c.id, r.entry) : missingView();
    }
    default:
      return missingView();
  }
}

function draw() {
  render(app, view());
}

// ---------- Start ----------

addEventListener("hashchange", () => {
  loadForm();
  draw();
});
// Another tab changed the saved data.
data.subscribe(() => draw(), { skipInitialCall: true });

loadForm();
draw();
