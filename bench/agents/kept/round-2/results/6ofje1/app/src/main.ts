import { computed, store } from "jods";

// ---- Rules and money -------------------------------------------------------

type Kind = "Train" | "Meals" | "Material" | "Car";
const KINDS: Kind[] = ["Train", "Meals", "Material", "Car"];
const MILE_CENTS = 60; // a mile is worth $0.60
const MEALS_LIMIT = 4000; // $40.00
const REASON_ABOVE = 50000; // the reason is needed above $500.00

type FieldName = "name" | "account" | "reason" | "kind" | "for" | "amount" | "miles";

type Expense = {
  id: number;
  kind: Kind;
  for: string;
  amount: string;
  miles: string;
  shown: { for: boolean; amount: boolean; miles: boolean };
  server: { kind: string; for: string; amount: string; miles: string };
};

let lastId = 0;
function newExpense(): Expense {
  lastId += 1;
  return {
    id: lastId,
    kind: "Train",
    for: "",
    amount: "",
    miles: "",
    shown: { for: false, amount: false, miles: false },
    server: { kind: "", for: "", amount: "", miles: "" },
  };
}

// Whole cents, or null when the text is not a right amount (more than 0, at most two decimals).
function parseCents(text: string): number | null {
  const t = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [whole, fraction = ""] = t.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

// Whole miles above 0, or null.
function parseMiles(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const miles = Number(t);
  return miles > 0 && Number.isSafeInteger(miles * MILE_CENTS) ? miles : null;
}

function formatMoney(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

// What an expense counts for in the total. A wrong or missing amount counts as 0.
function expenseCents(e: Expense): number {
  if (e.kind === "Car") return (parseMiles(e.miles) ?? 0) * MILE_CENTS;
  const cents = parseCents(e.amount) ?? 0;
  return e.kind === "Meals" && cents > MEALS_LIMIT ? 0 : cents;
}

// ---- Problems (the message of a wrong field, or "" when it is right) -------

function nameProblem(): string {
  return claim.name.trim() ? "" : "Please enter your name";
}

function accountProblem(): string {
  return /^\d{8,12}$/.test(claim.account.trim()) ? "" : "Please enter 8 to 12 digits";
}

function reasonProblem(): string {
  return claim.reason.trim() ? "" : "Please give a reason";
}

function forProblem(e: Expense): string {
  return e.for.trim() ? "" : "Please say what it was for";
}

function amountProblem(e: Expense): string {
  const cents = parseCents(e.amount);
  if (cents === null) return "Please enter an amount";
  if (e.kind === "Meals" && cents > MEALS_LIMIT) return "Meals are at most $40.00";
  return "";
}

function milesProblem(e: Expense): string {
  return parseMiles(e.miles) === null ? "Please enter the miles" : "";
}

// ---- State -------------------------------------------------------------------

const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()],
  shown: { name: false, account: false, reason: false },
  server: { name: "", account: "", reason: "" },
  sending: false,
  status: "",
  sendError: "",
  total: computed(function (this: { expenses: Expense[] }): number {
    return this.expenses.reduce((sum, e) => sum + expenseCents(e), 0);
  }),
});

// ---- Elements ------------------------------------------------------------------

let uid = 0;

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  text = "",
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.textContent = text;
  return node;
}

type Field = { box: HTMLDivElement; msg: HTMLSpanElement };

// A label, the control, and a place for its message (outside the label, so the name stays exact).
function makeField(labelText: string, control: HTMLInputElement | HTMLSelectElement): Field {
  uid += 1;
  control.id = `field-${uid}`;
  const msg = make("span", { class: "msg", id: `msg-${uid}` });
  control.setAttribute("aria-describedby", msg.id);
  const box = make("div", { class: "field" });
  box.append(make("label", { for: control.id }, labelText), control, msg);
  return { box, msg };
}

function show(control: HTMLElement, msg: HTMLElement, text: string): void {
  if (msg.textContent !== text) msg.textContent = text;
  control.setAttribute("aria-invalid", text ? "true" : "false");
}

const nameInput = make("input", { type: "text", autocomplete: "name" });
const nameField = makeField("Your name", nameInput);
const accountInput = make("input", { type: "text", inputmode: "numeric", autocomplete: "off" });
const accountField = makeField("Account number", accountInput);
const reasonInput = make("input", { type: "text", autocomplete: "off" });
const reasonField = makeField("Reason", reasonInput);

