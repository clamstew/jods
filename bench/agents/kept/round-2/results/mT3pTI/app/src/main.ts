import { store } from "jods";
import { persist } from "jods/persist/local";

// ---------- Data ----------

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };
type State = { children: Child[]; nextId: number };

// The old page uses "pocket-money". That key is only read here, never written.
const OLD_KEY = "pocket-money";
const KEY = "pocket-money-v2";

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isState(d: unknown): d is State {
  if (!isPlainObject(d)) return false;
  if (!Array.isArray(d.children) || typeof d.nextId !== "number") return false;
  return d.children.every(
    (c) =>
      isPlainObject(c) &&
      typeof c.id === "string" &&
      typeof c.name === "string" &&
      Array.isArray(c.entries) &&
      c.entries.every(
        (e) =>
          isPlainObject(e) &&
          typeof e.id === "string" &&
          typeof e.text === "string" &&
          typeof e.cents === "number" &&
          Number.isFinite(e.cents),
      ),
  );
}

// Reads the old page's data. Damaged data gives no children at all.
function readOld(): State {
  const empty: State = { children: [], nextId: 1 };
  let raw: string | null;
  try {
    raw = localStorage.getItem(OLD_KEY);
  } catch {
    return empty;
  }
  if (raw === null) return empty;

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return empty;
  }
  if (!isPlainObject(data)) return empty;

  let n = 1;
  const children: Child[] = [];
  for (const [name, rows] of Object.entries(data)) {
    if (!Array.isArray(rows)) return empty;
    const entries: Entry[] = [];
    for (const row of rows) {
      if (
        !Array.isArray(row) ||
        row.length !== 2 ||
        typeof row[0] !== "string" ||
        typeof row[1] !== "string"
      ) {
        return empty;
      }
      const text = row[0];
      const amount = row[1].trim();
      if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(amount)) return empty;
      const cents = Math.round(Number(amount) * 100);
      if (!Number.isFinite(cents)) return empty;
      entries.push({ id: `e${n++}`, text, cents });
    }
    children.push({ id: `c${n++}`, name, entries });
  }
  return { children, nextId: n };
}

// On the first open only, the old data is taken over and saved under the new key.
// After that, the new key is used alone.
function initialState(): State {
  let hasNew: boolean;
  try {
    hasNew = localStorage.getItem(KEY) !== null;
  } catch {
    return { children: [], nextId: 1 };
  }
  if (hasNew) return { children: [], nextId: 1 };

  const migrated = readOld();
  try {
    localStorage.setItem(KEY, JSON.stringify(migrated));
  } catch {
    // Storage blocked or full: the page still works, without saving.
  }
  return migrated;
}

const state = store<State>(initialState());
persist(state, KEY, { validate: (data) => isState(data) });

function findChild(id: string): Child | undefined {
  return state.children.find((c) => c.id === id);
}

function newId(prefix: string): string {
  const id = `${prefix}${state.nextId}`;
  state.nextId += 1;
  return id;
}

function sum(c: Child): number {
  return c.entries.reduce((total, e) => total + e.cents, 0);
}

// ---------- Money formatting ----------

function plainAmount(cents: number): string {
  const abs = Math.abs(cents);
  return `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

// "$12.50" or "-$2.50"
function fmt(cents: number): string {
  return `${cents < 0 ? "-" : ""}$${plainAmount(cents)}`;
}

// "+$5.00", "-$2.50"
function signed(cents: number): string {
  return `${cents > 0 ? "+" : ""}${fmt(cents)}`;
}

// Returns cents above 0, or null.
function parseAmount(s: string): number | null {
  const t = s.trim();
  if (!/^\+?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return Number.isFinite(cents) && cents > 0 ? cents : null;
}

// ---------- Routing ----------

type Route =
  | { name: "list" }
  | { name: "child"; id: string }
  | { name: "new"; id: string }
  | { name: "edit"; id: string; entryId: string }
  | { name: "missing" };

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function parseRoute(hash: string): Route {
  const parts = hash
    .replace(/^#/, "")
    .split("/")
    .filter((p) => p !== "")
    .map(safeDecode);

  if (parts.length === 0) return { name: "list" };
  if (parts[0] !== "child" || parts.length < 2) return { name: "missing" };

  const id = parts[1];
  if (parts.length === 2) return { name: "child", id };
  if (parts.length === 3 && parts[2] === "new") return { name: "new", id };
  if (parts.length === 4 && parts[2] === "entry") {
    return { name: "edit", id, entryId: parts[3] };
  }
  return { name: "missing" };
}

// Replaces the current history entry, so that "Back" does not show the form again.
function goTo(hash: string): void {
  history.replaceState(null, "", hash);
  render();
}

// ---------- DOM helpers ----------

type Kid = Node | string | false | null | undefined;

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | boolean> = {},
  ...kids: Kid[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false) continue;
    node.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids) {
    if (kid !== false && kid != null && kid !== "") node.append(kid);
  }
  return node;
}

function allChildrenLink(): HTMLAnchorElement {
  return h("a", { href: "#/" }, "All children");
}

// ---------- Views ----------

function listView(): Node {
  const input = h("input", { id: "new-child", type: "text" });
  const form = h(
    "form",
    {},
    h("label", { for: "new-child" }, "New child"),
    " ",
    input,
    " ",
    h("button", { type: "submit" }, "Add"),
  );
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    addChild(input.value);
  });

  const list = h(
    "ul",
    { "aria-label": "Children" },
    ...state.children.map((c) =>
      h(
        "li",
        {},
        h("a", { href: `#/child/${c.id}` }, c.name),
        ` ${fmt(sum(c))}`,
      ),
    ),
  );

  const total = state.children.reduce((t, c) => t + sum(c), 0);

  return h(
    "div",
    {},
    h("h1", {}, "Pocket money"),
    list,
    h("p", {}, `All together: ${fmt(total)}`),
    form,
  );
}

