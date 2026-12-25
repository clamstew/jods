import { store } from "jods";

type Kind = "Train" | "Meals" | "Material" | "Car";
type TopField = "name" | "account" | "reason";
type ExpenseField = "kind" | "for" | "amount" | "miles";

type Expense = {
  id: number;
  kind: Kind;
  for: string;
  amount: string;
  miles: string;
  // Has the field been left (or Send pressed)? Its message shows only then.
  shown: Record<"for" | "amount" | "miles", boolean>;
  // Message from the server, until the field is changed or the claim is sent again.
  server: Record<ExpenseField, string>;
};

type Form = {
  name: string;
  account: string;
  reason: string;
  expenses: Expense[];
  shown: Record<TopField, boolean>;
  server: Record<TopField, string>;
  sending: boolean;
  status: string;
  general: string;
};

const MILE_CENTS = 60;
const MEALS_MAX_CENTS = 4000;
const REASON_ABOVE_CENTS = 50000;

// Field names the server may use: the JSON names and the labels on the page.
const TOP_FIELDS = new Map<string, TopField>([
  ["name", "name"],
  ["Your name", "name"],
  ["account", "account"],
  ["Account number", "account"],
  ["reason", "reason"],
  ["Reason", "reason"],
]);
const EXPENSE_FIELDS = new Map<string, ExpenseField>([
  ["kind", "kind"],
  ["Kind", "kind"],
  ["for", "for"],
  ["What for", "for"],
  ["amount", "amount"],
  ["Amount", "amount"],
  ["miles", "miles"],
  ["Miles", "miles"],
]);

let nextId = 1;

function newExpense(): Expense {
  return {
    id: nextId++,
    kind: "Train",
    for: "",
    amount: "",
    miles: "",
    shown: { for: false, amount: false, miles: false },
    server: { kind: "", for: "", amount: "", miles: "" },
  };
}

const form = store<Form>({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()],
  shown: { name: false, account: false, reason: false },
  server: { name: "", account: "", reason: "" },
  sending: false,
  status: "",
  general: "",
});

// ---- Rules ----

// Cents for a text like "12", "12.5" or "12.50". Null when wrong or not above 0.
function parseAmount(text: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents > 0 ? cents : null;
}

// A whole number of miles above 0. Null when wrong.
function parseMiles(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const miles = Number(trimmed);
  return miles > 0 ? miles : null;
}

function nameProblem(): string {
  return form.name.trim() ? "" : "Please enter your name";
}

function accountProblem(): string {
  return /^\d{8,12}$/.test(form.account.trim()) ? "" : "Please enter 8 to 12 digits";
}

function reasonProblem(): string {
  return form.reason.trim() ? "" : "Please give a reason";
}

function forProblem(e: Expense): string {
  return e.for.trim() ? "" : "Please say what it was for";
}

function amountProblem(e: Expense): string {
  const cents = parseAmount(e.amount);
  if (cents === null) return "Please enter an amount";
  if (e.kind === "Meals" && cents > MEALS_MAX_CENTS) return "Meals are at most $40.00";
  return "";
}

function milesProblem(e: Expense): string {
  return parseMiles(e.miles) === null ? "Please enter the miles" : "";
}

// The amount field, or the miles field for a car.
function valueProblem(e: Expense): string {
  return e.kind === "Car" ? milesProblem(e) : amountProblem(e);
}

// What an expense counts for the total, in cents. Wrong or missing counts as 0.
function countedCents(e: Expense): number {
  if (valueProblem(e) !== "") return 0;
  if (e.kind === "Car") return (parseMiles(e.miles) ?? 0) * MILE_CENTS;
  return parseAmount(e.amount) ?? 0;
}

function totalCents(): number {
  return form.expenses.reduce((sum, e) => sum + countedCents(e), 0);
}

