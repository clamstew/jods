import { store } from "jods";
import { persist } from "jods/persist/local";

// ---------- Data ----------

// An amount is kept in cents, as a whole number: 12.50 dollars is 1250, -2.50 is -250.
type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };

const OLD_KEY = "pocket-money"; // written by the older page. Only read here, never changed.
const NEW_KEY = "pocket-money-v2";

const state = store({
  children: [] as Child[], // entries are oldest first
  migrated: false, // true once the old data was taken over, so it is never taken again
});

function isEntry(e: any): boolean {
  return (
    !!e &&
    typeof e.id === "string" &&
    typeof e.text === "string" &&
    Number.isSafeInteger(e.cents)
  );
}

function isChild(c: any): boolean {
  return (
    !!c &&
    typeof c.id === "string" &&
    typeof c.name === "string" &&
    Array.isArray(c.entries) &&
    c.entries.every(isEntry)
  );
}

persist(state, NEW_KEY, {
  validate: (data: any) =>
    !!data &&
    typeof data.migrated === "boolean" &&
    Array.isArray(data.children) &&
    data.children.every(isChild),
});

// ---------- Reading the old page's data ----------

// JSON.parse puts numeric-looking keys first, which would change the order of the children.
// So this small parser keeps the keys of each object in the order they are written.
class JsonObject {
  constructor(readonly entries: [string, unknown][]) {}
}

function parseJson(text: string): unknown {
  let i = 0;
  const fail = (): never => {
    throw new SyntaxError("bad json");
  };
  const skip = () => {
    while (i < text.length && " \t\r\n".includes(text[i])) i++;
  };
  const token = (re: RegExp): string => {
    re.lastIndex = i;
    const m = re.exec(text);
    if (!m) return fail();
    i = re.lastIndex;
    return m[0];
  };
  const STR = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
  const LIT = /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/y;

  const value = (): unknown => {
    skip();
    const c = text[i];
    if (c === "{") {
      i++;
      const entries: [string, unknown][] = [];
      skip();
      if (text[i] === "}") {
        i++;
        return new JsonObject(entries);
      }
      for (;;) {
        skip();
        const key = JSON.parse(token(STR)) as string;
        skip();
        if (text[i] !== ":") fail();
        i++;
        entries.push([key, value()]);
        skip();
        if (text[i] === ",") {
          i++;
          continue;
        }
        if (text[i] === "}") {
          i++;
          return new JsonObject(entries);
        }
        fail();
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
        fail();
      }
    }
    if (c === '"') return JSON.parse(token(STR));
    return JSON.parse(token(LIT));
  };

  const result = value();
  skip();
  if (i !== text.length) fail();
  return result;
}

