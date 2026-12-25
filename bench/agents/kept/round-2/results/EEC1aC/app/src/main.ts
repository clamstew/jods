import { store } from "jods";
import { html, render } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";

// A field: what is typed, whether its message is shown (after leaving it or after Send),
// and the message the server gave for it (kept until the field is changed or Send is pressed again).
type Field = { value: string; shown: boolean; server: string };
type Expense = { id: number; kind: Kind; what: Field; amount: Field; miles: Field };

const MAX_MEALS_CENTS = 4000;
const REASON_ABOVE_CENTS = 50000;
const MILE_CENTS = 60;

const emptyField = (): Field => ({ value: "", shown: false, server: "" });
let nextId = 1;
const newExpense = (): Expense => ({
  id: nextId++,
  kind: "Train",
  what: emptyField(),
  amount: emptyField(),
  miles: emptyField(),
});

const state = store({
  name: emptyField(),
  account: emptyField(),
  reason: emptyField(),
  expenses: [newExpense()] as Expense[],
  busy: false,
  sent: "",
  general: "",
});

// Parses "12", "12.5", "12.50" into cents. Returns null when wrong.
function amountCents(text: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

// Parses a whole number of miles. Returns null when wrong.
function milesValue(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const miles = Number(trimmed);
  return miles > 0 && Number.isSafeInteger(miles * MILE_CENTS) ? miles : null;
}

// Messages: "" when the field is right.
function nameError(): string {
  return state.name.value.trim() ? "" : "Please enter your name";
}
function accountError(): string {
  return /^\d{8,12}$/.test(state.account.value.trim()) ? "" : "Please enter 8 to 12 digits";
}
function reasonError(): string {
  return state.reason.value.trim() ? "" : "Please give a reason";
}
function whatError(e: Expense): string {
  return e.what.value.trim() ? "" : "Please say what it was for";
}
function amountError(e: Expense): string {
  const cents = amountCents(e.amount.value);
  if (cents === null) return "Please enter an amount";
  if (e.kind === "Meals" && cents > MAX_MEALS_CENTS) return "Meals are at most $40.00";
  return "";
}
function milesError(e: Expense): string {
  return milesValue(e.miles.value) === null ? "Please enter the miles" : "";
}

// The amount field of an expense: miles for a car, otherwise the amount.
function valueError(e: Expense): string {
  return e.kind === "Car" ? milesError(e) : amountError(e);
}
function valueId(e: Expense): string {
  return (e.kind === "Car" ? "miles-" : "amount-") + e.id;
}

// What an expense is worth in cents. Wrong or missing counts as 0.
function expenseCents(e: Expense): number {
  if (e.kind === "Car") {
    const miles = milesValue(e.miles.value);
    return miles === null ? 0 : miles * MILE_CENTS;
  }
  const cents = amountCents(e.amount.value);
  if (cents === null) return 0;
  if (e.kind === "Meals" && cents > MAX_MEALS_CENTS) return 0;
  return cents;
}

function totalCents(): number {
  return state.expenses.reduce((sum, e) => sum + expenseCents(e), 0);
}

function reasonShown(): boolean {
  return totalCents() > REASON_ABOVE_CENTS;
}

const money = (cents: number) => "$" + (cents / 100).toFixed(2);

// The message to show under a field: the server's text, or our own once the field was shown.
function shownText(field: Field, error: () => string): string {
  return field.server || (field.shown ? error() : "");
}

function typeInto(field: Field, value: string, error: () => string) {
  field.value = value;
  field.server = "";
  if (error() === "") field.shown = false;
}

function leave(field: Field, error: () => string) {
  field.shown = error() !== "";
}

function changeKind(e: Expense, kind: Kind) {
  e.kind = kind;
  e.amount.shown = false;
  e.miles.shown = false;
}

function addExpense() {
  state.expenses.push(newExpense());
}

function removeExpense(id: number) {
  if (state.expenses.length > 1) {
    state.expenses = state.expenses.filter((e) => e.id !== id);
  }
}

type Check = { id: string; field: Field; error: () => string };

// Every field that is shown and checked, in the order they are on the page.
function checks(): Check[] {
  const list: Check[] = [
    { id: "name", field: state.name, error: nameError },
    { id: "account", field: state.account, error: accountError },
  ];
  for (const e of state.expenses) {
    list.push({ id: "what-" + e.id, field: e.what, error: () => whatError(e) });
    list.push({ id: valueId(e), field: e.kind === "Car" ? e.miles : e.amount, error: () => valueError(e) });
  }
  if (reasonShown()) list.push({ id: "reason", field: state.reason, error: reasonError });
  return list;
}

// Server texts for fields that are not on the page now (e.g. amount for a car): shown near Send.
function hiddenServerTexts(): string[] {
  const texts: string[] = [];
  if (!reasonShown() && state.reason.server) texts.push(state.reason.server);
  for (const e of state.expenses) {
    const hidden = e.kind === "Car" ? e.amount : e.miles;
    if (hidden.server) texts.push(hidden.server);
  }
  return texts;
}

function clearServerMessages() {
  state.name.server = "";
  state.account.server = "";
  state.reason.server = "";
  for (const e of state.expenses) {
    e.what.server = "";
    e.amount.server = "";
    e.miles.server = "";
  }
}

function resetForm() {
  state.expenses = [newExpense()];
  state.reason = emptyField();
  state.general = "";
}

// Puts a server text on the field it names. Returns false when it cannot be placed.
function placeServerText(text: string, field: string, item: Expense | undefined, hasIndex: boolean): boolean {
  let target: Field | undefined;
  if (hasIndex) {
    if (!item) return false;
    if (field === "for" || field === "what") target = item.what;
    else if (field === "amount") target = item.amount;
    else if (field === "miles") target = item.miles;
  } else if (field === "name") {
    target = state.name;
  } else if (field === "account") {
    target = state.account;
  } else if (field === "reason") {
    target = state.reason;
  }
  if (!target) return false;
  target.server = target.server ? target.server + " " + text : text;
  return true;
}

function showRefusal(data: any, ids: number[]) {
  const errors: any[] = Array.isArray(data?.errors) ? data.errors : [];
  const near: string[] = [];
  let placed = 0;
  for (const err of errors) {
    const text = typeof err?.text === "string" ? err.text : "";
    if (!text) continue;
    const field = typeof err.field === "string" ? err.field : "";
    const hasIndex = typeof err.expense === "number";
    const item = hasIndex ? state.expenses.find((e) => e.id === ids[err.expense]) : undefined;
    if (placeServerText(text, field, item, hasIndex)) placed++;
    else near.push(text);
  }
  const fallback = typeof data?.error === "string" && data.error ? data.error : "The claim could not be sent";
  state.general = near.length > 0 ? near.join(" ") : placed > 0 ? "" : fallback;
}

async function send() {
  if (state.busy) return;
  state.sent = "";
  state.general = "";
  clearServerMessages();

  let first: string | null = null;
  for (const check of checks()) {
    const error = check.error();
    check.field.shown = error !== "";
    if (error !== "" && first === null) first = check.id;
  }
  if (first !== null) {
    document.getElementById(first)?.focus();
    return;
  }

  const withReason = reasonShown();
  const body = {
    name: state.name.value.trim(),
    account: state.account.value.trim(),
    expenses: state.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.what.value.trim(), miles: milesValue(e.miles.value) }
        : { kind: e.kind, for: e.what.value.trim(), amount: amountCents(e.amount.value) }
    ),
    ...(withReason ? { reason: state.reason.value.trim() } : {}),
  };
  const ids = state.expenses.map((e) => e.id);

  state.busy = true;
  let response: Response | null = null;
  let data: any = null;
  try {
    response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    data = await response.json().catch(() => null);
  } catch {
    response = null;
  }
  state.busy = false;

  if (response?.ok) {
    const number = typeof data?.number === "string" ? data.number : "";
    resetForm();
    state.sent = number ? `Claim ${number} was sent` : "The claim was sent";
    return;
  }
  if (response === null) {
    state.general = "The claim could not be sent";
    return;
  }
  showRefusal(data, ids);
}

