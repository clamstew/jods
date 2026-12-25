import { store } from "jods";
import { persist } from "jods/persist/local";

// The new page saves under its own key. The old page's key is only read, never written.
const STORE_KEY = "pocket-money-app";
const OLD_KEY = "pocket-money";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };
type Draft = { hash: string; gets: boolean; text: string; amount: string; error: boolean };
type Route =
  | { kind: "home" }
  | { kind: "child"; childId: string }
  | { kind: "new"; childId: string }
  | { kind: "entry"; childId: string; entryId: string }
  | { kind: "missing" };

// Text typed in the "New child" field, and the form's values, kept across re-renders.
let newChildName = "";
let draft: Draft | null = null;

const state = store({
  children: [] as Child[], // new children come last, entries oldest first
  imported: false, // true once the old "pocket-money" data has been taken over (or was unusable)
});

persist(state, STORE_KEY, {
  validate: (data: any) => isValidState(data),
});

// Take over the old page's data, once. Damaged old data is skipped.
if (!state.imported) {
  const old = readOldData();
  if (old !== null) state.children.push(...old);
  state.imported = true;
}

const app = document.querySelector<HTMLDivElement>("#app")!;

state.subscribe(() => render(), { skipInitialCall: true });
window.addEventListener("hashchange", () => render());
render();

