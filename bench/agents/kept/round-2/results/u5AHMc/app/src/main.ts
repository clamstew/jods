import { computed, store } from "jods";
import { html, render } from "jods/html";

type Expense = {
  id: number;
  kind: string;
  for: string;
  amount: string;
  miles: string;
  forShown: boolean;
  amountShown: boolean;
  milesShown: boolean;
  forErr: string;
  kindErr: string;
  amountErr: string;
  milesErr: string;
};

const MEALS_LIMIT = 4000; // cents
const REASON_LIMIT = 50000; // cents: a reason is needed above $500
const MILE_RATE = 60; // cents per mile

let nextId = 1;
function newExpense(): Expense {
  return {
    id: nextId++,
    kind: "Train",
    for: "",
    amount: "",
    miles: "",
    forShown: false,
    amountShown: false,
    milesShown: false,
    forErr: "",
    kindErr: "",
    amountErr: "",
    milesErr: "",
  };
}

const state = store({
  name: "",
  account: "",
  expenses: [newExpense()] as Expense[],
  reason: "",
  nameShown: false,
  nameErr: "",
  accountShown: false,
  accountErr: "",
  reasonShown: false,
  reasonErr: "",
  notice: "",
  sending: false,
  total: computed((): number => state.expenses.reduce((sum, e) => sum + worth(e), 0)),
  reasonRequired: computed((): boolean => state.total > REASON_LIMIT),
});

const app = document.querySelector<HTMLElement>("#app")!;

// ---- Helpers -------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

// Parses a dollar text like "12", "12.5" or "12.50" into cents. Null if wrong or not above 0.
function cents(text: string): number | null {
  const t = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [whole, frac = ""] = t.split(".");
  const c = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return c > 0 ? c : null;
}

function money(c: number): string {
  return `$${(c / 100).toFixed(2)}`;
}

// A field that is still wrong after the user has left it keeps its message until it is right.
function keep(shown: boolean, error: string): boolean {
  return shown && error !== "";
}

// The message to show: a server message wins, then the client message if it was shown.
function message(serverErr: string, shown: boolean, error: string): string {
  return serverErr !== "" ? serverErr : shown ? error : "";
}

function note(text: string) {
  return text ? html`<p class="error">${text}</p>` : null;
}

// ---- Validation ----------------------------------------------------------

function nameError(): string {
  return state.name.trim() === "" ? "Please enter your name" : "";
}

function accountError(): string {
  return /^\d{8,12}$/.test(state.account.trim()) ? "" : "Please enter 8 to 12 digits";
}

function reasonError(): string {
  return state.reasonRequired && state.reason.trim() === "" ? "Please give a reason" : "";
}

function forError(e: Expense): string {
  return e.for.trim() === "" ? "Please say what it was for" : "";
}

function amountError(e: Expense): string {
  if (e.kind === "Car") return "";
  const c = cents(e.amount);
  if (c === null) return "Please enter an amount";
  if (e.kind === "Meals" && c > MEALS_LIMIT) return "Meals are at most $40.00";
  return "";
}

function milesError(e: Expense): string {
  if (e.kind !== "Car") return "";
  const t = e.miles.trim();
  return /^\d+$/.test(t) && Number(t) > 0 ? "" : "Please enter the miles";
}

// What an expense is worth in cents. A wrong or missing amount or mileage counts as 0.
function worth(e: Expense): number {
  if (e.kind === "Car") return milesError(e) ? 0 : Number(e.miles.trim()) * MILE_RATE;
  return amountError(e) ? 0 : (cents(e.amount) ?? 0);
}

// The reason field only exists above $500, so its shown flag is reset when it goes away.
function tidyReason() {
  if (!state.reasonRequired) state.reasonShown = false;
}

// ---- Changes -------------------------------------------------------------

function addExpense() {
  state.expenses.push(newExpense());
  tidyReason();
}

function removeExpense(id: number) {
  if (state.expenses.length < 2) return;
  state.expenses = state.expenses.filter((x) => x.id !== id);
  tidyReason();
}

function clearServerErrors() {
  state.nameErr = "";
  state.accountErr = "";
  state.reasonErr = "";
  for (const e of state.expenses) {
    e.forErr = "";
    e.kindErr = "";
    e.amountErr = "";
    e.milesErr = "";
  }
}