// "5.00" -> 500, "-2.50" -> -250. Anything else is damaged.
function parseOldAmount(s: string): number | null {
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const cents = Number(m[2]) * 100 + Number((m[3] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) return null;
  return m[1] === "-" && cents !== 0 ? -cents : cents;
}

// Reads the old data. If any part of it cannot be used, none of it is taken.
function importOld(): Child[] {
  let raw: string | null;
  try {
    raw = localStorage.getItem(OLD_KEY);
  } catch {
    return [];
  }
  if (raw === null) return [];
  try {
    const top = parseJson(raw);
    if (!(top instanceof JsonObject)) return [];
    const names = new Set<string>();
    const children: Child[] = [];
    for (const [name, list] of top.entries) {
      if (names.has(name) || !Array.isArray(list)) return [];
      names.add(name);
      const entries: Entry[] = [];
      for (const pair of list) {
        if (
          !Array.isArray(pair) ||
          pair.length !== 2 ||
          typeof pair[0] !== "string" ||
          typeof pair[1] !== "string"
        ) {
          return [];
        }
        const cents = parseOldAmount(pair[1]);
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

// ---------- Helpers ----------

let idCounter = 0;
function newId(): string {
  idCounter += 1;
  // Only letters and digits, so the id is safe in an address.
  return (
    Date.now().toString(36) +
    idCounter.toString(36) +
    Math.random().toString(36).slice(2, 8)
  );
}

function plain(cents: number): string {
  const abs = Math.abs(cents);
  return `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}
function money(cents: number): string {
  return (cents < 0 ? "-$" : "$") + plain(cents);
}
function signedMoney(cents: number): string {
  return cents > 0 ? "+" + money(cents) : money(cents);
}

// "12", "12.5", "12.50" -> cents. Anything else, or not above 0, is null.
function parseAmountInput(s: string): number | null {
  const t = s.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

function findChild(id: string): Child | undefined {
  return state.children.find((c) => c.id === id);
}

function findEntry(child: Child, id: string): Entry | undefined {
  return child.entries.find((e) => e.id === id);
}

function make<T extends HTMLElement = HTMLElement>(
  tag: string,
  attrs: Record<string, string> = {},
  kids: (Node | string)[] = [],
): T {
  const node = document.createElement(tag) as T;
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...kids);
  return node;
}

function link(text: string, href: string): HTMLAnchorElement {
  return make<HTMLAnchorElement>("a", { href }, [text]);
}

// ---------- Unsaved form values ----------
// Kept outside the DOM, so a re-render does not lose what was typed.

let newChildName = "";

type Draft = { kind: "gets" | "spends"; what: string; amount: string; error: string };
let draft: Draft | null = null;

// ---------- Actions ----------

function addChild(): void {
  const name = newChildName.trim();
  if (name === "" || state.children.some((c) => c.name === name)) return;
  state.children.push({ id: newId(), name, entries: [] });
  newChildName = "";
  render();
}

function saveEntry(childId: string, entryId: string | null): void {
  if (!draft) return;
  const text = draft.what.trim();
  const cents = parseAmountInput(draft.amount);
  if (text === "" || cents === null) {
    draft.error = "Please fill in both fields";
    render();
    return;
  }
  const signed = draft.kind === "spends" ? -cents : cents;
  const child = findChild(childId);
  if (!child) {
    draft = null;
    render();
    return;
  }
  if (entryId === null) {
    child.entries.push({ id: newId(), text, cents: signed });
  } else {
    const entry = findEntry(child, entryId);
    if (!entry) {
      draft = null;
      render();
      return;
    }
    entry.text = text;
    entry.cents = signed;
  }
  draft = null;
  location.replace(`#/child/${childId}`);
  render();
}

function removeEntry(childId: string, entryId: string): void {
  const child = findChild(childId);
  if (!child) return;
  const index = child.entries.findIndex((e) => e.id === entryId);
  if (index >= 0) child.entries.splice(index, 1);
  render();
}

// ---------- Pages ----------

function missingPage(): Node[] {
  return [
    make("p", {}, ["There is nothing here"]),
    make("p", {}, [link("All children", "#/")]),
  ];
}

function listPage(): Node[] {
  const nameField = make<HTMLInputElement>("input", { type: "text", id: "new-child" });
  nameField.value = newChildName;
  nameField.addEventListener("input", () => (newChildName = nameField.value));

  const addForm = make<HTMLFormElement>("form", {}, [
    make("label", { for: "new-child" }, ["New child"]),
    " ",
    nameField,
    " ",
    make("button", { type: "submit" }, ["Add"]),
  ]);
  addForm.addEventListener("submit", (e) => {
    e.preventDefault();
    addChild();
  });

  const total = state.children.reduce((sum, c) => sum + balance(c), 0);

  return [
    make("h1", {}, ["Pocket money"]),
    make("ul", { "aria-label": "Children" }, state.children.map((c) =>
      make("li", {}, [link(c.name, `#/child/${c.id}`), " ", make("span", {}, [money(balance(c))])]),
    )),
    make("p", {}, [`All together: ${money(total)}`]),
    addForm,
  ];
}

function childPage(child: Child): Node[] {
  const newestFirst = child.entries.slice().reverse();
  return [
    make("h1", {}, [child.name]),
    make("p", {}, [`Balance: ${money(balance(child))}`]),
    make("p", {}, [link("New entry", `#/child/${child.id}/new`)]),
    make("ul", { "aria-label": "Entries" }, newestFirst.map((e) => {
      const remove = make<HTMLButtonElement>("button", { type: "button" }, ["Remove"]);
      remove.addEventListener("click", () => removeEntry(child.id, e.id));
      return make("li", {}, [
        e.text,
        " ",
        make("span", {}, [signedMoney(e.cents)]),
        " ",
        link("Change", `#/child/${child.id}/entry/${e.id}`),
        " ",
        remove,
      ]);
    })),
    make("p", {}, [link("All children", "#/")]),
  ];
}

// entryId is null for a new entry.
function entryPage(child: Child, entryId: string | null, entry: Entry | undefined): Node[] {
  if (draft === null) {
    draft = entry
      ? {
          kind: entry.cents < 0 ? "spends" : "gets",
          what: entry.text,
          amount: plain(entry.cents),
          error: "",
        }
      : { kind: "gets", what: "", amount: "", error: "" };
  }
  const d = draft;

  const gets = make<HTMLInputElement>("input", { type: "radio", name: "kind", id: "gets" });
  const spends = make<HTMLInputElement>("input", { type: "radio", name: "kind", id: "spends" });
  gets.checked = d.kind === "gets";
  spends.checked = d.kind === "spends";
  gets.addEventListener("change", () => (d.kind = "gets"));
  spends.addEventListener("change", () => (d.kind = "spends"));

  const what = make<HTMLInputElement>("input", { type: "text", id: "what" });
  what.value = d.what;
  what.addEventListener("input", () => (d.what = what.value));

  const amount = make<HTMLInputElement>("input", { type: "text", id: "amount", inputmode: "decimal" });
  amount.value = d.amount;
  amount.addEventListener("input", () => (d.amount = amount.value));

  const save = make<HTMLButtonElement>("button", { type: "submit" }, ["Save"]);
  const cancel = make<HTMLButtonElement>("button", { type: "button" }, ["Cancel"]);
  cancel.addEventListener("click", () => {
    draft = null;
    location.replace(`#/child/${child.id}`);
    render();
  });

  const form = make<HTMLFormElement>("form", {}, [
    make("p", {}, [gets, " ", make("label", { for: "gets" }, ["Gets"]), " ", spends, " ", make("label", { for: "spends" }, ["Spends"])]),
    make("p", {}, [make("label", { for: "what" }, ["What for"]), " ", what]),
    make("p", {}, [make("label", { for: "amount" }, ["Amount"]), " ", amount]),
    make("p", {}, [save, " ", cancel]),
    ...(d.error ? [make("p", { role: "alert", class: "error" }, [d.error])] : []),
  ]);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    saveEntry(child.id, entryId);
  });

  return [
    make("h1", {}, [child.name]),
    form,
    make("p", {}, [link("All children", "#/")]),
  ];
}

function pageFor(hash: string): Node[] {
  const seg = hash.slice(1).split("/").filter((s) => s !== "");
  if (seg.length === 0) return listPage();
  if (seg[0] !== "child" || seg.length < 2) return missingPage();
  const child = findChild(seg[1]);
  if (!child) return missingPage();
  if (seg.length === 2) return childPage(child);
  if (seg.length === 3 && seg[2] === "new") return entryPage(child, null, undefined);
  if (seg.length === 4 && seg[2] === "entry") {
    const entry = findEntry(child, seg[3]);
    return entry ? entryPage(child, entry.id, entry) : missingPage();
  }
  return missingPage();
}

// ---------- Rendering ----------

const app = document.querySelector<HTMLDivElement>("#app")!;

function render(): void {
  const focused = document.activeElement instanceof HTMLElement ? document.activeElement.id : "";
  app.replaceChildren(...pageFor(location.hash));
  if (focused) document.getElementById(focused)?.focus();
}

// Once only: take over the old page's children, after persist() has loaded the new data.
if (!state.migrated) {
  state.children = importOld();
  state.migrated = true;
}

state.subscribe(() => render()); // runs now, and after each change, also from another tab
window.addEventListener("hashchange", () => {
  draft = null; // a new address starts a form again from what is saved
  render();
});