function addChild(raw: string): void {
  const name = raw.trim();
  if (name === "") return;
  if (state.children.some((c) => c.name === name)) return;
  state.children.push({ id: newId("c"), name, entries: [] });
}

function childView(c: Child): Node {
  const entries = [...c.entries].reverse(); // newest first

  const list = h(
    "ul",
    { "aria-label": "Entries" },
    ...entries.map((e) => {
      const remove = h("button", { type: "button" }, "Remove");
      remove.addEventListener("click", () => {
        const i = c.entries.findIndex((x) => x.id === e.id);
        if (i >= 0) c.entries.splice(i, 1);
      });
      return h(
        "li",
        {},
        h("span", {}, e.text),
        " ",
        h("span", {}, signed(e.cents)),
        " ",
        h("a", { href: `#/child/${c.id}/entry/${e.id}` }, "Change"),
        " ",
        remove,
      );
    }),
  );

  return h(
    "div",
    {},
    h("h1", {}, c.name),
    h("p", {}, `Balance: ${fmt(sum(c))}`),
    h("p", {}, h("a", { href: `#/child/${c.id}/new` }, "New entry")),
    list,
    h("p", {}, allChildrenLink()),
  );
}

function formView(c: Child, e: Entry | null): Node {
  const gets = h("input", {
    type: "radio",
    name: "kind",
    value: "gets",
    checked: e === null || e.cents >= 0,
  });
  const spends = h("input", {
    type: "radio",
    name: "kind",
    value: "spends",
    checked: e !== null && e.cents < 0,
  });
  const what = h("input", {
    id: "what",
    type: "text",
    value: e ? e.text : "",
  });
  const amount = h("input", {
    id: "amount",
    type: "text",
    inputmode: "decimal",
    value: e ? plainAmount(e.cents) : "",
  });

  const save = h("button", { type: "submit" }, "Save");
  const cancel = h("button", { type: "button" }, "Cancel");
  cancel.addEventListener("click", () => goTo(`#/child/${c.id}`));

  const form = h(
    "form",
    {},
    h(
      "p",
      {},
      h("label", {}, gets, " Gets"),
      " ",
      h("label", {}, spends, " Spends"),
    ),
    h("p", {}, h("label", { for: "what" }, "What for"), " ", what),
    h("p", {}, h("label", { for: "amount" }, "Amount"), " ", amount),
    h("p", {}, save, " ", cancel),
  );

  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const text = what.value.trim();
    const cents = parseAmount(amount.value);
    if (text === "" || cents === null) {
      form.querySelector(".error")?.remove();
      form.append(
        h("p", { class: "error", role: "alert" }, "Please fill in both fields"),
      );
      return;
    }

    // The child or entry may have been removed in the meantime.
    const current = findChild(c.id);
    if (!current) {
      render();
      return;
    }
    const value = spends.checked ? -cents : cents;

    if (e) {
      const entry = current.entries.find((x) => x.id === e.id);
      if (!entry) {
        render();
        return;
      }
      entry.text = text;
      entry.cents = value;
    } else {
      current.entries.push({ id: newId("e"), text, cents: value });
    }
    goTo(`#/child/${c.id}`);
  });

  return h(
    "div",
    {},
    h("h1", {}, c.name),
    form,
    h("p", {}, allChildrenLink()),
  );
}

function missingView(): Node {
  return h(
    "div",
    {},
    h("p", {}, "There is nothing here"),
    h("p", {}, allChildrenLink()),
  );
}

// ---------- Rendering ----------

const app = document.querySelector<HTMLDivElement>("#app")!;

function view(route: Route): Node {
  if (route.name === "list") return listView();
  if (route.name === "missing") return missingView();

  const c = findChild(route.id);
  if (!c) return missingView();

  if (route.name === "child") return childView(c);
  if (route.name === "new") return formView(c, null);

  const e = c.entries.find((x) => x.id === route.entryId);
  if (!e) return missingView();
  return formView(c, e);
}

function render(): void {
  app.replaceChildren(view(parseRoute(location.hash)));
}

function isFormRoute(): boolean {
  const r = parseRoute(location.hash);
  return r.name === "new" || r.name === "edit";
}

// Re-render when data changes, but not on the form, so typed text is kept.
state.subscribe(() => {
  if (!isFormRoute()) render();
});

window.addEventListener("hashchange", render);
render();
