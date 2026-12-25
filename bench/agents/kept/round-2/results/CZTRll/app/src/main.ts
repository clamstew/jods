import { store } from "jods";
import { persist } from "jods/persist/local";

// ---------- Data ----------

// Amounts are whole cents: 1250 = $12.50, -250 = -$2.50.
type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

const OLD_KEY = "pocket-money"; // written by the older page; never changed here
const STORE_KEY = "pocket-money-v2"; // what this page saves
const MIGRATED_KEY = "pocket-money-migrated"; // set once, when the old data was taken over

const app = store({ children: [] as Child[] });

let idSeq = 0;
function newId(): string {
  idSeq += 1;
  return Date.now().toString(36) + idSeq.toString(36) + Math.random().toString(36).slice(2, 8);
}

function parseStoredAmount(raw: string): number | null {
  if (!/^-?\d+(\.\d+)?$/.test(raw)) return null;
  const cents = Math.round(Number(raw) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

function parseFormAmount(raw: string): number | null {
  const s = raw.trim();
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

// Reads the old page's data. If anything is damaged, nothing is used.
function readOldData(): Child[] {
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
  if (typeof data !== "object" || data === null || Array.isArray(data)) return [];

  const children: Child[] = [];
  for (const [name, rows] of Object.entries(data)) {
    if (!Array.isArray(rows)) return [];
    const entries: Entry[] = [];
    for (const row of rows) {
      if (
        !Array.isArray(row) ||
        row.length !== 2 ||
        typeof row[0] !== "string" ||
        typeof row[1] !== "string"
      ) {
        return [];
      }
      const cents = parseStoredAmount(row[1]);
      if (cents === null) return [];
      entries.push({ id: newId(), text: row[0], cents });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

// Takes over the old children, but only the first time this page is opened.
function migrateOnce(): void {
  let migrated: string | null;
  try {
    migrated = localStorage.getItem(MIGRATED_KEY);
  } catch {
    return; // storage blocked: nothing to read or save
  }
  if (migrated !== null) return;

  const old = readOldData();
  try {
    localStorage.setItem(MIGRATED_KEY, "1");
  } catch {
    // storage full or blocked: the data is still used in memory
  }
  if (app.children.length === 0 && old.length > 0) {
    app.children = old; // a change, so persist() saves it
  }
}

persist(app, STORE_KEY, {
  validate: (data) => Array.isArray(data.children),
});
migrateOnce();

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

function money(cents: number): string {
  const abs = Math.abs(cents);
  const text = `$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? `-${text}` : text;
}

function signedMoney(cents: number): string {
  return cents > 0 ? `+${money(cents)}` : money(cents);
}

// ---------- Small DOM helper ----------

type Attrs = Record<string, string | boolean | ((event: Event) => void)>;

function h(tag: string, attrs: Attrs = {}, ...kids: (Node | string)[]): HTMLElement {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (typeof value === "function") node.addEventListener(name, value);
    else if (value === true) node.setAttribute(name, "");
    else if (value !== false) node.setAttribute(name, value);
  }
  node.append(...kids);
  return node;
}

// ---------- Routing ----------

type Route =
  | { view: "all" }
  | { view: "child"; child: Child }
  | { view: "new"; child: Child }
  | { view: "entry"; child: Child; entry: Entry }
  | { view: "missing" };

function currentRoute(): Route {
  const parts = location.hash
    .replace(/^#\/?/, "")
    .split("/")
    .filter((p) => p !== "");

  if (parts.length === 0) return { view: "all" };
  if (parts[0] !== "child" || parts.length < 2 || parts.length > 4) return { view: "missing" };

  const child = app.children.find((c) => c.id === parts[1]);
  if (!child) return { view: "missing" };
  if (parts.length === 2) return { view: "child", child };
  if (parts.length === 3 && parts[2] === "new") return { view: "new", child };
  if (parts.length === 4 && parts[2] === "entry") {
    const entry = child.entries.find((e) => e.id === parts[3]);
    if (entry) return { view: "entry", child, entry };
  }
  return { view: "missing" };
}

// replace = true: the current history entry is replaced, so Back does not return to the form.
function go(hash: string, replace = false): void {
  if (replace) history.replaceState(null, "", hash);
  else location.hash = hash;
  render();
}

// ---------- Views ----------

function allChildrenLink(): HTMLElement {
  return h("p", {}, h("a", { href: "#/" }, "All children"));
}

function allView(): HTMLElement {
  const input = h("input", { name: "child", type: "text" }) as HTMLInputElement;

  const form = h(
    "form",
    {
      submit: (e) => {
        e.preventDefault();
        const name = input.value.trim();
        if (name === "") return;
        if (app.children.some((c) => c.name.trim() === name)) return;
        app.children.push({ id: newId(), name, entries: [] });
        input.value = "";
        render();
        document.querySelector<HTMLInputElement>('input[name="child"]')?.focus();
      },
    },
    h("label", {}, "New child ", input),
    " ",
    h("button", { type: "submit" }, "Add"),
  );

  const total = app.children.reduce((sum, c) => sum + balance(c), 0);

  return h(
    "div",
    {},
    h("h1", {}, "Pocket money"),
    h(
      "ul",
      { "aria-label": "Children" },
      ...app.children.map((child) =>
        h(
          "li",
          {},
          h("a", { href: `#/child/${child.id}` }, child.name),
          " ",
          money(balance(child)),
        ),
      ),
    ),
    h("p", {}, `All together: ${money(total)}`),
    form,
  );
}

function childView(child: Child): HTMLElement {
  const newestFirst = [...child.entries].reverse();

  return h(
    "div",
    {},
    allChildrenLink(),
    h("h1", {}, child.name),
    h("p", {}, `Balance: ${money(balance(child))}`),
    h("p", {}, h("a", { href: `#/child/${child.id}/new` }, "New entry")),
    h(
      "ul",
      { "aria-label": "Entries" },
      ...newestFirst.map((entry) =>
        h(
          "li",
          {},
          h("span", {}, entry.text),
          " ",
          h("span", {}, signedMoney(entry.cents)),
          " ",
          h("a", { href: `#/child/${child.id}/entry/${entry.id}` }, "Change"),
          " ",
          h("button", {
            type: "button",
            click: () => {
              child.entries = child.entries.filter((e) => e.id !== entry.id);
            },
          }, "Remove"),
        ),
      ),
    ),
  );
}

// entry === null: a new entry. Otherwise the form changes that entry.
function formView(child: Child, entry: Entry | null): HTMLElement {
  const spends = entry !== null && entry.cents < 0;
  const error = h("p", { role: "alert", class: "error" });

  const form = h(
    "form",
    {
      submit: (e) => {
        e.preventDefault();
        const f = e.target as HTMLFormElement;
        const text = (f.elements.namedItem("text") as HTMLInputElement).value.trim();
        const cents = parseFormAmount((f.elements.namedItem("amount") as HTMLInputElement).value);
        if (text === "" || cents === null) {
          error.textContent = "Please fill in both fields";
          return;
        }
        const kind = (f.elements.namedItem("kind") as RadioNodeList).value;
        const signed = kind === "spends" ? -cents : cents;
        if (entry === null) {
          child.entries.push({ id: newId(), text, cents: signed });
        } else {
          entry.text = text;
          entry.cents = signed;
        }
        go(`#/child/${child.id}`, true);
      },
    },
    h("label", {}, h("input", { type: "radio", name: "kind", value: "gets", checked: !spends }), " Gets"),
    h("label", {}, h("input", { type: "radio", name: "kind", value: "spends", checked: spends }), " Spends"),
    h("label", {}, "What for ", h("input", { name: "text", type: "text", value: entry?.text ?? "" })),
    h(
      "label",
      {},
      "Amount ",
      h("input", {
        name: "amount",
        type: "text",
        inputmode: "decimal",
        value: entry ? (Math.abs(entry.cents) / 100).toFixed(2) : "",
      }),
    ),
    error,
    h("button", { type: "submit" }, "Save"),
    " ",
    h("button", { type: "button", click: () => go(`#/child/${child.id}`, true) }, "Cancel"),
  );

  return h("div", {}, allChildrenLink(), h("h1", {}, child.name), form);
}

function missingView(): HTMLElement {
  return h("div", {}, h("p", {}, "There is nothing here"), allChildrenLink());
}

// ---------- Render ----------

const root = document.querySelector<HTMLElement>("#app")!;

function render(): void {
  const route = currentRoute();
  let view: HTMLElement;
  switch (route.view) {
    case "all":
      view = allView();
      break;
    case "child":
      view = childView(route.child);
      break;
    case "new":
      view = formView(route.child, null);
      break;
    case "entry":
      view = formView(route.child, route.entry);
      break;
    case "missing":
      view = missingView();
      break;
  }
  root.replaceChildren(view);
}

app.subscribe(render);
window.addEventListener("hashchange", render);
render();
