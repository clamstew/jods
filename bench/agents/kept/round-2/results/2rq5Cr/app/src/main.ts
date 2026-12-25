import { store } from "jods";

type Kind = "Train" | "Meals" | "Material" | "Car";
type Expense = { id: number; kind: Kind; for: string; amount: string; miles: string };
type Msg = { text: string; server: boolean };

const EXPENSE_FIELDS: readonly string[] = ["kind", "for", "amount", "miles"];
const MILE_CENTS = 60;
const MEALS_MAX_CENTS = 4000;
const REASON_OVER_CENTS = 50000;

// The whole claim. Messages are keyed by "name", "account", "reason", or "<expense id>.<field>",
// so they stay with their own expense when others are added or removed.
const state = store({
  name: "",
  account: "",
  reason: "",
  expenses: [] as Expense[],
  msgs: {} as Record<string, Msg>,
  sending: false,
  status: "",
  general: "",
});

let nextId = 1;
function newExpense(): Expense {
  return { id: nextId++, kind: "Train", for: "", amount: "", miles: "" };
}

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const form = $<HTMLFormElement>("claim");
const list = $<HTMLUListElement>("expenses");

// ---- money and numbers ------------------------------------------------------

// Cents from text like "12", "12.5" or "12.50". Null if wrong.
function centsOf(text: string): number | null {
  const t = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [whole, cents = ""] = t.split(".");
  return Number(whole) * 100 + Number(cents.padEnd(2, "0"));
}

function milesOf(text: string): number | null {
  const t = text.trim();
  return /^\d+$/.test(t) && Number(t) > 0 ? Number(t) : null;
}

// Cents of a non-car expense if they are right, else null.
function amountCents(e: Expense): number | null {
  const c = centsOf(e.amount);
  if (c === null || c <= 0) return null;
  if (e.kind === "Meals" && c > MEALS_MAX_CENTS) return null;
  return c;
}

