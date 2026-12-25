import { store } from "jods";
import { persist } from "jods/persist/local";

type Entry = { id: string; text: string; cents: number };
type Child = { id: string; name: string; entries: Entry[] };
type OldEntry = { text: string; cents: number };
type OldChild = { name: string; entries: OldEntry[] };

// The new page's own data. The old page's key is never written.
const STORE_KEY = "pocket-money-v2";
const OLD_KEY = "pocket-money";
const IMPORTED_KEY = "pocket-money-v2-imported";

const state = store({ children: [] as Child[] });
const app = document.querySelector<HTMLDivElement>("#app")!;

persist(state, STORE_KEY, {
  validate: (data) => isValidData(data),
});
importOldOnce();

// Runs once now and again after each change to the data.
state.subscribe(() => render());
window.addEventListener("hashchange", () => render());
app.addEventListener("click", onClick);
app.addEventListener("submit", onSubmit);

// ---------- Data helpers ----------

function isValidData(data: any): boolean {
  return (
    !!data &&
    typeof data === "object" &&
    Array.isArray(data.children) &&
    data.children.every(
      (c: any) =>
        !!c &&
        typeof c.id === "string" &&
        typeof c.name === "string" &&
        Array.isArray(c.entries) &&
        c.entries.every(
          (e: any) =>
            !!e &&
            typeof e.id === "string" &&
            typeof e.text === "string" &&
            Number.isSafeInteger(e.cents),
        ),
    )
  );
}

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function balanceOf(child: Child): number {
  return child.entries.reduce((sum, e) => sum + e.cents, 0);
}