// ---------- data helpers ----------

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function findChild(id: string): Child | undefined {
  return state.children.find(c => c.id === id);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

function total(): number {
  return state.children.reduce((sum, c) => sum + balance(c), 0);
}

// Amount typed in the form: a plain number above 0, rounded to cents. Null if not valid.
function parseAmount(s: string): number | null {
  const t = s.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return Number.isSafeInteger(cents) && cents >= 1 ? cents : null;
}

// Amount in the old page's data, such as "5.00" or "-2.50". Null if not valid.
function parseOldAmount(s: string): number | null {
  if (!/^[+-]?\d+(\.\d+)?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

function money(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

function signed(cents: number): string {
  return (cents > 0 ? "+" : "") + money(cents);
}

function isValidState(data: any): boolean {
  if (typeof data !== "object" || data === null) return false;
  if (typeof data.imported !== "boolean" || !Array.isArray(data.children)) return false;
  return data.children.every(
    (c: any) =>
      typeof c === "object" &&
      c !== null &&
      typeof c.id === "string" &&
      typeof c.name === "string" &&
      Array.isArray(c.entries) &&
      c.entries.every(
        (e: any) =>
          typeof e === "object" &&
          e !== null &&
          typeof e.id === "string" &&
          typeof e.text === "string" &&
          Number.isSafeInteger(e.cents),
      ),
  );
}

// Reads the old page's data. Returns [] if there is none, and null if it is damaged.
function readOldData(): Child[] | null {
  let raw: string | null;
  try {
    raw = localStorage.getItem(OLD_KEY);
  } catch {
    return null;
  }
  if (raw === null) return [];

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return null;

  const children: Child[] = [];
  for (const [name, entries] of Object.entries(data)) {
    if (!Array.isArray(entries)) return null;
    const list: Entry[] = [];
    for (const item of entries) {
      if (
        !Array.isArray(item) ||
        item.length !== 2 ||
        typeof item[0] !== "string" ||
        typeof item[1] !== "string"
      ) {
        return null;
      }
      const cents = parseOldAmount(item[1]);
      if (cents === null) return null;
      list.push({ id: newId(), text: item[0], cents });
    }
    children.push({ id: newId(), name, entries: list });
  }
  return children;
}

// ---------- routing ----------

function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#/, "").split("/").filter(p => p !== "");
  if (parts.length === 0) return { kind: "home" };
  if (parts[0] !== "child" || parts.length < 2) return { kind: "missing" };
  const childId = parts[1];
  if (parts.length === 2) return { kind: "child", childId };
  if (parts.length === 3 && parts[2] === "new") return { kind: "new", childId };
  if (parts.length === 4 && parts[2] === "entry") {
    return { kind: "entry", childId, entryId: parts[3] };
  }
  return { kind: "missing" };
}

// Replaces the current history entry, so "Back" does not return to a form.
function go(hash: string): void {
  history.replaceState(null, "", hash);
  render();
}

// ---------- rendering ----------

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}

function render(): void {
  const hash = location.hash;
  const route = parseRoute(hash);
  if (route.kind !== "new" && route.kind !== "entry") draft = null;

  const child = route.kind === "home" || route.kind === "missing" ? undefined : findChild(route.childId);
  let view: HTMLElement;
  if (route.kind === "home") {
    view = homeView();
  } else if (route.kind === "child" && child) {
    view = childView(child);
  } else if (route.kind === "new" && child) {
    view = formView(hash, child, null);
  } else if (route.kind === "entry" && child) {
    const entryId = route.entryId;
    const entry = child.entries.find(e => e.id === entryId);
    view = entry ? formView(hash, child, entry) : missingView();
  } else {
    view = missingView();
  }
  app.replaceChildren(view);
}

function homeView(): HTMLElement {
  const nameInput = el("input", { id: "new-child", type: "text" });
  nameInput.value = newChildName;
  nameInput.addEventListener("input", () => {
    newChildName = nameInput.value;
  });

  const addForm = el("form", {}, [
    el("label", { for: "new-child" }, ["New child"]),
    " ",
    nameInput,
    " ",
    el("button", { type: "submit" }, ["Add"]),
  ]);
  addForm.addEventListener("submit", e => {
    e.preventDefault();
    const name = nameInput.value.trim();
    if (name === "" || state.children.some(c => c.name === name)) return;
    newChildName = "";
    state.children.push({ id: newId(), name, entries: [] });
    render();
  });

  const list = el("ul", { "aria-label": "Children" });
  for (const c of state.children) {
    list.append(
      el("li", {}, [el("a", { href: `#/child/${c.id}` }, [c.name]), " ", el("span", {}, [money(balance(c))])]),
    );
  }

  return el("div", {}, [
    el("h1", {}, ["Pocket money"]),
    addForm,
    list,
    el("p", {}, [`All together: ${money(total())}`]),
  ]);
}

function childView(child: Child): HTMLElement {
  const list = el("ul", { "aria-label": "Entries" });
  // Newest entry is the last one saved, so it goes first.
  for (const e of [...child.entries].reverse()) {
    const removeBtn = el("button", { type: "button" }, ["Remove"]);
    const entryId = e.id;
    removeBtn.addEventListener("click", () => {
      const i = child.entries.findIndex(x => x.id === entryId);
      if (i >= 0) child.entries.splice(i, 1);
      render();
    });
    list.append(
      el("li", {}, [
        el("span", {}, [e.text]),
        " ",
        el("span", {}, [signed(e.cents)]),
        " ",
        el("a", { href: `#/child/${child.id}/entry/${e.id}` }, ["Change"]),
        " ",
        removeBtn,
      ]),
    );
  }

  return el("div", {}, [
    el("p", {}, [el("a", { href: "#/" }, ["All children"])]),
    el("h1", {}, [child.name]),
    el("p", {}, [`Balance: ${money(balance(child))}`]),
    el("p", {}, [el("a", { href: `#/child/${child.id}/new` }, ["New entry"])]),
    list,
  ]);
}

function draftFor(hash: string, entry: Entry | null): Draft {
  if (draft && draft.hash === hash) return draft;
  const d: Draft = entry
    ? {
        hash,
        gets: entry.cents > 0,
        text: entry.text,
        amount: (Math.abs(entry.cents) / 100).toFixed(2),
        error: false,
      }
    : { hash, gets: true, text: "", amount: "", error: false };
  draft = d;
  return d;
}

function formView(hash: string, child: Child, entry: Entry | null): HTMLElement {
  const d = draftFor(hash, entry);

  const getsInput = el("input", { type: "radio", name: "kind", id: "kind-gets" });
  getsInput.checked = d.gets;
  const spendsInput = el("input", { type: "radio", name: "kind", id: "kind-spends" });
  spendsInput.checked = !d.gets;

  const whatInput = el("input", { type: "text", id: "what-for" });
  whatInput.value = d.text;
  const amountInput = el("input", { type: "text", id: "amount", inputmode: "decimal" });
  amountInput.value = d.amount;

  const saveBtn = el("button", { type: "submit" }, ["Save"]);
  const cancelBtn = el("button", { type: "button" }, ["Cancel"]);
  cancelBtn.addEventListener("click", () => go(`#/child/${child.id}`));

  const form = el("form", {}, [
    el("p", {}, [
      getsInput,
      " ",
      el("label", { for: "kind-gets" }, ["Gets"]),
      " ",
      spendsInput,
      " ",
      el("label", { for: "kind-spends" }, ["Spends"]),
    ]),
    el("p", {}, [el("label", { for: "what-for" }, ["What for"]), " ", whatInput]),
    el("p", {}, [el("label", { for: "amount" }, ["Amount"]), " ", amountInput]),
    el("p", {}, [saveBtn, " ", cancelBtn]),
  ]);
  if (d.error) form.append(el("p", { role: "alert" }, ["Please fill in both fields"]));

  form.addEventListener("submit", e => {
    e.preventDefault();
    // Read the fields as they are now, in case an input event was missed.
    d.gets = getsInput.checked;
    d.text = whatInput.value;
    d.amount = amountInput.value;

    const text = d.text.trim();
    const cents = parseAmount(d.amount);
    if (text === "" || cents === null) {
      d.error = true;
      render();
      return;
    }
    const value = d.gets ? cents : -cents;
    if (entry) {
      entry.text = text;
      entry.cents = value;
    } else {
      child.entries.push({ id: newId(), text, cents: value });
    }
    go(`#/child/${child.id}`);
  });

  // Input events keep the draft up to date, so a re-render does not lose typed text.
  whatInput.addEventListener("input", () => {
    d.text = whatInput.value;
  });
  amountInput.addEventListener("input", () => {
    d.amount = amountInput.value;
  });
  getsInput.addEventListener("change", () => {
    d.gets = getsInput.checked;
  });
  spendsInput.addEventListener("change", () => {
    d.gets = !spendsInput.checked;
  });

  return el("div", {}, [
    el("p", {}, [el("a", { href: "#/" }, ["All children"])]),
    el("h1", {}, [child.name]),
    form,
  ]);
}

function missingView(): HTMLElement {
  return el("div", {}, [
    el("p", {}, ["There is nothing here"]),
    el("p", {}, [el("a", { href: "#/" }, ["All children"])]),
  ]);
}