const list = make("ul", { "aria-label": "Expenses", class: "expenses" });
const addButton = make("button", { type: "button" }, "Add an expense");
const totalP = make("p", { class: "total", "aria-live": "polite" });
const sendButton = make("button", { type: "submit" }, "Send");
const sendMsg = make("p", { class: "msg", role: "alert" });
const statusP = make("p", { role: "status" });
const formEl = make("form", { novalidate: "" });
formEl.append(nameField.box, accountField.box, list, addButton, totalP, sendButton, sendMsg);

const app = document.querySelector<HTMLDivElement>("#app")!;
app.append(make("h1", {}, "Expense claim"), statusP, formEl);

// ---- Expense rows -------------------------------------------------------------

type Money = {
  car: boolean;
  box: HTMLDivElement;
  input: HTMLInputElement;
  msg: HTMLSpanElement;
  worth: HTMLSpanElement | null;
};

type Row = {
  li: HTMLLIElement;
  kind: HTMLSelectElement;
  kindMsg: HTMLSpanElement;
  forInput: HTMLInputElement;
  forMsg: HTMLSpanElement;
  money: Money;
  remove: HTMLButtonElement;
};

const rows = new Map<number, Row>();

function findExpense(id: number): Expense | undefined {
  return claim.expenses.find((e) => e.id === id);
}

// The amount field for an expense, or the miles field and its worth for a car.
function buildMoney(id: number, car: boolean): Money {
  const input = make("input", { type: "text", inputmode: car ? "numeric" : "decimal" });
  const field = makeField(car ? "Miles" : "Amount", input);
  let worth: HTMLSpanElement | null = null;
  if (car) {
    worth = make("span", { class: "worth" }, "$0.00");
    field.box.append(worth);
  }
  input.addEventListener("input", () => {
    const e = findExpense(id);
    if (!e) return;
    if (car) {
      e.miles = input.value;
      e.server.miles = "";
      if (!milesProblem(e)) e.shown.miles = false;
    } else {
      e.amount = input.value;
      e.server.amount = "";
      if (!amountProblem(e)) e.shown.amount = false;
    }
  });
  input.addEventListener("blur", () => {
    const e = findExpense(id);
    if (!e) return;
    if (car && milesProblem(e)) e.shown.miles = true;
    if (!car && amountProblem(e)) e.shown.amount = true;
  });
  return { car, box: field.box, input, msg: field.msg, worth };
}

function createRow(id: number): Row {
  const li = make("li", { class: "expense" });

  const kind = make("select");
  for (const k of KINDS) kind.append(make("option", { value: k }, k));
  const kindField = makeField("Kind", kind);
  kind.addEventListener("change", () => {
    const e = findExpense(id);
    if (!e) return;
    e.kind = kind.value as Kind;
    e.server.kind = "";
    e.server.amount = "";
    e.server.miles = "";
    e.shown.amount = false;
    e.shown.miles = false;
  });

  const forInput = make("input", { type: "text", autocomplete: "off" });
  const forField = makeField("What for", forInput);
  forInput.addEventListener("input", () => {
    const e = findExpense(id);
    if (!e) return;
    e.for = forInput.value;
    e.server.for = "";
    if (!forProblem(e)) e.shown.for = false;
  });
  forInput.addEventListener("blur", () => {
    const e = findExpense(id);
    if (e && forProblem(e)) e.shown.for = true;
  });

  const money = buildMoney(id, false);

  const remove = make("button", { type: "button" }, "Remove");
  remove.addEventListener("click", () => removeExpense(id));

  li.append(kindField.box, forField.box, money.box, remove);
  return { li, kind, kindMsg: kindField.msg, forInput, forMsg: forField.msg, money, remove };
}

function removeExpense(id: number): void {
  const index = claim.expenses.findIndex((e) => e.id === id);
  if (index < 0 || claim.expenses.length === 1) return;
  claim.expenses.splice(index, 1);
  const before = claim.expenses[Math.max(0, index - 1)];
  if (before) rows.get(before.id)?.forInput.focus();
}

