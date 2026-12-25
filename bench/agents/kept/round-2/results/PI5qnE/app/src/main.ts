import { store } from "jods";
import { persist } from "jods/persist/local";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

// The new page's own key. The old page's key is only read, never written.
const STORE_KEY = "pocket-money-v2";
const OLD_KEY = "pocket-money";

const data = store({
  children: [] as Child[],
  migrated: false,
});

// ---------- saving ----------

function isStored(d: any): boolean {
  return (
    d !== null &&
    typeof d === "object" &&
    typeof d.migrated === "boolean" &&
    Array.isArray(d.children) &&
    d.children.every(
      (c: any) =>
        c !== null &&
        typeof c === "object" &&
        typeof c.id === "string" &&
        typeof c.name === "string" &&
        Array.isArray(c.entries) &&
        c.entries.every(
          (e: any) =>
            e !== null &&
            typeof e === "object" &&
            typeof e.id === "string" &&
            typeof e.text === "string" &&
            Number.isSafeInteger(e.cents),
        ),
    )
  );
}

persist(data, STORE_KEY, { validate: isStored });

// ---------- old page's data ----------

// "5.00" -> 500, "-2.50" -> -250. Null when the text is not an amount.
function parseCents(text: string): number | null {
  const m = /^([+-]?)(\d+\.?\d*|\.\d+)$/.exec(text);
  if (!m) return null;
  const abs = Math.round(Number(m[2]) * 100);
  if (!Number.isSafeInteger(abs)) return null;
  return m[1] === "-" ? -abs : abs;
}

