import { store } from "jods";
import { persist } from "jods/persist/local";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

// The new data is kept under its own key. The old page's key is only read, never written.
const KEY = "pocket-money-v2";
const OLD_KEY = "pocket-money";
const MIGRATED_KEY = "pocket-money-v2-migrated";

const app = document.querySelector<HTMLDivElement>("#app")!;
const state = store({ children: [] as Child[] });

type View = { el: HTMLElement; update: () => void };
let current: View | null = null;

type Route =
  | { name: "home" }
  | { name: "child"; childId: string }
  | { name: "new"; childId: string }
  | { name: "entry"; childId: string; entryId: string }
  | { name: "missing" };

// ---------- saving ----------

function isEntry(v: any): boolean {
  return (
    !!v &&
    typeof v === "object" &&
    typeof v.id === "string" &&
    typeof v.text === "string" &&
    Number.isSafeInteger(v.cents)
  );
}

function isChild(v: any): boolean {
  return (
    !!v &&
    typeof v === "object" &&
    typeof v.id === "string" &&
    typeof v.name === "string" &&
    Array.isArray(v.entries) &&
    v.entries.every(isEntry)
  );
}

persist(state, KEY, {
  validate: (data: any) =>
    !!data && Array.isArray(data.children) && data.children.every(isChild),
});

// ---------- taking over the old page's data, once ----------

function parseOldPage(raw: string): Child[] | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;

  // Object.entries keeps the order in which the old page saved its children.
  const children: Child[] = [];
  for (const [name, pairs] of Object.entries(data)) {
    if (!Array.isArray(pairs)) return null;
    const entries: Entry[] = [];
    for (const pair of pairs) {
      if (
        !Array.isArray(pair) ||
        pair.length !== 2 ||
        typeof pair[0] !== "string" ||
        typeof pair[1] !== "string"
      ) {
        return null;
      }
      const cents = toCents(pair[1]);
      if (cents === null) return null;
      // The old page keeps the newest entry last, and so does this list.
      entries.push({ id: newId(), text: pair[0], cents });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

function importOldPage(): void {
  try {
    // Only once: after the first attempt, the marker stays, even if nothing was imported.
    if (localStorage.getItem(MIGRATED_KEY) !== null) return;
    const raw = localStorage.getItem(OLD_KEY);
    localStorage.setItem(MIGRATED_KEY, "1");
    if (raw === null || state.children.length > 0) return;
    const children = parseOldPage(raw);
    if (children) state.children.push(...children);
  } catch {
    // Storage is blocked or the old data cannot be read: start without it.
  }
}

importOldPage();

// ---------- helpers ----------

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

// Turns "5", "5.5", "-2.50" into cents. Null if the text is not a number.
function toCents(text: string): number | null {
  const t = text.trim();
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

function money(cents: number): string {
  const abs = Math.abs(cents);
  const text = `$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? `-${text}` : text;
}

function signed(cents: number): string {
  return `${cents < 0 ? "-" : "+"}${money(Math.abs(cents))}`;
}

function balanceOf(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

function findChild(childId: string): Child | undefined {
  return state.children.find((c) => c.id === childId);
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...kids);
  return node;
}

function input(type: string, attrs: Record<string, string> = {}): HTMLInputElement {
  return h("input", { type, ...attrs });
}

function button(text: string, type: "submit" | "button", onClick?: () => void): HTMLButtonElement {
  const node = h("button", { type }, text);
  if (onClick) node.addEventListener("click", onClick);
  return node;
}

function link(href: string, text: string): HTMLAnchorElement {
  return h("a", { href }, text);
}

function allChildrenLink(): HTMLElement {
  return h("p", {}, link("#/", "All children"));
}

// ---------- routing ----------

function parseRoute(): Route {
  const parts = location.hash.slice(1).split("/").filter((p) => p !== "");
  if (parts.length === 0) return { name: "home" };
  if (parts[0] !== "child" || parts.length < 2) return { name: "missing" };
  const childId = parts[1];
  if (parts.length === 2) return { name: "child", childId };
  if (parts.length === 3 && parts[2] === "new") return { name: "new", childId };
  if (parts.length === 4 && parts[2] === "entry") {
    return { name: "entry", childId, entryId: parts[3] };
  }
  return { name: "missing" };
}

function buildView(route: Route): View {
  switch (route.name) {
    case "home":
      return buildHome();
    case "child":
      return buildChild(route.childId);
    case "new":
      return buildForm(route.childId, null);
    case "entry":
      return buildForm(route.childId, route.entryId);
    case "missing":
      return buildMissing();
  }
}

function mountCurrentRoute(): void {
  current = buildView(parseRoute());
  app.replaceChildren(current.el);
}

// Goes to another address without a new entry in the browser history.
function replaceRoute(hash: string): void {
  history.replaceState(null, "", hash);
  mountCurrentRoute();
}

// ---------- views ----------

function buildMissing(): View {
  return {
    el: h("div", {}, h("p", {}, "There is nothing here"), allChildrenLink()),
    update: () => {},
  };
}

function buildHome(): View {
  const nameInput = input("text");
  const message = h("p", { role: "alert" });
  const list = h("ul", { "aria-label": "Children" });
  const total = h("p");

  const form = h(
    "form",
    {},
    h("label", {}, "New child ", nameInput),
    " ",
    button("Add", "submit"),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    message.textContent = "";
    const name = nameInput.value.trim();
    if (!name) return;
    if (state.children.some((c) => c.name === name)) {
      message.textContent = "There is already a child with this name.";
      return;
    }
    state.children.push({ id: newId(), name, entries: [] });
    nameInput.value = "";
  });

  const update = () => {
    list.replaceChildren(
      ...state.children.map((c) =>
        h("li", {}, link(`#/child/${c.id}`, c.name), " ", money(balanceOf(c))),
      ),
    );
    const sum = state.children.reduce((s, c) => s + balanceOf(c), 0);
    total.textContent = `All together: ${money(sum)}`;
  };

  const el = h("div", {}, h("h1", {}, "Pocket money"), form, message, list, total);
  update();
  return { el, update };
}

