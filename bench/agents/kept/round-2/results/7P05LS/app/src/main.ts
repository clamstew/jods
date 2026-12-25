import { store, onUpdate } from "jods";
import { persist } from "jods/persist/local";

// ---------- Data ----------

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

const STORE_KEY = "pocket-money-v2";
const MIGRATED_KEY = "pocket-money-v2:migrated";
const OLD_KEY = "pocket-money"; // written by the older page; only read here
const MESSAGE = "Please fill in both fields";

const state = store({ children: [] as Child[] });

function isStored(data: any): boolean {
  return (
    data !== null &&
    typeof data === "object" &&
    Array.isArray(data.children) &&
    data.children.every(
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

persist(state, STORE_KEY, { validate: isStored });

let idCounter = 0;
function newId(): string {
  idCounter++;
  return (
    Date.now().toString(36) +
    idCounter.toString(36) +
    Math.random().toString(36).slice(2, 8)
  );
}

// Amount text from the old page, such as "5.00" or "-2.50", to cents.
function parseOldCents(raw: string): number | null {
  if (!/^-?\d+(\.\d+)?$/.test(raw)) return null;
  const cents = Math.round(Number(raw) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

// The top-level keys of a JSON object text, in the order they are written.
// JSON.parse would move keys such as "1" to the front, so the order is read here.
function topLevelKeys(text: string): string[] {
  const keys: string[] = [];
  let depth = 0;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') {
        if (text[j] === "\\") j++;
        j++;
      }
      if (depth === 1) {
        let k = j + 1;
        while (k < text.length && /\s/.test(text[k])) k++;
        if (text[k] === ":") keys.push(JSON.parse(text.slice(i, j + 1)));
      }
      i = j + 1;
      continue;
    }
    if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") depth--;
    i++;
  }
  return [...new Set(keys)];
}

// Returns the children of the old page, or null if nothing can be used.
function readOldData(): Child[] | null {
  let text: string | null;
  try {
    text = localStorage.getItem(OLD_KEY);
  } catch {
    return null;
  }
  if (text === null) return null;
  try {
    const value = JSON.parse(text);
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }
    const children: Child[] = [];
    for (const name of topLevelKeys(text)) {
      if (!Object.hasOwn(value, name)) return null;
      const pairs = value[name];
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
        const cents = parseOldCents(pair[1]);
        if (cents === null) return null;
        entries.push({ id: newId(), text: pair[0], cents });
      }
      children.push({ id: newId(), name, entries });
    }
    return children;
  } catch {
    return null;
  }
}

// Takes over the old page's children, but only the first time.
function migrateOnce(): void {
  try {
    if (localStorage.getItem(MIGRATED_KEY) === "1") return;
    // Set the flag first, so a failed write cannot import the data twice.
    localStorage.setItem(MIGRATED_KEY, "1");
  } catch {
    return;
  }
  const imported = readOldData();
  if (imported) state.children = imported;
}

migrateOnce();

function findChild(id: string): Child | undefined {
  return state.children.find((c) => c.id === id);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

function addChild(raw: string): void {
  const name = raw.trim();
  if (!name) return;
  if (state.children.some((c) => c.name === name)) return;
  state.children.push({ id: newId(), name, entries: [] });
}

function removeEntry(child: Child, entryId: string): void {
  child.entries = child.entries.filter((e) => e.id !== entryId);
}

// ---------- Money ----------

function plain(cents: number): string {
  const abs = Math.abs(cents);
  return `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

// $12.50 or -$2.50
function formatMoney(cents: number): string {
  return `${cents < 0 ? "-" : ""}$${plain(cents)}`;
}

// +$5.00 or -$2.50
function formatSigned(cents: number): string {
  return `${cents < 0 ? "-" : "+"}$${plain(cents)}`;
}

// Dollars typed in the form, such as "2.5", to a positive number of cents.
function parseDollars(raw: string): number | null {
  const s = raw.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

// ---------- Routing ----------

type Route =
  | { kind: "children" }
  | { kind: "child"; childId: string }
  | { kind: "new"; childId: string }
  | { kind: "entry"; childId: string; entryId: string }
  | { kind: "missing" };

function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

function parseRoute(): Route {
  const parts = location.hash.slice(1).split("/");
  if (parts[0] !== "") return { kind: "missing" };
  const rest = parts.slice(1);
  if (rest.length === 0 || (rest.length === 1 && rest[0] === "")) {
    return { kind: "children" };
  }
  if (rest[0] !== "child" || rest.length < 2) return { kind: "missing" };
  const childId = decode(rest[1]);
  if (rest.length === 2) return { kind: "child", childId };
  if (rest.length === 3 && rest[2] === "new") return { kind: "new", childId };
  if (rest.length === 4 && rest[2] === "entry") {
    return { kind: "entry", childId, entryId: decode(rest[3]) };
  }
  return { kind: "missing" };
}

// ---------- Elements ----------

type Props = Record<string, string | boolean | ((event: Event) => void)>;

// Builds an element. Functions become event listeners, true becomes a
// bare attribute, false is left out, and strings are set as attributes.
// Text is always passed as a child, so it is never parsed as HTML.
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (typeof value === "function") node.addEventListener(name, value);
    else if (value === true) node.setAttribute(name, "");
    else if (value !== false) node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

function allChildrenLink(): HTMLElement {
  return h("p", {}, h("a", { href: "#/" }, "All children"));
}

function childrenView(): Node {
  const nameInput = h("input", { id: "new-child", type: "text" });
  const total = state.children.reduce((sum, c) => sum + balance(c), 0);
  return h(
    "div",
    {},
    h("h1", {}, "Pocket money"),
    h(
      "form",
      {
        submit: (e) => {
          e.preventDefault();
          addChild(nameInput.value);
        },
      },
      h("label", { for: "new-child" }, "New child"),
      " ",
      nameInput,
      " ",
      h("button", { type: "submit" }, "Add"),
    ),
    h(
      "ul",
      { "aria-label": "Children" },
      ...state.children.map((child) =>
        h(
          "li",
          {},
          h("a", { href: `#/child/${child.id}` }, child.name),
          " ",
          h("span", {}, formatMoney(balance(child))),
        ),
      ),
    ),
    h("p", {}, `All together: ${formatMoney(total)}`),
  );
}