// Reads the old page's data. Null when there is none, or it cannot be used.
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
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;

  const children: Child[] = [];
  for (const [name, list] of Object.entries(parsed)) {
    if (!Array.isArray(list)) return null;
    const entries: Entry[] = [];
    for (const pair of list) {
      if (
        !Array.isArray(pair) ||
        pair.length !== 2 ||
        typeof pair[0] !== "string" ||
        typeof pair[1] !== "string"
      ) {
        return null;
      }
      const cents = parseCents(pair[1]);
      if (cents === null) return null;
      // The old page keeps the oldest entry first, the newest last. So does this list.
      entries.push({ id: newId(), text: pair[0], cents });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

// Runs once. The flag is saved with the new data, so it does not run again.
if (!data.migrated) {
  const old = readOldChildren();
  if (old) {
    for (const child of old) data.children.push(child);
  }
  data.migrated = true;
}

// ---------- helpers ----------

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function money(cents: number): string {
  const abs = Math.abs(cents);
  const text = `$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? `-${text}` : text;
}

function signedMoney(cents: number): string {
  return cents > 0 ? `+${money(cents)}` : money(cents);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

function findChild(id: string): Child | undefined {
  return data.children.find(c => c.id === id);
}

// Builds an element. Text is added as text nodes, so it is never read as HTML.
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

// ---------- routing ----------

type Route =
  | { view: "all" }
  | { view: "child"; child: string }
  | { view: "new"; child: string }
  | { view: "edit"; child: string; entry: string }
  | { view: "missing" };

function currentRoute(): Route {
  const parts = location.hash
    .slice(1)
    .split("/")
    .filter(p => p !== "");
  if (parts.length === 0) return { view: "all" };
  if (parts[0] !== "child" || parts.length < 2) return { view: "missing" };
  const child = parts[1];
  if (parts.length === 2) return { view: "child", child };
  if (parts.length === 3 && parts[2] === "new") return { view: "new", child };
  if (parts.length === 4 && parts[2] === "entry") {
    return { view: "edit", child, entry: parts[3] };
  }
  return { view: "missing" };
}

// ---------- views ----------

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("The element #app is missing");

let focusNewChild = false;

function render(): void {
  app!.replaceChildren(page(currentRoute()));
  if (focusNewChild) {
    focusNewChild = false;
    app!.querySelector<HTMLInputElement>("#new-child")?.focus();
  }
}

// replace, so that Back does not lead to the form again.
function goToChild(childId: string): void {
  location.replace(`#/child/${childId}`);
  render();
}

function page(route: Route): HTMLElement {
  switch (route.view) {
    case "all":
      return allView();
    case "child": {
      const child = findChild(route.child);
      return child ? childView(child) : missingView();
    }
    case "new":
      return findChild(route.child) ? formView(route.child, null) : missingView();
    case "edit": {
      const child = findChild(route.child);
      return child && child.entries.some(e => e.id === route.entry)
        ? formView(route.child, route.entry)
        : missingView();
    }
    case "missing":
      return missingView();
  }
}

function allChildrenLink(): HTMLElement {
  return h("p", {}, h("a", { href: "#/" }, "All children"));
}

function allView(): HTMLElement {
  const items = data.children.map(c =>
    h("li", {}, h("a", { href: `#/child/${c.id}` }, c.name), " ", h("span", {}, money(balance(c)))),
  );
  const total = data.children.reduce((sum, c) => sum + balance(c), 0);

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
  form.addEventListener("submit", e => {
    e.preventDefault();
    const name = input.value.trim();
    if (name === "" || data.children.some(c => c.name === name)) return;
    focusNewChild = true;
    data.children.push({ id: newId(), name, entries: [] });
    input.value = "";
  });

  return h(
    "div",
    {},
    h("h1", {}, "Pocket money"),
    h("ul", { "aria-label": "Children" }, ...items),
    h("p", {}, `All together: ${money(total)}`),
    form,
  );
}

function childView(child: Child): HTMLElement {
  const childId = child.id;
  const items = [...child.entries].reverse().map(e => {
    const entryId = e.id;
    const remove = h("button", { type: "button" }, "Remove");
    remove.addEventListener("click", () => {
      const current = findChild(childId);
      if (current) current.entries = current.entries.filter(x => x.id !== entryId);
    });
    return h(
      "li",
      {},
      h("span", {}, e.text),
      " ",
      h("span", {}, signedMoney(e.cents)),
      " ",
      h("a", { href: `#/child/${childId}/entry/${entryId}` }, "Change"),
      " ",
      remove,
    );
  });

  return h(
    "div",
    {},
    allChildrenLink(),
    h("h1", {}, child.name),
    h("p", {}, `Balance: ${money(balance(child))}`),
    h("p", {}, h("a", { href: `#/child/${child.id}/new` }, "New entry")),
    h("ul", { "aria-label": "Entries" }, ...items),
  );
}

// The form for a new entry (entryId null) or for changing one.
function formView(childId: string, entryId: string | null): HTMLElement {
  const child = findChild(childId);
  const entry = entryId === null ? undefined : child?.entries.find(e => e.id === entryId);

  const gets = h("input", { type: "radio", name: "kind", value: "gets" });
  const spends = h("input", { type: "radio", name: "kind", value: "spends" });
  gets.checked = !(entry && entry.cents < 0);
  spends.checked = !gets.checked;

  const text = h("input", { type: "text", name: "text" });
  text.value = entry?.text ?? "";

  const amount = h("input", { type: "text", name: "amount", inputmode: "decimal" });
  amount.value = entry ? (Math.abs(entry.cents) / 100).toFixed(2) : "";

  const message = h("p", { role: "alert" });
  const cancel = h("button", { type: "button" }, "Cancel");
  cancel.addEventListener("click", () => goToChild(childId));

  const form = h(
    "form",
    {},
    h("p", {}, h("label", {}, gets, " Gets"), " ", h("label", {}, spends, " Spends")),
    h("p", {}, h("label", {}, "What for ", text)),
    h("p", {}, h("label", {}, "Amount ", amount), " $"),
    message,
    h("p", {}, h("button", { type: "submit" }, "Save"), " ", cancel),
  );

  form.addEventListener("submit", e => {
    e.preventDefault();
    const what = text.value.trim();
    const cents = parseCents(amount.value.trim());
    if (what === "" || cents === null || cents <= 0) {
      message.textContent = "Please fill in both fields";
      return;
    }
    const signed = spends.checked ? -Math.abs(cents) : Math.abs(cents);

    const current = findChild(childId);
    if (current === undefined) {
      render();
      return;
    }
    if (entryId === null) {
      current.entries.push({ id: newId(), text: what, cents: signed });
    } else {
      // Changed in place, so it stays at its place in the list.
      const target = current.entries.find(x => x.id === entryId);
      if (target === undefined) {
        render();
        return;
      }
      target.text = what;
      target.cents = signed;
    }
    goToChild(childId);
  });

  return h(
    "div",
    {},
    allChildrenLink(),
    h("h1", {}, child ? child.name : ""),
    form,
  );
}

function missingView(): HTMLElement {
  return h("div", {}, h("p", {}, "There is nothing here"), allChildrenLink());
}

// ---------- start ----------

// Every store change re-renders. This keeps the subscription on everything the views read.
data.subscribe(() => render());
window.addEventListener("hashchange", () => render());
render();