function payload() {
  const body: Record<string, unknown> = {
    name: state.name.trim(),
    account: state.account.trim(),
    expenses: state.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: Number(e.miles.trim()) }
        : { kind: e.kind, for: e.for.trim(), amount: cents(e.amount) ?? 0 }
    ),
  };
  if (state.reasonRequired) body.reason = state.reason.trim();
  return body;
}

function finishSent(data: unknown) {
  const number = isRecord(data) && typeof data.number === "string" ? data.number : "";
  state.notice = number ? `Claim ${number} was sent` : "The claim was sent";
  state.reason = "";
  state.nameShown = false;
  state.accountShown = false;
  state.reasonShown = false;
  state.expenses = [newExpense()];
}

// Puts a server message on its field. False if that field is not on the page now.
function placeInExpense(id: number, field: string, text: string): boolean {
  const exp = state.expenses.find((x) => x.id === id);
  if (!exp) return false;
  if (field === "for") exp.forErr = text;
  else if (field === "kind") exp.kindErr = text;
  else if (field === "amount" && exp.kind !== "Car") exp.amountErr = text;
  else if (field === "miles" && exp.kind === "Car") exp.milesErr = text;
  else return false;
  return true;
}

function placeAtTop(field: string, text: string): boolean {
  if (field === "name") state.nameErr = text;
  else if (field === "account") state.accountErr = text;
  else if (field === "reason" && state.reasonRequired) state.reasonErr = text;
  else return false;
  return true;
}

function refused(data: unknown, sentIds: number[]) {
  const body = isRecord(data) ? data : {};
  const errors: unknown[] = Array.isArray(body.errors) ? body.errors : [];
  const leftover: string[] = [];
  let placed = 0;
  for (const item of errors) {
    if (!isRecord(item) || typeof item.text !== "string") continue;
    const field = typeof item.field === "string" ? item.field : "";
    const ok =
      typeof item.expense === "number"
        ? placeInExpense(sentIds[item.expense], field, item.text)
        : placeAtTop(field, item.text);
    if (ok) placed++;
    else leftover.push(item.text);
  }
  if (leftover.length) state.notice = leftover.join(" ");
  else if (placed === 0) {
    state.notice = typeof body.error === "string" ? body.error : "The claim could not be sent";
  }
}

async function send() {
  if (state.sending) return;
  state.notice = "";

  // Check everything, show the messages of all wrong fields, and focus the first one.
  const wrongIds: string[] = [];
  state.nameShown = nameError() !== "";
  if (state.nameShown) wrongIds.push("name");
  state.accountShown = accountError() !== "";
  if (state.accountShown) wrongIds.push("account");
  for (const e of state.expenses) {
    e.forShown = forError(e) !== "";
    if (e.forShown) wrongIds.push(`for-${e.id}`);
    if (e.kind === "Car") {
      e.milesShown = milesError(e) !== "";
      if (e.milesShown) wrongIds.push(`miles-${e.id}`);
    } else {
      e.amountShown = amountError(e) !== "";
      if (e.amountShown) wrongIds.push(`amount-${e.id}`);
    }
  }
  state.reasonShown = reasonError() !== "";
  if (state.reasonShown) wrongIds.push("reason");

  if (wrongIds.length) {
    draw();
    document.getElementById(wrongIds[0])?.focus();
    return;
  }

  clearServerErrors();
  state.sending = true;
  const sentIds = state.expenses.map((e) => e.id);
  try {
    const res = await fetch("/api/claims", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload()),
    });
    const data: unknown = await res.json().catch(() => null);
    if (res.ok) finishSent(data);
    else refused(data, sentIds);
  } catch {
    state.notice = "The claim could not be sent";
  } finally {
    state.sending = false;
  }
}

// ---- View ----------------------------------------------------------------