function childView(child: Child): Node {
  const newestFirst = child.entries.slice().reverse();
  return h(
    "div",
    {},
    h("h1", {}, child.name),
    h("p", {}, `Balance: ${formatMoney(balance(child))}`),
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
          h("span", {}, formatSigned(entry.cents)),
          " ",
          h(
            "a",
            { href: `#/child/${child.id}/entry/${entry.id}` },
            "Change",
          ),
          " ",
          h(
            "button",
            {
              type: "button",
              click: () => removeEntry(child, entry.id),
            },
            "Remove",
          ),
        ),
      ),
    ),
    allChildrenLink(),
  );
}

function formView(child: Child, entry: Entry | null): Node {
  const spends = entry !== null && entry.cents < 0;
  const whatInput = h("input", {
    id: "what-for",
    type: "text",
    value: entry ? entry.text : "",
  });
  const amountInput = h("input", {
    id: "amount",
    type: "text",
    inputmode: "decimal",
    value: entry ? plain(entry.cents) : "",
  });
  const getsInput = h("input", {
    id: "kind-gets",
    type: "radio",
    name: "kind",
    checked: !spends,
  });
  const spendsInput = h("input", {
    id: "kind-spends",
    type: "radio",
    name: "kind",
    checked: spends,
  });
  const error = h("p", { role: "alert" });
  const back = `#/child/${child.id}`;

  return h(
    "div",
    {},
    h("h1", {}, child.name),
    h(
      "form",
      {
        submit: (e) => {
          e.preventDefault();
          const text = whatInput.value.trim();
          const cents = parseDollars(amountInput.value);
          if (!text || cents === null) {
            error.textContent = MESSAGE;
            return;
          }
          const signed = spendsInput.checked ? -cents : cents;
          if (entry) {
            entry.text = text;
            entry.cents = signed;
          } else {
            child.entries.push({ id: newId(), text, cents: signed });
          }
          location.replace(back);
        },
      },
      h("div", {}, getsInput, " ", h("label", { for: "kind-gets" }, "Gets")),
      h(
        "div",
        {},
        spendsInput,
        " ",
        h("label", { for: "kind-spends" }, "Spends"),
      ),
      h("div", {}, h("label", { for: "what-for" }, "What for"), " ", whatInput),
      h("div", {}, h("label", { for: "amount" }, "Amount"), " ", amountInput),
      error,
      h("button", { type: "submit" }, "Save"),
      " ",
      h(
        "button",
        {
          type: "button",
          click: () => location.replace(back),
        },
        "Cancel",
      ),
    ),
    allChildrenLink(),
  );
}

function missingView(): Node {
  return h(
    "div",
    {},
    h("p", {}, "There is nothing here"),
    allChildrenLink(),
  );
}

function currentView(): Node {
  const route = parseRoute();
  if (route.kind === "children") return childrenView();
  if (route.kind === "missing") return missingView();

  const child = findChild(route.childId);
  if (!child) return missingView();
  if (route.kind === "child") return childView(child);
  if (route.kind === "new") return formView(child, null);

  const entry = child.entries.find((e) => e.id === route.entryId);
  if (!entry) return missingView();
  return formView(child, entry);
}

function render(): void {
  document.querySelector<HTMLDivElement>("#app")!.replaceChildren(currentView());
}

onUpdate(state, () => render());
window.addEventListener("hashchange", render);