function expenseView(e: Expense) {
  const id = e.id;
  const car = e.kind === "Car";
  const miles = milesValue(e.miles.value);
  return html`<li key=${id}>
    <label for=${"kind-" + id}>Kind</label>
    <select id=${"kind-" + id} .value=${e.kind} @change=${(ev: any) => changeKind(e, ev.target.value)}>
      <option>Train</option>
      <option>Meals</option>
      <option>Material</option>
      <option>Car</option>
    </select>
    <label for=${"what-" + id}>What for</label>
    <input id=${"what-" + id} .value=${e.what.value}
      @input=${(ev: any) => typeInto(e.what, ev.target.value, () => whatError(e))}
      @blur=${() => leave(e.what, () => whatError(e))} />
    <span class="error">${shownText(e.what, () => whatError(e))}</span>
    ${car
      ? html`<label for=${"miles-" + id}>Miles</label>
        <input id=${"miles-" + id} inputmode="numeric" .value=${e.miles.value}
          @input=${(ev: any) => typeInto(e.miles, ev.target.value, () => milesError(e))}
          @blur=${() => leave(e.miles, () => milesError(e))} />
        <span class="worth">${money(miles === null ? 0 : miles * MILE_CENTS)}</span>
        <span class="error">${shownText(e.miles, () => milesError(e))}</span>`
      : html`<label for=${"amount-" + id}>Amount</label>
        <input id=${"amount-" + id} inputmode="decimal" .value=${e.amount.value}
          @input=${(ev: any) => typeInto(e.amount, ev.target.value, () => amountError(e))}
          @blur=${() => leave(e.amount, () => amountError(e))} />
        <span class="error">${shownText(e.amount, () => amountError(e))}</span>`}
    <button type="button" ?disabled=${state.expenses.length === 1} @click=${() => removeExpense(id)}>Remove</button>
  </li>`;
}