function row(exp: Expense) {
  const kindId = `kind-${exp.id}`;
  const forId = `for-${exp.id}`;
  const amountId = `amount-${exp.id}`;
  const milesId = `miles-${exp.id}`;
  const forMsg = message(exp.forErr, exp.forShown, forError(exp));
  const amountMsg = message(exp.amountErr, exp.amountShown, amountError(exp));
  const milesMsg = message(exp.milesErr, exp.milesShown, milesError(exp));

  const amountOrMiles =
    exp.kind === "Car"
      ? html`<label for=${milesId}>Miles</label>
          <input id=${milesId} inputmode="numeric" .value=${exp.miles}
            aria-invalid=${milesMsg ? "true" : null}
            @input=${(e) => {
              exp.miles = e.target.value;
              exp.milesErr = "";
              exp.milesShown = keep(exp.milesShown, milesError(exp));
              tidyReason();
            }}
            @blur=${() => { exp.milesShown = milesError(exp) !== ""; }} />
          <span class="worth">${money(worth(exp))}</span>
          ${note(milesMsg)}`
      : html`<label for=${amountId}>Amount</label>
          <input id=${amountId} inputmode="decimal" .value=${exp.amount}
            aria-invalid=${amountMsg ? "true" : null}
            @input=${(e) => {
              exp.amount = e.target.value;
              exp.amountErr = "";
              exp.amountShown = keep(exp.amountShown, amountError(exp));
              tidyReason();
            }}
            @blur=${() => { exp.amountShown = amountError(exp) !== ""; }} />
          ${note(amountMsg)}`;

  return html`<li key=${exp.id}>
    <label for=${kindId}>Kind</label>
    <select id=${kindId} .value=${exp.kind}
      @change=${(e) => {
        exp.kind = e.target.value;
        exp.kindErr = "";
        exp.amountShown = keep(exp.amountShown, amountError(exp));
        exp.milesShown = keep(exp.milesShown, milesError(exp));
        tidyReason();
      }}>
      <option>Train</option>
      <option>Meals</option>
      <option>Material</option>
      <option>Car</option>
    </select>
    ${note(exp.kindErr)}
    <label for=${forId}>What for</label>
    <input id=${forId} .value=${exp.for} aria-invalid=${forMsg ? "true" : null}
      @input=${(e) => {
        exp.for = e.target.value;
        exp.forErr = "";
        exp.forShown = keep(exp.forShown, forError(exp));
      }}
      @blur=${() => { exp.forShown = forError(exp) !== ""; }} />
    ${note(forMsg)}
    ${amountOrMiles}
    <button type="button" ?disabled=${state.expenses.length < 2}
      @click=${() => removeExpense(exp.id)}>Remove</button>
  </li>`;
}

function view() {
  const nameMsg = message(state.nameErr, state.nameShown, nameError());
  const accountMsg = message(state.accountErr, state.accountShown, accountError());
  const reasonMsg = message(state.reasonErr, state.reasonShown, reasonError());

  return html`<form @submit=${(e) => { e.preventDefault(); send(); }}>
    <h1>Expense claim</h1>

    <div class="field">
      <label for="name">Your name</label>
      <input id="name" .value=${state.name} aria-invalid=${nameMsg ? "true" : null}
        @input=${(e) => {
          state.name = e.target.value;
          state.nameErr = "";
          state.nameShown = keep(state.nameShown, nameError());
        }}
        @blur=${() => { state.nameShown = nameError() !== ""; }} />
      ${note(nameMsg)}
    </div>

    <div class="field">
      <label for="account">Account number</label>
      <input id="account" inputmode="numeric" .value=${state.account}
        aria-invalid=${accountMsg ? "true" : null}
        @input=${(e) => {
          state.account = e.target.value;
          state.accountErr = "";
          state.accountShown = keep(state.accountShown, accountError());
        }}
        @blur=${() => { state.accountShown = accountError() !== ""; }} />
      ${note(accountMsg)}
    </div>

    <ul aria-label="Expenses">
      ${state.expenses.map((exp) => row(exp))}
    </ul>
    <button type="button" @click=${addExpense}>Add an expense</button>

    <p class="total">Total: ${money(state.total)}</p>

    ${state.reasonRequired
      ? html`<div class="field">
          <label for="reason">Reason</label>
          <input id="reason" .value=${state.reason} aria-invalid=${reasonMsg ? "true" : null}
            @input=${(e) => {
              state.reason = e.target.value;
              state.reasonErr = "";
              state.reasonShown = keep(state.reasonShown, reasonError());
            }}
            @blur=${() => { state.reasonShown = reasonError() !== ""; }} />
          ${note(reasonMsg)}
        </div>`
      : null}

    <p role="status">${state.notice}</p>
    <button type="submit" ?disabled=${state.sending}>Send</button>
  </form>`;
}

function draw() {
  render(app, view());
}

state.subscribe(() => draw());