function updateRow(row: Row, e: Expense): void {
  if (row.kind.value !== e.kind) row.kind.value = e.kind;
  show(row.kind, row.kindMsg, e.server.kind);

  if (row.forInput.value !== e.for) row.forInput.value = e.for;
  show(row.forInput, row.forMsg, e.server.for || (e.shown.for ? forProblem(e) : ""));

  const car = e.kind === "Car";
  if (row.money.car !== car) {
    const next = buildMoney(e.id, car);
    row.money.box.replaceWith(next.box);
    row.money = next;
  }
  const m = row.money;
  if (car) {
    if (m.input.value !== e.miles) m.input.value = e.miles;
    show(m.input, m.msg, e.server.miles || (e.shown.miles ? milesProblem(e) : ""));
  } else {
    if (m.input.value !== e.amount) m.input.value = e.amount;
    show(m.input, m.msg, e.server.amount || (e.shown.amount ? amountProblem(e) : ""));
  }
  if (m.worth) m.worth.textContent = formatMoney(expenseCents(e));

  row.remove.disabled = claim.expenses.length === 1;
}

addButton.addEventListener("click", () => {
  const e = newExpense();
  claim.expenses.push(e);
  rows.get(e.id)?.forInput.focus();
});

// ---- Name, account and reason -----------------------------------------------

nameInput.addEventListener("input", () => {
  claim.name = nameInput.value;
  claim.server.name = "";
  if (!nameProblem()) claim.shown.name = false;
});
nameInput.addEventListener("blur", () => {
  if (nameProblem()) claim.shown.name = true;
});

accountInput.addEventListener("input", () => {
  claim.account = accountInput.value;
  claim.server.account = "";
  if (!accountProblem()) claim.shown.account = false;
});
accountInput.addEventListener("blur", () => {
  if (accountProblem()) claim.shown.account = true;
});

reasonInput.addEventListener("input", () => {
  claim.reason = reasonInput.value;
  claim.server.reason = "";
  if (!reasonProblem()) claim.shown.reason = false;
});
reasonInput.addEventListener("blur", () => {
  if (claim.total > REASON_ABOVE && reasonProblem()) claim.shown.reason = true;
});

// ---- Rendering -----------------------------------------------------------------

function render(): void {
  // Rows: keep the existing elements, add new ones, remove the ones that are gone.
  const live = new Set(claim.expenses.map((e) => e.id));
  for (const [id, row] of rows) {
    if (!live.has(id)) {
      row.li.remove();
      rows.delete(id);
    }
  }
  claim.expenses.forEach((e, index) => {
    let row = rows.get(e.id);
    if (!row) {
      row = createRow(e.id);
      rows.set(e.id, row);
    }
    if (list.children[index] !== row.li) list.insertBefore(row.li, list.children[index] ?? null);
    updateRow(row, e);
  });

  if (nameInput.value !== claim.name) nameInput.value = claim.name;
  show(nameInput, nameField.msg, claim.server.name || (claim.shown.name ? nameProblem() : ""));

  if (accountInput.value !== claim.account) accountInput.value = claim.account;
  show(accountInput, accountField.msg, claim.server.account || (claim.shown.account ? accountProblem() : ""));

  const needReason = claim.total > REASON_ABOVE;
  if (needReason) {
    if (!reasonField.box.isConnected) sendButton.before(reasonField.box);
  } else {
    reasonField.box.remove();
  }
  if (reasonInput.value !== claim.reason) reasonInput.value = claim.reason;
  show(
    reasonInput,
    reasonField.msg,
    needReason ? claim.server.reason || (claim.shown.reason ? reasonProblem() : "") : "",
  );

  totalP.textContent = `Total: ${formatMoney(claim.total)}`;
  sendButton.disabled = claim.sending;
  sendMsg.textContent = claim.sendError;
  statusP.textContent = claim.status;
}

// ---- Sending ------------------------------------------------------------------

type Mark = { input: HTMLElement; mark: () => void };

