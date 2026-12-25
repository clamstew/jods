import { onUpdate, store } from "jods";
import { reconcileList } from "jods/list";

type Kind = "Train" | "Meals" | "Material" | "Car";
const KINDS: Kind[] = ["Train", "Meals", "Material", "Car"];

type Expense = { id: number; kind: Kind; for: string; amount: string; miles: string };

const MEALS_LIMIT = 4000; // cents
const REASON_LIMIT = 50000; // cents, the total above which a reason is needed
const CENTS_PER_MILE = 60;

let nextId = 1;
function newExpense(): Expense {
  return { id: nextId++, kind: "Train", for: "", amount: "", miles: "" };
}

const state = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()],
  // Keys of fields whose message may show: set when the field was left, or when Send found it wrong.
  shown: {} as Record<string, boolean>,
  // Messages from the server, by field key. They stay until the field changes or the claim is sent again.
  serverErrors: {} as Record<string, string>,
  notice: "",
  done: "",
  sending: false,
});

// ---- Values and checks ----

type ServerItem = { field?: unknown; expense?: unknown; text?: unknown };
type Reply = { number?: unknown; error?: unknown; errors?: unknown };

function findExpense(id: number) {
  return state.expenses.find((e) => e.id === id);
}

function edit(id: number, change: (e: Expense) => void): void {
  const expense = findExpense(id);
  if (expense) change(expense);
}