// 1250 -> "12.50"
function plain(cents: number): string {
  const abs = Math.abs(cents);
  return `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

// 1250 -> "$12.50", -250 -> "-$2.50", with sign: "+$12.50"
function money(cents: number, withSign = false): string {
  if (cents < 0) return `-$${plain(cents)}`;
  return withSign ? `+$${plain(cents)}` : `$${plain(cents)}`;
}

// "12.50" -> 1250. Only digits and one dot; must be above 0 after rounding to cents.
function parseAmount(raw: string): number | null {
  const v = raw.trim();
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(v)) return null;
  const cents = Math.round(Number(v) * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) return null;
  return cents;
}

function esc(s: string): string {
  const map: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return s.replace(/[&<>"']/g, (c) => map[c]);
}

// ---------- One-time import of the old page's data ----------

function importOldOnce(): void {
  let done: boolean;
  try {
    done = localStorage.getItem(IMPORTED_KEY) === "1";
  } catch {
    return; // storage blocked: nothing to import into
  }
  if (done) return;

  for (const old of readOld()) {
    if (state.children.some((c) => c.name === old.name)) continue;
    state.children.push({
      id: newId(),
      name: old.name,
      entries: old.entries.map((e) => ({ id: newId(), text: e.text, cents: e.cents })),
    });
  }

  try {
    localStorage.setItem(IMPORTED_KEY, "1");
  } catch {
    // ignore: the page works without saving
  }
}

function readOld(): OldChild[] {
  let raw: string | null;
  try {
    raw = localStorage.getItem(OLD_KEY);
  } catch {
    return [];
  }
  if (raw === null) return [];
  try {
    return parseOld(raw) ?? [];
  } catch {
    return [];
  }
}

// JSON.parse would reorder keys such as "10" before "Mia", so the top-level
// object is read by hand to keep the children in the order they were saved.
// Each value is still checked by JSON.parse. Returns null if anything is wrong.
function parseOld(s: string): OldChild[] | null {
  let i = 0;
  const ws = () => {
    while (i < s.length && " \t\r\n".includes(s[i])) i++;
  };
  const strEnd = (start: number): number => {
    let j = start + 1;
    while (j < s.length) {
      if (s[j] === "\\") j += 2;
      else if (s[j] === '"') return j + 1;
      else j++;
    }
    return -1;
  };
  const valueEnd = (start: number): number => {
    if (s[start] === '"') return strEnd(start);
    if (s[start] === "[" || s[start] === "{") {
      let depth = 0;
      let j = start;
      while (j < s.length) {
        const ch = s[j];
        if (ch === '"') {
          j = strEnd(j);
          if (j < 0) return -1;
          continue;
        }
        if (ch === "[" || ch === "{") depth++;
        else if (ch === "]" || ch === "}") {
          depth--;
          if (depth === 0) return j + 1;
        }
        j++;
      }
      return -1;
    }
    let j = start;
    while (j < s.length && !",]} \t\r\n".includes(s[j])) j++;
    return j;
  };

  ws();
  if (s[i] !== "{") return null;
  i++;
  const out: OldChild[] = [];
  const names = new Set<string>();

  ws();
  if (s[i] === "}") {
    i++;
  } else {
    for (;;) {
      ws();
      if (s[i] !== '"') return null;
      const keyEnd = strEnd(i);
      if (keyEnd < 0) return null;
      const name: string = JSON.parse(s.slice(i, keyEnd));
      i = keyEnd;
      ws();
      if (s[i] !== ":") return null;
      i++;
      ws();
      const valEnd = valueEnd(i);
      if (valEnd < 0) return null;
      const entries = toOldEntries(JSON.parse(s.slice(i, valEnd)));
      if (entries === null) return null;
      i = valEnd;
      ws();
      if (!names.has(name)) {
        names.add(name);
        out.push({ name, entries });
      }
      if (s[i] === ",") {
        i++;
        continue;
      }
      if (s[i] === "}") {
        i++;
        break;
      }
      return null;
    }
  }
  ws();
  if (i !== s.length) return null;
  return out;
}

function toOldEntries(value: unknown): OldEntry[] | null {
  if (!Array.isArray(value)) return null;
  const out: OldEntry[] = [];
  for (const pair of value) {
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      typeof pair[0] !== "string" ||
      typeof pair[1] !== "string"
    ) {
      return null;
    }
    if (!/^-?\d+(\.\d+)?$/.test(pair[1])) return null;
    const cents = Math.round(Number(pair[1]) * 100);
    if (!Number.isSafeInteger(cents)) return null;
    out.push({ text: pair[0], cents });
  }
  return out;
}

// ---------- Routes ----------

type Route =
  | { view: "all" }
  | { view: "child"; cid: string }
  | { view: "new"; cid: string }
  | { view: "entry"; cid: string; eid: string }
  | { view: "missing" };

function parseRoute(): Route {
  const path = location.hash.replace(/^#/, "");
  if (path === "" || path === "/") return { view: "all" };
  const p = path.split("/");
  if (p[0] !== "") return { view: "missing" };
  const rest = p.slice(1);
  if (rest[0] === "child" && rest[1]) {
    if (rest.length === 2) return { view: "child", cid: rest[1] };
    if (rest.length === 3 && rest[2] === "new") return { view: "new", cid: rest[1] };
    if (rest.length === 4 && rest[2] === "entry" && rest[3]) {
      return { view: "entry", cid: rest[1], eid: rest[3] };
    }
  }
  return { view: "missing" };
}

// ---------- Rendering ----------

function render(): void {
  // Render from a plain copy. Reading the whole copy also makes this render
  // run again after any change to the data.
  const data: { children: Child[] } = JSON.parse(
    JSON.stringify({ children: state.children }),
  );
  const route = parseRoute();

  let html: string;
  if (route.view === "all") {
    html = allView(data.children);
  } else if (route.view === "missing") {
    html = missingView();
  } else {
    const child = data.children.find((c) => c.id === route.cid);
    if (!child) {
      html = missingView();
    } else if (route.view === "child") {
      html = childView(child);
    } else if (route.view === "new") {
      html = entryFormView(child, undefined);
    } else {
      const entry = child.entries.find((e) => e.id === route.eid);
      html = entry ? entryFormView(child, entry) : missingView();
    }
  }
  app.innerHTML = html;
}

function allView(children: Child[]): string {
  const total = children.reduce((sum, c) => sum + balanceOf(c), 0);
  const items = children
    .map(
      (c) =>
        `<li><a href="#/child/${esc(c.id)}">${esc(c.name)}</a> <span>${money(balanceOf(c))}</span></li>`,
    )
    .join("");
  return `
    <h1>Pocket money</h1>
    <ul aria-label="Children">${items}</ul>
    <form data-form="add-child">
      <label for="new-child">New child</label>
      <input id="new-child" type="text" autocomplete="off">
      <button type="submit">Add</button>
    </form>
    <p>All together: ${money(total)}</p>`;
}

function childView(child: Child): string {
  const cid = esc(child.id);
  const items = child.entries
    .slice()
    .reverse()
    .map(
      (e) => `<li>
        <span>${esc(e.text)}</span>
        <span>${money(e.cents, true)}</span>
        <a href="#/child/${cid}/entry/${esc(e.id)}">Change</a>
        <button type="button" data-action="remove" data-child="${cid}" data-entry="${esc(e.id)}">Remove</button>
      </li>`,
    )
    .join("");
  return `
    <p><a href="#/">All children</a></p>
    <h1>${esc(child.name)}</h1>
    <p>Balance: ${money(balanceOf(child))}</p>
    <p><a href="#/child/${cid}/new">New entry</a></p>
    <ul aria-label="Entries">${items}</ul>`;
}

function entryFormView(child: Child, entry: Entry | undefined): string {
  const cid = esc(child.id);
  const spends = entry !== undefined && entry.cents < 0;
  const text = entry ? entry.text : "";
  const amount = entry ? plain(entry.cents) : "";
  return `
    <p><a href="#/">All children</a></p>
    <h1>${esc(child.name)}</h1>
    <form data-form="entry" data-child="${cid}" data-entry="${esc(entry ? entry.id : "")}">
      <input type="radio" id="kind-gets" name="kind" value="gets" ${spends ? "" : "checked"}>
      <label for="kind-gets">Gets</label>
      <input type="radio" id="kind-spends" name="kind" value="spends" ${spends ? "checked" : ""}>
      <label for="kind-spends">Spends</label>
      <p>
        <label for="what-for">What for</label>
        <input id="what-for" type="text" value="${esc(text)}">
      </p>
      <p>
        <label for="amount">Amount</label>
        <input id="amount" type="text" inputmode="decimal" value="${esc(amount)}">
      </p>
      <p id="form-error" class="error" role="alert"></p>
      <button type="submit">Save</button>
      <button type="button" data-action="cancel" data-child="${cid}">Cancel</button>
    </form>`;
}

function missingView(): string {
  return `
    <p>There is nothing here</p>
    <p><a href="#/">All children</a></p>`;
}

// ---------- Actions ----------

function onClick(ev: MouseEvent): void {
  if (!(ev.target instanceof Element)) return;
  const btn = ev.target.closest<HTMLElement>("[data-action]");
  if (!btn) return;

  if (btn.dataset.action === "remove") {
    const child = state.children.find((c) => c.id === btn.dataset.child);
    if (!child) return;
    const index = child.entries.findIndex((e) => e.id === btn.dataset.entry);
    if (index >= 0) child.entries.splice(index, 1);
  } else if (btn.dataset.action === "cancel") {
    // replace: Back must not lead to the form again
    location.replace(`#/child/${btn.dataset.child ?? ""}`);
  }
}

