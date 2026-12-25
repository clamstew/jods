import { store } from "jods";

// ---------- Data ----------

type Entry = { id: string; text: string; cents: number }; // cents > 0 gets, < 0 spends
type Child = { id: string; name: string; entries: Entry[] }; // entries: oldest first

const KEY = "pocket-money-v2"; // the new page's data
const OLD_KEY = "pocket-money"; // the old page's data, never written to

const newId = (): string => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

// Old format: { "Mia": [["Pocket money", "5.00"], ["Ice cream", "-2.50"]], "Ben": [] }
// Any damage means: start without the old data.
function migrate(raw: string | null): Child[] {
  if (raw === null) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!isObject(data)) return [];
  const result: Child[] = [];
  for (const [name, list] of Object.entries(data)) {
    if (!Array.isArray(list)) return [];
    const entries: Entry[] = [];
    for (const item of list) {
      if (!Array.isArray(item) || item.length !== 2) return [];
      const [text, amount] = item;
      if (typeof text !== "string" || typeof amount !== "string") return [];
      if (!/^-?\d+(\.\d+)?$/.test(amount)) return [];
      const cents = Math.round(Number(amount) * 100);
      if (!Number.isSafeInteger(cents)) return [];
      entries.push({ id: newId(), text, cents });
    }
    result.push({ id: newId(), name, entries });
  }
  return result;
}

// New format: an array of children. Returns null if it is damaged.
function parseChildren(raw: string): Child[] | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(data)) return null;
  const result: Child[] = [];
  for (const c of data) {
    if (!isObject(c)) return null;
    const { id, name, entries } = c;
    if (typeof id !== "string" || typeof name !== "string" || !Array.isArray(entries)) return null;
    const list: Entry[] = [];
    for (const e of entries) {
      if (!isObject(e)) return null;
      const { id: eid, text, cents } = e;
      if (typeof eid !== "string" || typeof text !== "string") return null;
      if (typeof cents !== "number" || !Number.isSafeInteger(cents)) return null;
      list.push({ id: eid, text, cents });
    }
    result.push({ id, name, entries: list });
  }
  return result;
}

function loadChildren(): Child[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) {
      // First time on this page: take over the old page's data, once.
      const migrated = migrate(localStorage.getItem(OLD_KEY));
      localStorage.setItem(KEY, JSON.stringify(migrated));
      return migrated;
    }
    const data = parseChildren(raw);
    if (data !== null) return data;
    localStorage.setItem(KEY + ".backup", raw); // keep the damaged copy
    return [];
  } catch {
    return [];
  }
}

const state = store({ children: [] as Child[] });
state.children = loadChildren();
state.subscribe(() => {
  try {
    localStorage.setItem(KEY, JSON.stringify(state.children));
  } catch {
    // storage full or blocked: keep going without saving
  }
});

// ---------- Helpers ----------

function findChild(id: string): Child | undefined {
  return state.children.find(c => c.id === id);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

// 1250 -> "$12.50", -250 -> "-$2.50"
function fmtMoney(cents: number): string {
  return `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

// 500 -> "+$5.00", -250 -> "-$2.50"
function fmtSigned(cents: number): string {
  return `${cents < 0 ? "-" : "+"}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

// Returns cents above 0, or null if the text is not such a number.
function parseAmount(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const x = Number(t);
  if (!(x > 0)) return null;
  const cents = Math.round(x * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) return null;
  return cents;
}

type Kid = Node | string | number | false | null | undefined;

function h<T extends HTMLElement = HTMLElement>(
  tag: string,
  props: Record<string, any> = {},
  ...kids: (Kid | Kid[])[]
): T {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) {
      el.addEventListener(k.slice(2), v as EventListener);
    } else if (k === "checked" || k === "value") {
      (el as any)[k] = v;
    } else if (v === false || v === null || v === undefined) {
      continue;
    } else {
      el.setAttribute(k, v === true ? "" : String(v));
    }
  }
  for (const kid of kids.flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(typeof kid === "string" || typeof kid === "number" ? String(kid) : kid);
  }
  return el as T;
}

function goTo(hash: string): void {
  location.replace(hash);
  render();
}

// ---------- Views ----------

const app = document.querySelector<HTMLDivElement>("#app")!;

function allChildrenLink(): HTMLElement {
  return h("p", {}, h("a", { href: "#/" }, "All children"));
}