/** Cents for a text such as `12`, `12.5` or `12.50`; null when it is not that. */
function parseCents(text: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** A valid amount in cents, or null when it is wrong. */
function amountOf(e: Expense): number | null {
  const cents = parseCents(e.amount);
  if (cents === null || cents <= 0) return null;
  if (e.kind === "Meals" && cents > MEALS_LIMIT) return null;
  return cents;
}

/** A valid number of miles, or null when it is wrong. */
function milesOf(e: Expense): number | null {
  const text = e.miles.trim();
  if (!/^\d+$/.test(text)) return null;
  const miles = Number(text);
  return Number.isSafeInteger(miles) && miles > 0 ? miles : null;
}

/** What the expense counts in the total, in cents. A wrong amount counts as 0. */
function expenseCents(e: Expense): number {
  if (e.kind === "Car") {
    const miles = milesOf(e);
    return miles === null ? 0 : miles * CENTS_PER_MILE;
  }
  return amountOf(e) ?? 0;
}

function totalCents(): number {
  return state.expenses.reduce((sum, e) => sum + expenseCents(e), 0);
}

function needsReason(): boolean {
  return totalCents() > REASON_LIMIT;
}

function fmt(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

/** The message for a field that is wrong, or "" when it is right. Keys: `name`, `account`, `reason`, or `field-id`. */
function fieldError(key: string): string {
  if (key === "name") return state.name.trim() ? "" : "Please enter your name";
  if (key === "account") return /^\d{8,12}$/.test(state.account.trim()) ? "" : "Please enter 8 to 12 digits";
  if (key === "reason") return needsReason() && !state.reason.trim() ? "Please give a reason" : "";
  const [field, id] = key.split("-");
  const e = findExpense(Number(id));
  if (!e) return "";
  if (field === "for") return e.for.trim() ? "" : "Please say what it was for";
  if (field === "amount") {
    const cents = parseCents(e.amount);
    if (cents !== null && e.kind === "Meals" && cents > MEALS_LIMIT) return "Meals are at most $40.00";
    return amountOf(e) === null ? "Please enter an amount" : "";
  }
  if (field === "miles") return milesOf(e) === null ? "Please enter the miles" : "";
  return "";
}

/** The keys of the fields that are shown, in page order. */
function fieldKeys(): string[] {
  const keys = ["name", "account"];
  for (const e of state.expenses) {
    keys.push(`for-${e.id}`, e.kind === "Car" ? `miles-${e.id}` : `amount-${e.id}`);
  }
  if (needsReason()) keys.push("reason");
  return keys;
}

// ---- State changes ----

function markShown(key: string): void {
  if (!state.shown[key]) state.shown = { ...state.shown, [key]: true };
}

function clearServerError(key: string): void {
  if (!(key in state.serverErrors)) return;
  const rest = { ...state.serverErrors };
  delete rest[key];
  state.serverErrors = rest;
}

// ---- Building the page ----

type Slot = {
  control: HTMLInputElement | HTMLSelectElement;
  message: HTMLElement;
  wrap: HTMLElement;
};
const slots = new Map<string, Slot>();

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

function makeField(key: string, text: string, control: HTMLInputElement | HTMLSelectElement): HTMLElement {
  control.id = key;
  const message = make("span", { className: "message" });
  const wrap = make("span", { className: "field" }, make("label", { htmlFor: key }, text), " ", control, message);
  slots.set(key, { control, message, wrap });
  control.addEventListener("blur", () => markShown(key));
  return wrap;
}

function textField(key: string, text: string, write: (value: string) => void, inputMode = ""): HTMLElement {
  const input = make("input", { type: "text", inputMode });
  input.addEventListener("input", () => {
    write(input.value); // store first, so the render that follows keeps what was typed
    clearServerError(key);
  });
  return makeField(key, text, input);
}

function setValue(key: string, value: string): void {
  const slot = slots.get(key);
  if (slot && slot.control.value !== value) slot.control.value = value;
}

function setMessage(key: string): void {
  const slot = slots.get(key);
  if (!slot) return;
  const text = state.serverErrors[key] || (state.shown[key] ? fieldError(key) : "");
  slot.message.textContent = text;
  slot.control.setAttribute("aria-invalid", String(text !== ""));
}

function createRow(id: number): HTMLLIElement {
  const k = (field: string) => `${field}-${id}`;

  const kindSelect = make("select", {}, ...KINDS.map((kind) => make("option", { value: kind, textContent: kind })));
  kindSelect.addEventListener("change", () => {
    const kind = kindSelect.value as Kind;
    edit(id, (e) => (e.kind = kind));
    clearServerError(k("kind"));
  });

  const forField = textField(k("for"), "What for", (v) => edit(id, (e) => (e.for = v)));
  const amountField = textField(k("amount"), "Amount", (v) => edit(id, (e) => (e.amount = v)), "decimal");
  const milesField = textField(k("miles"), "Miles", (v) => edit(id, (e) => (e.miles = v)), "numeric");
  milesField.append(make("span", { className: "worth" }));

  const remove = make("button", { type: "button", className: "remove", textContent: "Remove" });
  remove.addEventListener("click", () => {
    const index = state.expenses.findIndex((e) => e.id === id);
    if (index >= 0 && state.expenses.length > 1) state.expenses.splice(index, 1);
  });

  return make(
    "li",
    {},
    makeField(k("kind"), "Kind", kindSelect),
    forField,
    amountField,
    milesField,
    remove
  );
}

function updateRow(row: HTMLLIElement, e: Expense): void {
  const car = e.kind === "Car";
  const k = (field: string) => `${field}-${e.id}`;
  setValue(k("kind"), e.kind);
  setValue(k("for"), e.for);
  setValue(k("amount"), e.amount);
  setValue(k("miles"), e.miles);
  slots.get(k("amount"))!.wrap.hidden = car;
  slots.get(k("miles"))!.wrap.hidden = !car;
  row.querySelector(".worth")!.textContent = fmt(expenseCents(e));
  for (const field of ["for", "amount", "miles"]) setMessage(k(field));
  row.querySelector<HTMLButtonElement>(".remove")!.disabled = state.expenses.length <= 1;
}

const nameField = textField("name", "Your name", (v) => (state.name = v));
const accountField = textField("account", "Account number", (v) => (state.account = v), "numeric");
const expenseList = make("ul", { className: "expenses" });
expenseList.setAttribute("aria-label", "Expenses");
const addButton = make("button", { type: "button", textContent: "Add an expense" });
addButton.addEventListener("click", () => {
  state.expenses.push(newExpense());
});
const totalText = make("p", { className: "total" });
const reasonField = textField("reason", "Reason", (v) => (state.reason = v));
const sendButton = make("button", { type: "submit", textContent: "Send" });
const notice = make("p", { className: "notice" });
notice.setAttribute("role", "alert");

const fieldset = make(
  "fieldset",
  {},
  make("div", {}, nameField),
  make("div", {}, accountField),
  expenseList,
  addButton,
  totalText,
  reasonField,
  make("div", {}, sendButton),
  notice
);
const form = make("form", { noValidate: true }, fieldset);
const done = make("p", { className: "done" });
done.setAttribute("role", "status");

// ---- Sending ----

function keyFor(item: ServerItem, ids: number[], kinds: Kind[], hasReason: boolean): string | null {
  const field = item.field;
  if (field === "name" || field === "account") return field;
  if (field === "reason") return hasReason ? "reason" : null;
  if (field !== "kind" && field !== "for" && field !== "amount" && field !== "miles") return null;
  const index = item.expense;
  if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= ids.length) return null;
  // The expense's own kind decides which of the two amount fields is on screen.
  const kind = kinds[index];
  const name = field === "amount" || field === "miles" ? (kind === "Car" ? "miles" : "amount") : field;
  return `${name}-${ids[index]}`;
}

function showErrors(reply: Reply | null, ids: number[], kinds: Kind[], hasReason: boolean): void {
  const raw = reply?.errors;
  const items: ServerItem[] = Array.isArray(raw) ? raw : [];
  const general: string[] = [];
  let named = 0;
  for (const item of items) {
    const text = typeof item?.text === "string" ? item.text : "";
    if (!text) continue;
    const key = keyFor(item, ids, kinds, hasReason);
    if (key) {
      state.serverErrors = { ...state.serverErrors, [key]: text };
      named++;
    } else {
      general.push(text);
    }
  }
  if (typeof reply?.error === "string" && reply.error) general.push(reply.error);
  if (general.length > 0) state.notice = general.join(" ");
  else if (named === 0) state.notice = "The claim could not be sent";
}

async function send(): Promise<void> {
  if (state.sending) return;
  state.notice = "";
  state.done = "";

  const wrong = fieldKeys().filter((key) => fieldError(key) !== "");
  if (wrong.length > 0) {
    for (const key of wrong) markShown(key);
    slots.get(wrong[0])?.control.focus();
    return;
  }

  const ids = state.expenses.map((e) => e.id);
  const kinds = state.expenses.map((e) => e.kind);
  const hasReason = needsReason();
  const body = {
    name: state.name.trim(),
    account: state.account.trim(),
    expenses: state.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: milesOf(e) ?? 0 }
        : { kind: e.kind, for: e.for.trim(), amount: amountOf(e) ?? 0 }
    ),
    ...(hasReason ? { reason: state.reason.trim() } : {}),
  };

  state.serverErrors = {};
  state.sending = true;
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const reply = (await response.json().catch(() => null)) as Reply | null;
    if (response.ok && reply && reply.number !== undefined) {
      state.done = `Claim ${String(reply.number)} was sent`;
      // Name and account stay; everything else starts again as a new claim.
      state.expenses = [newExpense()];
      state.reason = "";
      state.shown = {};
      state.serverErrors = {};
    } else {
      showErrors(reply, ids, kinds, hasReason);
    }
  } catch {
    state.notice = "The claim could not be sent";
  } finally {
    state.sending = false;
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void send();
});

// ---- Rendering ----

function render(): void {
  fieldset.disabled = state.sending;
  setValue("name", state.name);
  setValue("account", state.account);
  setValue("reason", state.reason);
  setMessage("name");
  setMessage("account");
  setMessage("reason");
  reasonField.hidden = !needsReason();
  totalText.textContent = `Total: ${fmt(totalCents())}`;
  notice.textContent = state.notice;
  done.textContent = state.done;
  reconcileList<Expense, HTMLLIElement>(expenseList, state.expenses, (e) => e.id, (e, _index, node) => {
    const row = node ?? createRow(e.id);
    updateRow(row, e);
    return row;
  });
}

const app = document.querySelector<HTMLDivElement>("#app")!;
app.replaceChildren(make("h1", { textContent: "Expense claim" }), form, done);
onUpdate(state, render);