async function send(): Promise<void> {
  if (claim.sending) return;

  const needReason = claim.total > REASON_ABOVE;
  const wrong: Mark[] = [];
  const check = (input: HTMLElement, problem: string, mark: () => void): void => {
    if (problem) wrong.push({ input, mark });
  };

  check(nameInput, nameProblem(), () => {
    claim.shown.name = true;
  });
  check(accountInput, accountProblem(), () => {
    claim.shown.account = true;
  });
  for (const e of claim.expenses) {
    const row = rows.get(e.id);
    if (!row) continue;
    check(row.forInput, forProblem(e), () => {
      e.shown.for = true;
    });
    if (e.kind === "Car") {
      check(row.money.input, milesProblem(e), () => {
        e.shown.miles = true;
      });
    } else {
      check(row.money.input, amountProblem(e), () => {
        e.shown.amount = true;
      });
    }
  }
  if (needReason) {
    check(reasonInput, reasonProblem(), () => {
      claim.shown.reason = true;
    });
  }
  if (wrong.length > 0) {
    for (const w of wrong) w.mark();
    wrong[0].input.focus();
    return;
  }

  const ids = claim.expenses.map((e) => e.id);
  const body = {
    name: claim.name.trim(),
    account: claim.account.trim(),
    expenses: claim.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: parseMiles(e.miles) ?? 0 }
        : { kind: e.kind, for: e.for.trim(), amount: parseCents(e.amount) ?? 0 },
    ),
    ...(needReason ? { reason: claim.reason.trim() } : {}),
  };

  claim.sending = true;
  claim.status = "";
  claim.sendError = "";
  claim.server.name = "";
  claim.server.account = "";
  claim.server.reason = "";
  for (const e of claim.expenses) {
    e.server.kind = "";
    e.server.for = "";
    e.server.amount = "";
    e.server.miles = "";
  }

  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = asRecord(await response.json().catch(() => null));
    if (response.ok) finishSuccess(data);
    else finishFailure(data, ids);
  } catch {
    claim.sendError = "The claim could not be sent";
  } finally {
    claim.sending = false;
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function finishSuccess(data: Record<string, unknown>): void {
  const number = typeof data.number === "string" ? data.number : "";
  claim.status = number ? `Claim ${number} was sent` : "Claim was sent";
  // Name and account stay; the rest is as in a new claim.
  claim.reason = "";
  claim.shown.name = false;
  claim.shown.account = false;
  claim.shown.reason = false;
  claim.expenses.splice(0, claim.expenses.length, newExpense());
}

const FIELD_NAMES = new Map<string, FieldName>([
  ["name", "name"],
  ["your name", "name"],
  ["account", "account"],
  ["account number", "account"],
  ["reason", "reason"],
  ["kind", "kind"],
  ["for", "for"],
  ["what for", "for"],
  ["amount", "amount"],
  ["miles", "miles"],
]);

function fieldName(value: unknown): FieldName | null {
  return typeof value === "string" ? (FIELD_NAMES.get(value.trim().toLowerCase()) ?? null) : null;
}

function addText(old: string, text: string): string {
  return old ? `${old} ${text}` : text;
}

function placeOnClaim(field: FieldName | null, text: string): boolean {
  if (field === "name" || field === "account") {
    claim.server[field] = addText(claim.server[field], text);
    return true;
  }
  if (field === "reason" && claim.total > REASON_ABOVE) {
    claim.server.reason = addText(claim.server.reason, text);
    return true;
  }
  return false;
}

function placeOnExpense(e: Expense, field: FieldName | null, text: string): boolean {
  switch (field) {
    case "kind":
    case "for":
      e.server[field] = addText(e.server[field], text);
      return true;
    case "amount":
      if (e.kind === "Car") return false;
      e.server.amount = addText(e.server.amount, text);
      return true;
    case "miles":
      if (e.kind !== "Car") return false;
      e.server.miles = addText(e.server.miles, text);
      return true;
    default:
      return false;
  }
}

function finishFailure(data: Record<string, unknown>, ids: number[]): void {
  const errors = Array.isArray(data.errors) ? (data.errors as unknown[]) : [];
  const loose: string[] = [];

  for (const item of errors) {
    const error = asRecord(item);
    const text = typeof error.text === "string" && error.text ? error.text : "The claim could not be sent";
    const field = fieldName(error.field);
    const index = typeof error.expense === "number" ? error.expense : -1;
    const expense = index >= 0 && index < ids.length ? findExpense(ids[index]) : undefined;
    const placed = expense ? placeOnExpense(expense, field, text) : placeOnClaim(field, text);
    if (!placed) loose.push(text);
  }

  if (errors.length === 0) {
    loose.push(typeof data.error === "string" && data.error ? data.error : "The claim could not be sent");
  }
  claim.sendError = loose.join(" ");
}

formEl.addEventListener("submit", (event) => {
  event.preventDefault();
  void send();
});

// ---- Start ----------------------------------------------------------------------

claim.subscribe(render);