function reasonNeeded(): boolean {
  return totalCents() > REASON_ABOVE_CENTS;
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

// ---- Page ----

function el<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing ${selector}`);
  return found;
}

el<HTMLDivElement>("#app").innerHTML = `
  <h1>Expense claim</h1>
  <form id="claim" novalidate>
    <label for="name">Your name</label>
    <input id="name" type="text" autocomplete="name" aria-describedby="name-msg">
    <p class="error" id="name-msg" hidden></p>

    <label for="account">Account number</label>
    <input id="account" type="text" inputmode="numeric" aria-describedby="account-msg">
    <p class="error" id="account-msg" hidden></p>

    <ul id="expenses" aria-label="Expenses"></ul>
    <button type="button" id="add">Add an expense</button>

    <p id="total">Total: $0.00</p>

    <div id="reason-group" hidden>
      <label for="reason">Reason</label>
      <input id="reason" type="text" aria-describedby="reason-msg">
      <p class="error" id="reason-msg" hidden></p>
    </div>

    <button type="submit" id="send">Send</button>
    <p class="error" id="general" role="alert" hidden></p>
    <p id="status" role="status"></p>
  </form>
`;

const claimForm = el<HTMLFormElement>("#claim");
const nameEl = el<HTMLInputElement>("#name");
const nameMsg = el<HTMLElement>("#name-msg");
const accountEl = el<HTMLInputElement>("#account");
const accountMsg = el<HTMLElement>("#account-msg");
const expenseList = el<HTMLUListElement>("#expenses");
const addBtn = el<HTMLButtonElement>("#add");
const totalEl = el<HTMLElement>("#total");
const reasonGroup = el<HTMLDivElement>("#reason-group");
const reasonEl = el<HTMLInputElement>("#reason");
const reasonMsg = el<HTMLElement>("#reason-msg");
const sendBtn = el<HTMLButtonElement>("#send");
const generalEl = el<HTMLElement>("#general");
const statusEl = el<HTMLElement>("#status");

type Row = {
  li: HTMLLIElement;
  kind: HTMLSelectElement;
  kindMsg: HTMLElement;
  for: HTMLInputElement;
  forMsg: HTMLElement;
  amountGroup: HTMLElement;
  amount: HTMLInputElement;
  amountMsg: HTMLElement;
  milesGroup: HTMLElement;
  miles: HTMLInputElement;
  worth: HTMLElement;
  milesMsg: HTMLElement;
  remove: HTMLButtonElement;
};

// One row per expense, kept while the expense lives, so typing keeps its focus.
const rows = new Map<number, Row>();

function createRow(id: number): Row {
  const li = document.createElement("li");
  li.innerHTML = `
    <label for="e${id}-kind">Kind</label>
    <select id="e${id}-kind" data-role="kind">
      <option value="Train">Train</option>
      <option value="Meals">Meals</option>
      <option value="Material">Material</option>
      <option value="Car">Car</option>
    </select>
    <p class="error" data-role="kind-msg" hidden></p>

    <label for="e${id}-for">What for</label>
    <input id="e${id}-for" type="text" data-role="for">
    <p class="error" data-role="for-msg" hidden></p>

    <div data-role="amount-group">
      <label for="e${id}-amount">Amount</label>
      <input id="e${id}-amount" type="text" inputmode="decimal" data-role="amount">
      <p class="error" data-role="amount-msg" hidden></p>
    </div>

    <div data-role="miles-group" hidden>
      <label for="e${id}-miles">Miles</label>
      <input id="e${id}-miles" type="text" inputmode="numeric" data-role="miles">
      <span data-role="worth"></span>
      <p class="error" data-role="miles-msg" hidden></p>
    </div>

    <button type="button" data-role="remove">Remove</button>
  `;

  const part = <T extends Element>(role: string): T => {
    const found = li.querySelector<T>(`[data-role="${role}"]`);
    if (!found) throw new Error(`Missing ${role}`);
    return found;
  };
  const row: Row = {
    li,
    kind: part<HTMLSelectElement>("kind"),
    kindMsg: part<HTMLElement>("kind-msg"),
    for: part<HTMLInputElement>("for"),
    forMsg: part<HTMLElement>("for-msg"),
    amountGroup: part<HTMLElement>("amount-group"),
    amount: part<HTMLInputElement>("amount"),
    amountMsg: part<HTMLElement>("amount-msg"),
    milesGroup: part<HTMLElement>("miles-group"),
    miles: part<HTMLInputElement>("miles"),
    worth: part<HTMLElement>("worth"),
    milesMsg: part<HTMLElement>("miles-msg"),
    remove: part<HTMLButtonElement>("remove"),
  };

  // Look the expense up by id each time: it may have been removed.
  const expense = () => form.expenses.find((e) => e.id === id);

  row.kind.addEventListener("change", () => {
    const e = expense();
    if (!e) return;
    e.kind = row.kind.value as Kind;
    e.server.kind = "";
  });
  row.for.addEventListener("input", () => {
    const e = expense();
    if (!e) return;
    e.for = row.for.value;
    e.server.for = "";
  });
  row.for.addEventListener("blur", () => {
    const e = expense();
    if (e) e.shown.for = true;
  });
  row.amount.addEventListener("input", () => {
    const e = expense();
    if (!e) return;
    e.amount = row.amount.value;
    e.server.amount = "";
  });
  row.amount.addEventListener("blur", () => {
    const e = expense();
    if (e) e.shown.amount = true;
  });
  row.miles.addEventListener("input", () => {
    const e = expense();
    if (!e) return;
    e.miles = row.miles.value;
    e.server.miles = "";
  });
  row.miles.addEventListener("blur", () => {
    const e = expense();
    if (e) e.shown.miles = true;
  });
  row.remove.addEventListener("click", () => {
    form.expenses = form.expenses.filter((e) => e.id !== id);
    // The focused button is gone: put the focus on "Add an expense".
    if (document.activeElement === null || document.activeElement === document.body) {
      addBtn.focus();
    }
  });

  return row;
}

function showMessage(field: HTMLInputElement | HTMLSelectElement, msg: HTMLElement, text: string) {
  msg.textContent = text;
  msg.hidden = text === "";
  field.setAttribute("aria-invalid", String(text !== ""));
}

function syncRows() {
  const wanted = new Set(form.expenses.map((e) => e.id));
  for (const [id, row] of rows) {
    if (!wanted.has(id)) {
      rows.delete(id);
      row.li.remove();
    }
  }
  form.expenses.forEach((e, index) => {
    let row = rows.get(e.id);
    if (!row) {
      row = createRow(e.id);
      rows.set(e.id, row);
    }
    if (expenseList.children.item(index) !== row.li) {
      expenseList.insertBefore(row.li, expenseList.children.item(index));
    }
  });
}

function updateRow(e: Expense) {
  const row = rows.get(e.id);
  if (!row) return;
  const car = e.kind === "Car";
  row.kind.value = e.kind;
  row.amountGroup.hidden = car;
  row.milesGroup.hidden = !car;
  row.worth.textContent = car ? money(countedCents(e)) : "";
  showMessage(row.kind, row.kindMsg, e.server.kind);
  showMessage(row.for, row.forMsg, e.server.for || (e.shown.for ? forProblem(e) : ""));
  showMessage(
    row.amount,
    row.amountMsg,
    car ? "" : e.server.amount || (e.shown.amount ? amountProblem(e) : ""),
  );
  showMessage(
    row.miles,
    row.milesMsg,
    car ? e.server.miles || (e.shown.miles ? milesProblem(e) : "") : "",
  );
  row.remove.disabled = form.expenses.length === 1;
}

// Runs now, and after each change. It only writes to the page, never to the store.
function render() {
  syncRows();
  for (const e of form.expenses) updateRow(e);

  totalEl.textContent = `Total: ${money(totalCents())}`;

  showMessage(
    nameEl,
    nameMsg,
    form.server.name || (form.shown.name ? nameProblem() : ""),
  );
  showMessage(
    accountEl,
    accountMsg,
    form.server.account || (form.shown.account ? accountProblem() : ""),
  );
  const needReason = reasonNeeded();
  reasonGroup.hidden = !needReason;
  showMessage(
    reasonEl,
    reasonMsg,
    needReason ? form.server.reason || (form.shown.reason ? reasonProblem() : "") : "",
  );

  generalEl.textContent = form.general;
  generalEl.hidden = form.general === "";
  statusEl.textContent = form.status;
  sendBtn.disabled = form.sending;
}

// ---- Input ----

nameEl.addEventListener("input", () => {
  form.name = nameEl.value;
  form.server.name = "";
});
nameEl.addEventListener("blur", () => {
  form.shown.name = true;
});
accountEl.addEventListener("input", () => {
  form.account = accountEl.value;
  form.server.account = "";
});
accountEl.addEventListener("blur", () => {
  form.shown.account = true;
});
reasonEl.addEventListener("input", () => {
  form.reason = reasonEl.value;
  form.server.reason = "";
});
reasonEl.addEventListener("blur", () => {
  form.shown.reason = true;
});

addBtn.addEventListener("click", () => {
  const e = newExpense();
  form.expenses.push(e);
  rows.get(e.id)?.kind.focus();
});

claimForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void send();
});

// ---- Send ----

// The first field that is wrong, in page order, or null.
function firstProblem(): HTMLElement | null {
  if (nameProblem()) return nameEl;
  if (accountProblem()) return accountEl;
  for (const e of form.expenses) {
    const row = rows.get(e.id);
    if (!row) continue;
    if (forProblem(e)) return row.for;
    if (valueProblem(e)) return e.kind === "Car" ? row.miles : row.amount;
  }
  if (reasonNeeded() && reasonProblem()) return reasonEl;
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function textOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

async function send(): Promise<void> {
  if (form.sending) return;
  form.status = "";
  form.general = "";
  form.shown.name = true;
  form.shown.account = true;
  form.shown.reason = true;
  for (const e of form.expenses) {
    e.shown.for = true;
    e.shown.amount = true;
    e.shown.miles = true;
  }
  const wrong = firstProblem();
  if (wrong) {
    wrong.focus();
    return;
  }

  // Snapshot of the expenses, so the server's index can be matched to an id.
  const ids = form.expenses.map((e) => e.id);
  const body = {
    name: form.name.trim(),
    account: form.account.trim(),
    expenses: form.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: parseMiles(e.miles) ?? 0 }
        : { kind: e.kind, for: e.for.trim(), amount: parseAmount(e.amount) ?? 0 },
    ),
    ...(totalCents() > REASON_ABOVE_CENTS ? { reason: form.reason.trim() } : {}),
  };

  form.server.name = "";
  form.server.account = "";
  form.server.reason = "";
  for (const e of form.expenses) {
    e.server.kind = "";
    e.server.for = "";
    e.server.amount = "";
    e.server.miles = "";
  }

  form.sending = true;
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data: unknown = await response.json().catch(() => null);
    if (response.ok) {
      claimSent(data);
    } else {
      claimRefused(data, ids);
    }
  } catch {
    form.general = "The claim could not be sent";
  } finally {
    form.sending = false;
  }
}

function claimSent(data: unknown) {
  const number = isRecord(data) ? textOf(data.number) : "";
  form.status = number ? `Claim ${number} was sent` : "Claim was sent";
  // A new claim, but the name and the account number stay.
  form.expenses = [newExpense()];
  form.reason = "";
  reasonEl.value = "";
  form.shown.name = false;
  form.shown.account = false;
  form.shown.reason = false;
}

function claimRefused(data: unknown, ids: number[]) {
  const errors: unknown[] = isRecord(data) && Array.isArray(data.errors) ? data.errors : [];
  const near: string[] = [];
  for (const item of errors) {
    const error: Record<string, unknown> = isRecord(item) ? item : {};
    const text = textOf(error.text) || "The claim could not be sent";
    const field = textOf(error.field);
    if (!placeError(field, error.expense, text, ids)) near.push(text);
  }
  if (errors.length === 0) {
    const message = isRecord(data) ? textOf(data.error) : "";
    near.push(message || "The claim could not be sent");
  }
  form.general = near.join(" ");
}

// Puts the text at its field. False when the field is not on the page now.
function placeError(field: string, expense: unknown, text: string, ids: number[]): boolean {
  const top = TOP_FIELDS.get(field);
  if (top) {
    if (top === "reason" && !reasonNeeded()) return false;
    form.server[top] = text;
    return true;
  }
  if (typeof expense === "number" && Number.isInteger(expense) && expense >= 0 && expense < ids.length) {
    const target = form.expenses.find((e) => e.id === ids[expense]);
    const which = EXPENSE_FIELDS.get(field);
    if (!target || !which) return false;
    if (which === "amount" && target.kind === "Car") return false;
    if (which === "miles" && target.kind !== "Car") return false;
    target.server[which] = text;
    return true;
  }
  return false;
}

form.subscribe(() => render());
