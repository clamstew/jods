import { store } from "jods";
import { persist } from "jods/persist/local";

// Amounts are whole cents. A negative amount is money the child spent.
type Entry = { id: string; text: string; amount: number };
type Child = { id: string; name: string; entries: Entry[] };

// The old page owns OLD_KEY and must keep finding it unchanged, so the new
// page saves only under NEW_KEY.
const OLD_KEY = "pocket-money";
const NEW_KEY = "pocket-money-v2";

const root = document.querySelector<HTMLDivElement>("#app")!;

const state = store({
  children: [] as Child[],
  nextId: 1,
  migrated: false,
});

function newId(): string {
  const id = String(state.nextId);
  state.nextId += 1;
  return id;
}

function isEntry(e: any): boolean {
  return (
    !!e &&
    typeof e === "object" &&
    typeof e.id === "string" &&
    typeof e.text === "string" &&
    Number.isSafeInteger(e.amount)
  );
}

function isChild(c: any): boolean {
  return (
    !!c &&
    typeof c === "object" &&
    typeof c.id === "string" &&
    typeof c.name === "string" &&
    Array.isArray(c.entries) &&
    c.entries.every(isEntry)
  );
}

// Loads what this page saved before. Runs before the import below.
persist(state, NEW_KEY, {
  validate: (d: any) =>
    !!d &&
    Array.isArray(d.children) &&
    d.children.every(isChild) &&
    Number.isSafeInteger(d.nextId) &&
    typeof d.migrated === "boolean",
});

// Reads the old page's data once. Anything unusable gives no children.
function importOldChildren(): Child[] {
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
  for (const [name, list] of Object.entries(data as Record<string, unknown>)) {
    if (!Array.isArray(list)) return [];
    const entries: Entry[] = [];
    for (const item of list) {
      if (!Array.isArray(item) || item.length !== 2) return [];
      const [text, amount] = item;
      if (typeof text !== "string" || typeof amount !== "string") return [];
      if (!/^-?\d+(\.\d+)?$/.test(amount)) return [];
      const cents = Math.round(Number(amount) * 100);
      if (!Number.isSafeInteger(cents)) return [];
      entries.push({ id: newId(), text, amount: cents });
    }
    children.push({ id: newId(), name, entries });
  }
  return children;
}

if (!state.migrated) {
  for (const child of importOldChildren()) state.children.push(child);
  state.migrated = true;
}

function findChild(cid: string): Child | undefined {
  return state.children.find((c) => c.id === cid);
}

function balance(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.amount, 0);
}

function money(cents: number): string {
  return (cents < 0 ? "-" : "") + "$" + (Math.abs(cents) / 100).toFixed(2);
}

function signedMoney(cents: number): string {
  return (cents < 0 ? "-" : "+") + "$" + (Math.abs(cents) / 100).toFixed(2);
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...kids: Array<Node | string | false | null | undefined>
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("on")) {
      el.addEventListener(key.slice(2), value as EventListener);
    } else if (key in el) {
      (el as any)[key] = value;
    } else {
      el.setAttribute(key, String(value));
    }
  }
  for (const kid of kids) {
    if (kid === false || kid === null || kid === undefined) continue;
    el.append(kid);
  }
  return el;
}

type Route =
  | { view: "home" }
  | { view: "child"; cid: string }
  | { view: "new"; cid: string }
  | { view: "edit"; cid: string; eid: string }
  | { view: "missing" };