function entryRow(childId: string, entry: Entry): HTMLElement {
  const entryId = entry.id;
  const remove = button("Remove", "button", () => {
    const child = findChild(childId);
    if (child) child.entries = child.entries.filter((e) => e.id !== entryId);
  });
  return h(
    "li",
    {},
    h("span", {}, entry.text),
    " ",
    h("span", {}, signed(entry.cents)),
    " ",
    link(`#/child/${childId}/entry/${entryId}`, "Change"),
    " ",
    remove,
  );
}

function buildChild(childId: string): View {
  const child = findChild(childId);
  if (!child) return buildMissing();

  const balance = h("p");
  const list = h("ul", { "aria-label": "Entries" });

  const update = () => {
    const c = findChild(childId);
    if (!c) {
      mountCurrentRoute();
      return;
    }
    balance.textContent = `Balance: ${money(balanceOf(c))}`;
    list.replaceChildren(...[...c.entries].reverse().map((e) => entryRow(childId, e)));
  };

  const el = h(
    "div",
    {},
    allChildrenLink(),
    h("h1", {}, child.name),
    balance,
    h("p", {}, link(`#/child/${childId}/new`, "New entry")),
    list,
  );
  update();
  return { el, update };
}

function buildForm(childId: string, entryId: string | null): View {
  const child = findChild(childId);
  const entry =
    child && entryId !== null ? child.entries.find((e) => e.id === entryId) : undefined;
  if (!child || (entryId !== null && !entry)) return buildMissing();

  const spends = entry !== undefined && entry.cents < 0;
  const getsInput = input("radio", { name: "kind", value: "gets" });
  getsInput.checked = !spends;
  const spendsInput = input("radio", { name: "kind", value: "spends" });
  spendsInput.checked = spends;

  const whatInput = input("text");
  whatInput.value = entry ? entry.text : "";
  const amountInput = input("text", { inputmode: "decimal" });
  amountInput.value = entry ? (Math.abs(entry.cents) / 100).toFixed(2) : "";

  const message = h("p", { role: "alert" });

  const form = h(
    "form",
    {},
    h("p", {}, h("label", {}, getsInput, " Gets"), " ", h("label", {}, spendsInput, " Spends")),
    h("p", {}, h("label", {}, "What for ", whatInput)),
    h("p", {}, h("label", {}, "Amount ", amountInput)),
    message,
    h("p", {}, button("Save", "submit"), " ", button("Cancel", "button", () => replaceRoute(`#/child/${childId}`))),
  );

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = whatInput.value.trim();
    const cents = toCents(amountInput.value);
    if (!text || cents === null || cents <= 0) {
      message.textContent = "Please fill in both fields";
      return;
    }
    const value = spendsInput.checked ? -cents : cents;
    const c = findChild(childId);
    if (!c) {
      mountCurrentRoute();
      return;
    }
    if (entryId === null) {
      c.entries.push({ id: newId(), text, cents: value });
    } else {
      const e = c.entries.find((x) => x.id === entryId);
      if (!e) {
        mountCurrentRoute();
        return;
      }
      e.text = text;
      e.cents = value;
    }
    replaceRoute(`#/child/${childId}`);
  });

  // The form is not rebuilt on store changes, so what is typed stays.
  const el = h("div", {}, allChildrenLink(), h("h1", {}, child.name), form);
  return { el, update: () => {} };
}

// ---------- start ----------

// Each store change refreshes the view on screen. Subscribed before the first view is shown.
state.subscribe(() => current?.update());
window.addEventListener("hashchange", mountCurrentRoute);
mountCurrentRoute();