function view() {
  const general = [state.general, ...hiddenServerTexts()].filter((t) => t !== "").join(" ");
  const total = totalCents();
  return html`
    <h1>Expense claim</h1>
    <p class="status" role="status">${state.sent}</p>
    <form @submit=${(ev: Event) => { ev.preventDefault(); void send(); }}>
      <p>
        <label for="name">Your name</label>
        <input id="name" .value=${state.name.value}
          @input=${(ev: any) => typeInto(state.name, ev.target.value, nameError)}
          @blur=${() => leave(state.name, nameError)} />
        <span class="error">${shownText(state.name, nameError)}</span>
      </p>
      <p>
        <label for="account">Account number</label>
        <input id="account" inputmode="numeric" .value=${state.account.value}
          @input=${(ev: any) => typeInto(state.account, ev.target.value, accountError)}
          @blur=${() => leave(state.account, accountError)} />
        <span class="error">${shownText(state.account, accountError)}</span>
      </p>
      <ul aria-label="Expenses">
        ${state.expenses.map((e) => expenseView(e))}
      </ul>
      <p><button type="button" @click=${addExpense}>Add an expense</button></p>
      <p class="total">Total: ${money(total)}</p>
      ${reasonShown()
        ? html`<p>
            <label for="reason">Reason</label>
            <input id="reason" .value=${state.reason.value}
              @input=${(ev: any) => typeInto(state.reason, ev.target.value, reasonError)}
              @blur=${() => leave(state.reason, reasonError)} />
            <span class="error">${shownText(state.reason, reasonError)}</span>
          </p>`
        : null}
      <p class="error" role="alert">${general}</p>
      <p><button type="submit" ?disabled=${state.busy}>Send</button></p>
    </form>
  `;
}

const app = document.querySelector<HTMLDivElement>("#app")!;
state.subscribe(() => render(app, view()));