// What an expense counts for in the total. A wrong or missing number counts as 0.
function worthOf(e: Expense): number {
  if (e.kind === "Car") {
    const miles = milesOf(e.miles);
    return miles === null ? 0 : miles * MILE_CENTS;
  }
  return amountCents(e) ?? 0;
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

function total(): number {
  return state.expenses.reduce((sum, e) => sum + worthOf(e), 0);
}

// ---- checks -----------------------------------------------------------------

// The message for a field that is wrong, or "" if it is right.
function problemOf(key: string): string {
  if (key === "name") return state.name.trim() ? "" : "Please enter your name";
  if (key === "account") return /^\d{8,12}$/.test(state.account) ? "" : "Please enter 8 to 12 digits";
  if (key === "reason") return state.reason.trim() ? "" : "Please give a reason";
  const dot = key.indexOf(".");
  const e = state.expenses.find((x) => x.id === Number(key.slice(0, dot)));
  if (!e) return "";
  switch (key.slice(dot + 1)) {
    case "for":
      return e.for.trim() ? "" : "Please say what it was for";
    case "amount": {
      const c = centsOf(e.amount);
      if (c === null || c <= 0) return "Please enter an amount";
      return amountCents(e) === null ? "Meals are at most $40.00" : "";
    }
    case "miles":
      return milesOf(e.miles) === null ? "Please enter the miles" : "";
    default:
      return "";
  }
}

// The fields that are on the page now, in page order. Hidden ones are left out.
function visibleKeys(): string[] {
  const keys = ["name", "account"];
  for (const e of state.expenses) {
    keys.push(`${e.id}.kind`, `${e.id}.for`);
    keys.push(`${e.id}.${e.kind === "Car" ? "miles" : "amount"}`);
  }
  if (total() > REASON_OVER_CENTS) keys.push("reason");
  return keys;
}

// A message that is shown is updated while typing, and removed as soon as the field is right.
// A message from the server stays until its field is changed.
function typed(...keys: string[]) {
  for (const key of keys) {
    const shown = state.msgs[key];
    if (!shown?.text) continue;
    state.msgs[key] = shown.server ? { text: "", server: false } : { text: problemOf(key), server: false };
  }
}

function msgText(key: string): string {
  return state.msgs[key]?.text ?? "";
}

// Server fields: name, account and reason at the top, others with the expense index.
function keyFromServer(field: unknown, expense: unknown, ids: number[]): string | null {
  if (field === "name" || field === "account" || field === "reason") return field;
  if (
    typeof field === "string" &&
    EXPENSE_FIELDS.includes(field) &&
    typeof expense === "number" &&
    Number.isInteger(expense) &&
    expense >= 0 &&
    expense < ids.length
  ) {
    return `${ids[expense]}.${field}`;
  }
  return null;
}

// ---- the page ---------------------------------------------------------------

function keyOf(el: Element): string | null {
  const field = el.getAttribute("data-f");
  if (!field) return null;
  const row = el.closest("li");
  return row ? `${row.getAttribute("data-id")}.${field}` : field;
}

function controlOf(key: string): HTMLInputElement | HTMLSelectElement | null {
  const dot = key.indexOf(".");
  const scope: Element | null = dot < 0 ? form : list.querySelector(`li[data-id="${key.slice(0, dot)}"]`);
  const field = dot < 0 ? key : key.slice(dot + 1);
  return scope?.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-f="${field}"]`) ?? null;
}

function setText(el: Element, text: string) {
  if (el.textContent !== text) el.textContent = text;
}

// Sets a field only when it differs, so the caret and selection stay where they are.
function setValue(el: HTMLInputElement | HTMLSelectElement, value: string) {
  if (el.value !== value) el.value = value;
}

function paintKey(key: string, text: string) {
  controlOf(key)?.setAttribute("aria-invalid", text ? "true" : "false");
  const err = document.getElementById(`err-${key.replace(".", "-")}`);
  if (err) setText(err, text);
}

const rows = new Map<number, HTMLLIElement>();

function rowHtml(id: number): string {
  return `
    <div class="field">
      <label for="kind-${id}">Kind</label>
      <select id="kind-${id}" data-f="kind" aria-describedby="err-${id}-kind">
        <option>Train</option><option>Meals</option><option>Material</option><option>Car</option>
      </select>
      <span class="error" id="err-${id}-kind"></span>
    </div>
    <div class="field">
      <label for="for-${id}">What for</label>
      <input id="for-${id}" data-f="for" aria-describedby="err-${id}-for" />
      <span class="error" id="err-${id}-for"></span>
    </div>
    <div class="field" data-show="amount">
      <label for="amount-${id}">Amount</label>
      <input id="amount-${id}" data-f="amount" inputmode="decimal" aria-describedby="err-${id}-amount" />
      <span class="error" id="err-${id}-amount"></span>
    </div>
    <div class="field" data-show="miles">
      <label for="miles-${id}">Miles</label>
      <input id="miles-${id}" data-f="miles" inputmode="numeric" aria-describedby="err-${id}-miles" />
      <span class="worth" data-worth></span>
      <span class="error" id="err-${id}-miles"></span>
    </div>
    <button type="button" data-action="remove">Remove</button>
  `;
}

function rowFor(id: number): HTMLLIElement {
  let row = rows.get(id);
  if (!row) {
    row = document.createElement("li");
    row.setAttribute("data-id", String(id));
    row.innerHTML = rowHtml(id);
    rows.set(id, row);
  }
  return row;
}

function paintExpense(e: Expense) {
  const row = rowFor(e.id);
  const car = e.kind === "Car";
  setValue(row.querySelector<HTMLSelectElement>('[data-f="kind"]')!, e.kind);
  setValue(row.querySelector<HTMLInputElement>('[data-f="for"]')!, e.for);
  setValue(row.querySelector<HTMLInputElement>('[data-f="amount"]')!, e.amount);
  setValue(row.querySelector<HTMLInputElement>('[data-f="miles"]')!, e.miles);
  row.querySelector<HTMLElement>('[data-show="amount"]')!.hidden = car;
  row.querySelector<HTMLElement>('[data-show="miles"]')!.hidden = !car;
  setText(row.querySelector("[data-worth]")!, money(worthOf(e)));
  for (const field of EXPENSE_FIELDS) paintKey(`${e.id}.${field}`, msgText(`${e.id}.${field}`));
  row.querySelector<HTMLButtonElement>('[data-action="remove"]')!.disabled =
    state.sending || state.expenses.length < 2;
}

function render() {
  // Nothing can be changed while the claim is being sent.
  for (const c of form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>("input, select, button")) {
    c.disabled = state.sending;
  }

  const live = new Set(state.expenses.map((e) => e.id));
  for (const id of [...rows.keys()]) if (!live.has(id)) rows.delete(id);
  const wanted = state.expenses.map((e) => rowFor(e.id));
  const current = [...list.children];
  if (current.length !== wanted.length || wanted.some((row, i) => current[i] !== row)) {
    list.replaceChildren(...wanted);
  }
  for (const e of state.expenses) paintExpense(e);

  setValue($<HTMLInputElement>("name"), state.name);
  setValue($<HTMLInputElement>("account"), state.account);
  setValue($<HTMLInputElement>("reason"), state.reason);
  for (const key of ["name", "account", "reason"]) paintKey(key, msgText(key));

  const sum = total();
  setText($("total"), `Total: ${money(sum)}`);
  $("reason-field").hidden = sum <= REASON_OVER_CENTS;
  setText($("general"), state.general);
  setText($("status"), state.status);
}

// ---- actions ----------------------------------------------------------------

function onInput(ev: Event) {
  const el = ev.target as HTMLInputElement | HTMLSelectElement;
  const key = keyOf(el);
  if (!key) return;
  const value = el.value;
  const dot = key.indexOf(".");
  if (dot < 0) {
    if (key === "name") state.name = value;
    else if (key === "account") state.account = value;
    else state.reason = value;
    typed(key);
    return;
  }
  const e = state.expenses.find((x) => x.id === Number(key.slice(0, dot)));
  if (!e) return;
  switch (key.slice(dot + 1)) {
    case "kind":
      e.kind = value as Kind;
      typed(`${e.id}.amount`, `${e.id}.miles`);
      break;
    case "for":
      e.for = value;
      typed(key);
      break;
    case "amount":
      e.amount = value;
      typed(key);
      break;
    case "miles":
      e.miles = value;
      typed(key);
      break;
  }
}

// A field that is wrong when it is left shows its message.
function onLeave(ev: Event) {
  const key = keyOf(ev.target as Element);
  if (!key || state.msgs[key]?.server) return;
  state.msgs[key] = { text: problemOf(key), server: false };
}

function addExpense() {
  const e = newExpense();
  state.expenses.push(e);
  render();
  controlOf(`${e.id}.kind`)?.focus();
}

function removeExpense(id: number) {
  const at = state.expenses.findIndex((e) => e.id === id);
  if (at < 0 || state.expenses.length < 2) return;
  state.expenses.splice(at, 1);
  render();
  const next = state.expenses[Math.min(at, state.expenses.length - 1)];
  controlOf(`${next.id}.kind`)?.focus();
}

// Shows the server's refusal. Each message goes to its field, anything else goes near Send.
function refused(data: unknown, ids: number[]) {
  const body = (data ?? {}) as { error?: unknown; errors?: unknown };
  const items: unknown[] = Array.isArray(body.errors) ? body.errors : [];
  const keys = visibleKeys();
  const msgs: Record<string, Msg> = {};
  const rest: string[] = [];
  for (const item of items) {
    const err = (item ?? {}) as { field?: unknown; expense?: unknown; text?: unknown };
    const text = typeof err.text === "string" && err.text ? err.text : "The claim could not be sent";
    const key = keyFromServer(err.field, err.expense, ids);
    if (key !== null && keys.includes(key)) {
      const before = msgs[key];
      msgs[key] = { text: before ? `${before.text} ${text}` : text, server: true };
    } else {
      rest.push(text);
    }
  }
  if (Object.keys(msgs).length === 0 && rest.length === 0) {
    rest.push(typeof body.error === "string" && body.error ? body.error : "The claim could not be sent");
  }
  state.msgs = msgs;
  state.general = rest.join(" ");
}

async function send() {
  if (state.sending) return;
  state.status = "";
  state.general = "";

  const msgs: Record<string, Msg> = {};
  let first = "";
  for (const key of visibleKeys()) {
    const text = problemOf(key);
    if (!text) continue;
    msgs[key] = { text, server: false };
    if (!first) first = key;
  }
  state.msgs = msgs;
  if (first) {
    render();
    controlOf(first)?.focus();
    return;
  }

  const ids = state.expenses.map((e) => e.id);
  const sum = total();
  const payload = {
    name: state.name.trim(),
    account: state.account,
    expenses: state.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: milesOf(e.miles)! }
        : { kind: e.kind, for: e.for.trim(), amount: amountCents(e)! },
    ),
    ...(sum > REASON_OVER_CENTS ? { reason: state.reason.trim() } : {}),
  };

  state.sending = true;
  render();
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data: unknown = await response.json().catch(() => null);
    if (response.ok) {
      const number = (data as { number?: unknown } | null)?.number;
      state.status = typeof number === "string" ? `Claim ${number} was sent` : "The claim was sent";
      state.reason = "";
      state.expenses.splice(0, state.expenses.length, newExpense());
      state.msgs = {};
    } else {
      refused(data, ids);
    }
  } catch {
    state.general = "The claim could not be sent";
  } finally {
    state.sending = false;
    render();
  }
}

// ---- start ------------------------------------------------------------------

form.addEventListener("input", onInput);
form.addEventListener("focusout", onLeave);
form.addEventListener("click", (ev) => {
  const button = (ev.target as Element).closest("button");
  if (!button || button.disabled) return;
  const row = button.closest("li");
  const action = button.getAttribute("data-action");
  if (action === "add") addExpense();
  else if (action === "remove" && row) removeExpense(Number(row.getAttribute("data-id")));
});
form.addEventListener("submit", (ev) => {
  ev.preventDefault();
  void send();
});

state.expenses.push(newExpense());
state.subscribe(render);