function onSubmit(ev: Event): void {
  ev.preventDefault();
  if (!(ev.target instanceof HTMLFormElement)) return;
  if (ev.target.dataset.form === "add-child") addChild(ev.target);
  else if (ev.target.dataset.form === "entry") saveEntry(ev.target);
}

function addChild(form: HTMLFormElement): void {
  const input = form.querySelector<HTMLInputElement>("#new-child");
  if (!input) return;
  const name = input.value.trim();
  if (name === "" || state.children.some((c) => c.name === name)) return;
  state.children.push({ id: newId(), name, entries: [] });
  input.value = "";
}

function saveEntry(form: HTMLFormElement): void {
  const cid = form.dataset.child ?? "";
  const eid = form.dataset.entry ?? "";
  const textInput = form.querySelector<HTMLInputElement>("#what-for");
  const amountInput = form.querySelector<HTMLInputElement>("#amount");
  const kind = form.querySelector<HTMLInputElement>('input[name="kind"]:checked');
  const error = form.querySelector<HTMLElement>("#form-error");
  if (!textInput || !amountInput || !error) return;

  const text = textInput.value.trim();
  const cents = parseAmount(amountInput.value);
  if (text === "" || cents === null) {
    error.textContent = "Please fill in both fields";
    return;
  }
  const child = state.children.find((c) => c.id === cid);
  if (!child) {
    location.replace(`#/child/${cid}`);
    return;
  }
  const signed = kind?.value === "spends" ? -cents : cents;

  if (eid === "") {
    child.entries.push({ id: newId(), text, cents: signed });
  } else {
    const entry = child.entries.find((e) => e.id === eid);
    if (!entry) {
      location.replace(`#/child/${cid}`);
      return;
    }
    // changed in place, so it keeps its place in the list
    entry.text = text;
    entry.cents = signed;
  }
  // replace: Back must not lead to the form again
  location.replace(`#/child/${cid}`);
}