function showAll(): Node[] {
  const total = state.children.reduce((sum, c) => sum + balance(c), 0);
  const nameInput = h<HTMLInputElement>("input", { type: "text" });

  const addChild = (e: Event) => {
    e.preventDefault();
    const name = nameInput.value.trim();
    if (!name || state.children.some(c => c.name === name)) return;
    state.children.push({ id: newId(), name, entries: [] });
    nameInput.value = "";
    render();
  };

  return [
    h("h1", {}, "Pocket money"),
    h(
      "ul",
      { "aria-label": "Children" },
      state.children.map(c =>
        h("li", {}, h("a", { href: `#/child/${c.id}` }, c.name), " ", fmtMoney(balance(c)))
      )
    ),
    h("p", {}, `All together: ${fmtMoney(total)}`),
    h(
      "form",
      { onsubmit: addChild },
      h("label", {}, "New child ", nameInput),
      " ",
      h("button", { type: "submit" }, "Add")
    ),
  ];
}

function showChild(child: Child): Node[] {
  const removeEntry = (entryId: string) => {
    const c = findChild(child.id);
    if (!c) return;
    c.entries = c.entries.filter(e => e.id !== entryId);
    render();
  };

  return [
    allChildrenLink(),
    h("h1", {}, child.name),
    h("p", {}, `Balance: ${fmtMoney(balance(child))}`),
    h("p", {}, h("a", { href: `#/child/${child.id}/new` }, "New entry")),
    h(
      "ul",
      { "aria-label": "Entries" },
      [...child.entries].reverse().map(e =>
        h(
          "li",
          {},
          h("span", {}, e.text),
          " ",
          h("span", {}, fmtSigned(e.cents)),
          " ",
          h("a", { href: `#/child/${child.id}/entry/${e.id}` }, "Change"),
          " ",
          h("button", { type: "button", onclick: () => removeEntry(e.id) }, "Remove")
        )
      )
    ),
  ];
}

// entry is undefined for a new entry
function showForm(child: Child, entry: Entry | undefined): Node[] {
  const gets = h<HTMLInputElement>("input", {
    type: "radio",
    name: "direction",
    value: "gets",
    checked: !entry || entry.cents >= 0,
  });
  const spends = h<HTMLInputElement>("input", {
    type: "radio",
    name: "direction",
    value: "spends",
    checked: !!entry && entry.cents < 0,
  });
  const whatInput = h<HTMLInputElement>("input", { type: "text", value: entry?.text ?? "" });
  const amountInput = h<HTMLInputElement>("input", {
    type: "text",
    inputmode: "decimal",
    value: entry ? (Math.abs(entry.cents) / 100).toFixed(2) : "",
  });
  const error = h("p", { role: "alert" });

  const save = (e: Event) => {
    e.preventDefault();
    const text = whatInput.value.trim();
    const cents = parseAmount(amountInput.value);
    if (!text || cents === null) {
      error.textContent = "Please fill in both fields";
      return;
    }
    const signed = spends.checked ? -cents : cents;
    const c = findChild(child.id);
    if (!c) return;
    if (entry) {
      const target = c.entries.find(x => x.id === entry.id);
      if (!target) return;
      target.text = text;
      target.cents = signed;
    } else {
      c.entries.push({ id: newId(), text, cents: signed });
    }
    goTo(`#/child/${child.id}`);
  };

  const cancel = () => goTo(`#/child/${child.id}`);

  return [
    allChildrenLink(),
    h("h1", {}, child.name),
    h(
      "form",
      { onsubmit: save },
      h("label", {}, gets, " Gets"),
      " ",
      h("label", {}, spends, " Spends"),
      h("div", {}, h("label", {}, "What for ", whatInput)),
      h("div", {}, h("label", {}, "Amount ", amountInput)),
      error,
      h("button", { type: "submit" }, "Save"),
      " ",
      h("button", { type: "button", onclick: cancel }, "Cancel")
    ),
  ];
}

function showNotFound(): Node[] {
  return [allChildrenLink(), h("p", {}, "There is nothing here")];
}

function render(): void {
  const parts = location.hash
    .replace(/^#\/?/, "")
    .split("/")
    .filter(p => p !== "");

  let nodes: Node[] | null = null;
  if (parts.length === 0) {
    nodes = showAll();
  } else if (parts[0] === "child" && parts.length >= 2) {
    const child = findChild(parts[1]);
    if (child) {
      if (parts.length === 2) {
        nodes = showChild(child);
      } else if (parts.length === 3 && parts[2] === "new") {
        nodes = showForm(child, undefined);
      } else if (parts.length === 4 && parts[2] === "entry") {
        const entry = child.entries.find(e => e.id === parts[3]);
        if (entry) nodes = showForm(child, entry);
      }
    }
  }
  app.replaceChildren(...(nodes ?? showNotFound()));
}

window.addEventListener("hashchange", render);
render();