function parseRoute(): Route {
  const parts = location.hash
    .replace(/^#/, "")
    .split("/")
    .filter((p) => p !== "");
  if (parts.length === 0) return { view: "home" };
  if (parts[0] !== "child" || parts.length < 2) return { view: "missing" };
  const cid = parts[1];
  if (parts.length === 2) return { view: "child", cid };
  if (parts.length === 3 && parts[2] === "new") return { view: "new", cid };
  if (parts.length === 4 && parts[2] === "entry") {
    return { view: "edit", cid, eid: parts[3] };
  }
  return { view: "missing" };
}

function missingView(): HTMLElement {
  return h(
    "main",
    {},
    h("p", {}, "There is nothing here"),
    h("p", {}, h("a", { href: "#/" }, "All children")),
  );
}

function homeView(): HTMLElement {
  const nameInput = h("input", { type: "text" });
  const total = state.children.reduce((sum, c) => sum + balance(c), 0);

  const form = h(
    "form",
    {
      onsubmit: (e: Event) => {
        e.preventDefault();
        const name = nameInput.value.trim();
        if (name === "") return;
        if (state.children.some((c) => c.name.trim() === name)) return;
        state.children.push({ id: newId(), name, entries: [] });
        nameInput.value = "";
      },
    },
    h("label", {}, "New child ", nameInput),
    " ",
    h("button", { type: "submit" }, "Add"),
  );

  return h(
    "main",
    {},
    h("h1", {}, "Pocket money"),
    h(
      "ul",
      { "aria-label": "Children" },
      ...state.children.map((c) =>
        h(
          "li",
          {},
          h("a", { href: `#/child/${c.id}` }, c.name),
          " ",
          h("span", {}, money(balance(c))),
        ),
      ),
    ),
    h("p", {}, `All together: ${money(total)}`),
    form,
  );
}

function removeEntry(cid: string, eid: string): void {
  const child = findChild(cid);
  if (!child) return;
  const index = child.entries.findIndex((e) => e.id === eid);
  if (index >= 0) child.entries.splice(index, 1);
}

function childView(child: Child): HTMLElement {
  const newestFirst = [...child.entries].reverse();
  return h(
    "main",
    {},
    h("h1", {}, child.name),
    h("p", {}, `Balance: ${money(balance(child))}`),
    h("p", {}, h("a", { href: `#/child/${child.id}/new` }, "New entry")),
    h(
      "ul",
      { "aria-label": "Entries" },
      ...newestFirst.map((e) =>
        h(
          "li",
          {},
          h("span", {}, e.text),
          " ",
          h("span", {}, signedMoney(e.amount)),
          " ",
          h("a", { href: `#/child/${child.id}/entry/${e.id}` }, "Change"),
          " ",
          h(
            "button",
            {
              type: "button",
              onclick: () => removeEntry(child.id, e.id),
            },
            "Remove",
          ),
        ),
      ),
    ),
    h("p", {}, h("a", { href: "#/" }, "All children")),
  );
}

function entryForm(child: Child, entry: Entry | null): HTMLElement {
  const cid = child.id;
  const eid = entry ? entry.id : null;

  const getsRadio = h("input", {
    type: "radio",
    name: "kind",
    value: "gets",
    checked: entry === null || entry.amount >= 0,
  });
  const spendsRadio = h("input", {
    type: "radio",
    name: "kind",
    value: "spends",
    checked: entry !== null && entry.amount < 0,
  });
  const whatInput = h("input", { type: "text", value: entry ? entry.text : "" });
  const amountInput = h("input", {
    type: "text",
    inputmode: "decimal",
    value: entry ? (Math.abs(entry.amount) / 100).toFixed(2) : "",
  });
  const errorText = h("p", { role: "alert" });

  const form = h(
    "form",
    {
      onsubmit: (e: Event) => {
        e.preventDefault();
        const text = whatInput.value.trim();
        const raw = amountInput.value.trim();
        const dollars = /^(\d+\.?\d*|\.\d+)$/.test(raw) ? Number(raw) : 0;
        const cents = Math.round(dollars * 100);
        if (text === "" || !(cents > 0) || !Number.isSafeInteger(cents)) {
          errorText.textContent = "Please fill in both fields";
          return;
        }
        const amount = spendsRadio.checked ? -cents : cents;

        const current = findChild(cid);
        if (current) {
          if (eid === null) {
            current.entries.push({ id: newId(), text, amount });
          } else {
            const target = current.entries.find((x) => x.id === eid);
            if (target) {
              target.text = text;
              target.amount = amount;
            }
          }
        }
        // Replace the form in the history, so "Back" does not return to it.
        location.replace(`#/child/${cid}`);
        render();
      },
    },
    h(
      "fieldset",
      {},
      h("label", {}, getsRadio, " Gets"),
      " ",
      h("label", {}, spendsRadio, " Spends"),
    ),
    h("p", {}, h("label", {}, "What for ", whatInput)),
    h("p", {}, h("label", {}, "Amount ", amountInput)),
    errorText,
    h("button", { type: "submit" }, "Save"),
    " ",
    h(
      "button",
      {
        type: "button",
        onclick: () => {
          location.replace(`#/child/${cid}`);
          render();
        },
      },
      "Cancel",
    ),
  );

  return h(
    "main",
    {},
    h("h1", {}, child.name),
    h("h2", {}, entry === null ? "New entry" : "Change entry"),
    form,
    h("p", {}, h("a", { href: "#/" }, "All children")),
  );
}

function render(): void {
  const route = parseRoute();
  if (route.view === "home") {
    root.replaceChildren(homeView());
    return;
  }
  if (route.view === "missing") {
    root.replaceChildren(missingView());
    return;
  }
  const child = findChild(route.cid);
  if (!child) {
    root.replaceChildren(missingView());
    return;
  }
  if (route.view === "child") {
    root.replaceChildren(childView(child));
    return;
  }
  if (route.view === "new") {
    root.replaceChildren(entryForm(child, null));
    return;
  }
  const entry = child.entries.find((e) => e.id === route.eid);
  root.replaceChildren(entry ? entryForm(child, entry) : missingView());
}

// True while a form is open for a child or entry that still exists. Then a
// change in the store must not redraw the form, or what was typed is lost.
function formIsOpen(): boolean {
  const route = parseRoute();
  if (route.view !== "new" && route.view !== "edit") return false;
  const child = findChild(route.cid);
  if (!child) return false;
  return route.view === "new" || child.entries.some((e) => e.id === route.eid);
}

state.subscribe(() => {
  if (!formIsOpen()) render();
});
window.addEventListener("hashchange", render);
render();
