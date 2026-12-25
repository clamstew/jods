import { onUpdate, store } from "jods";
import { html, render, type HtmlResult } from "jods/html";

// ---- Types and constants ----

const KINDS = ["Train", "Meals", "Material", "Car"] as const;
type Kind = (typeof KINDS)[number];
type ExpenseField = "kind" | "for" | "amount" | "miles";
type TopField = "name" | "account" | "reason";

type Expense = {
  id: number;
  kind: Kind;
  for: string;
  amount: string;
  miles: string;
  touched: Record<ExpenseField, boolean>;
  serverText: Record<ExpenseField, string>;
};

const MEALS_LIMIT = 4000; // cents
const REASON_OVER = 50000; // cents: the reason is needed above $500
const MILE_CENTS = 60;
const DEFAULT_REFUSAL = "The claim could not be sent";

let lastId = 0;
function newExpense(): Expense {
  lastId += 1;
  return {
    id: lastId,
    kind: "Train",
    for: "",
    amount: "",
    miles: "",
    touched: { kind: false, for: false, amount: false, miles: false },
    serverText: { kind: "", for: "", amount: "", miles: "" },
  };
}

// ---- State ----

const state = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()] as Expense[],
  touched: { name: false, account: false, reason: false } as Record<TopField, boolean>,
  serverText: { name: "", account: "", reason: "" } as Record<TopField, string>,
  submitted: false, // true after a press on Send: all messages show
  sending: false,
  result: "", // "Claim E-17 was sent"
  generalError: "", // server text without a field, shown near Send
});

const app = document.querySelector<HTMLDivElement>("#app")!;

// ---- Money and checks ----

// "12", "12.5", "12.50" -> cents. Anything else -> null.
function cents(text: string): number | null {
  const match = /^([0-9]+)(?:\.([0-9]{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

function money(amount: number): string {
  return `$${Math.floor(amount / 100)}.${String(amount % 100).padStart(2, "0")}`;
}

function localError(expense: Expense, field: ExpenseField): string {
  if (field === "for") return expense.for.trim() ? "" : "Please say what it was for";
  if (field === "miles") {
    const text = expense.miles.trim();
    return /^[0-9]+$/.test(text) && Number(text) > 0 ? "" : "Please enter the miles";
  }
  if (field === "amount") {
    const value = cents(expense.amount);
    if (value === null || value <= 0) return "Please enter an amount";
    if (expense.kind === "Meals" && value > MEALS_LIMIT) return "Meals are at most $40.00";
  }
  return "";
}

function topError(field: TopField): string {
  if (field === "name") return state.name.trim() ? "" : "Please enter your name";
  if (field === "account") {
    return /^[0-9]{8,12}$/.test(state.account.trim()) ? "" : "Please enter 8 to 12 digits";
  }
  return state.reason.trim() ? "" : "Please give a reason";
}

// The fields of an expense that are on the page now.
function fieldsOf(expense: Expense): ExpenseField[] {
  return expense.kind === "Car" ? ["kind", "for", "miles"] : ["kind", "for", "amount"];
}

// What an expense counts in the total: a wrong or missing amount counts as 0.
function valueCents(expense: Expense): number {
  if (expense.kind === "Car") {
    return localError(expense, "miles") ? 0 : Number(expense.miles.trim()) * MILE_CENTS;
  }
  return localError(expense, "amount") ? 0 : (cents(expense.amount) ?? 0);
}

function total(): number {
  return state.expenses.reduce((sum, expense) => sum + valueCents(expense), 0);
}

function reasonShown(): boolean {
  return total() > REASON_OVER;
}

function shown(touched: boolean): boolean {
  return state.submitted || touched;
}

// The message of a field: the server's text, or else our own once it is due.
function topMessage(field: TopField): string {
  return state.serverText[field] || (shown(state.touched[field]) ? topError(field) : "");
}

function expenseMessage(expense: Expense, field: ExpenseField): string {
  return expense.serverText[field] || (shown(expense.touched[field]) ? localError(expense, field) : "");
}

function msgId(id: number, field: ExpenseField): string {
  return `e${id}-${field}-msg`;
}

function flag(message: string): string {
  return message ? "true" : "false";
}

function hasProblem(): boolean {
  if (topError("name") || topError("account")) return true;
  if (reasonShown() && topError("reason")) return true;
  return state.expenses.some((expense) => fieldsOf(expense).some((field) => localError(expense, field)));
}

// ---- Server texts ----

function clearServerTexts() {
  state.serverText.name = "";
  state.serverText.account = "";
  state.serverText.reason = "";
  for (const expense of state.expenses) {
    expense.serverText.kind = "";
    expense.serverText.for = "";
    expense.serverText.amount = "";
    expense.serverText.miles = "";
  }
}

// Puts a server text on its field. Returns false if the page has no such field now.
function placeServerText(field: unknown, expenseIndex: unknown, text: string): boolean {
  if (typeof field !== "string") return false;
  if (typeof expenseIndex === "number") {
    const expense = state.expenses[expenseIndex];
    if (!expense || !fieldsOf(expense).includes(field as ExpenseField)) return false;
    expense.serverText[field as ExpenseField] = text;
    return true;
  }
  if (field === "name") {
    state.serverText.name = text;
    return true;
  }
  if (field === "account") {
    state.serverText.account = text;
    return true;
  }
  if (field === "reason" && reasonShown()) {
    state.serverText.reason = text;
    return true;
  }
  return false;
}

function refuse(body: unknown) {
  const data = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  const general: string[] = [];
  let placed = 0;
  if (Array.isArray(data.errors)) {
    for (const item of data.errors) {
      if (typeof item !== "object" || item === null) continue;
      const { field, expense, text } = item as Record<string, unknown>;
      if (typeof text !== "string" || text === "") continue;
      if (placeServerText(field, expense, text)) placed += 1;
      else general.push(text);
    }
  }
  if (typeof data.error === "string" && data.error !== "") general.push(data.error);
  state.generalError = general.join(" ") || (placed > 0 ? "" : DEFAULT_REFUSAL);
}

// ---- Actions ----

function removeExpense(expense: Expense) {
  state.expenses = state.expenses.filter((other) => other.id !== expense.id);
}

function addExpense() {
  state.expenses = [...state.expenses, newExpense()];
}

function startNewClaim(number: string) {
  state.result = `Claim ${number} was sent`;
  state.expenses = [newExpense()];
  state.reason = "";
  state.submitted = false;
  state.touched = { name: false, account: false, reason: false };
}

async function submit(event: Event) {
  event.preventDefault();
  if (state.sending) return;

  state.result = "";
  state.generalError = "";
  clearServerTexts();
  state.submitted = true;

  if (hasProblem()) {
    draw();
    app.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    return;
  }

  const payload = {
    name: state.name.trim(),
    account: state.account.trim(),
    expenses: state.expenses.map((expense) =>
      expense.kind === "Car"
        ? { kind: expense.kind, for: expense.for.trim(), miles: Number(expense.miles.trim()) }
        : { kind: expense.kind, for: expense.for.trim(), amount: cents(expense.amount) ?? 0 }
    ),
    ...(reasonShown() ? { reason: state.reason.trim() } : {}),
  };

  state.sending = true;
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body: unknown = await response.json().catch(() => null);
    const number = (body as { number?: unknown } | null)?.number;
    if (response.ok && typeof number === "string") {
      startNewClaim(number);
    } else {
      refuse(body);
    }
  } catch {
    state.generalError = DEFAULT_REFUSAL;
  } finally {
    state.sending = false;
  }
}

// ---- View ----

function expenseView(expense: Expense) {
  const car = expense.kind === "Car";
  const forMessage = expenseMessage(expense, "for");
  const amountMessage = car ? "" : expenseMessage(expense, "amount");
  const milesMessage = car ? expenseMessage(expense, "miles") : "";
  const kindMessage = expense.serverText.kind;
  const id = expense.id;

  return html`<li key=${id}>
    <p>
      <label>Kind
        <select aria-describedby=${msgId(id, "kind")}
          @change=${(event) => {
            expense.kind = event.target.value as Kind;
            expense.serverText.kind = "";
          }}>
          ${KINDS.map((kind) => html`<option value=${kind} .selected=${expense.kind === kind}>${kind}</option>`)}
        </select>
      </label>
    </p>
    <span id=${msgId(id, "kind")} class="err">${kindMessage}</span>

    <p>
      <label>What for
        <input .value=${expense.for} aria-describedby=${msgId(id, "for")} aria-invalid=${flag(forMessage)}
          @input=${(event) => {
            expense.for = event.target.value;
            expense.serverText.for = "";
          }}
          @blur=${() => (expense.touched.for = true)} />
      </label>
    </p>
    <span id=${msgId(id, "for")} class="err">${forMessage}</span>

    ${car
      ? html`<p>
          <label>Miles
            <input inputmode="numeric" .value=${expense.miles} aria-describedby=${msgId(id, "miles")} aria-invalid=${flag(milesMessage)}
              @input=${(event) => {
                expense.miles = event.target.value;
                expense.serverText.miles = "";
              }}
              @blur=${() => (expense.touched.miles = true)} />
          </label>
          <span>${money(valueCents(expense))}</span>
        </p>
        <span id=${msgId(id, "miles")} class="err">${milesMessage}</span>`
      : html`<p>
          <label>Amount
            <input inputmode="decimal" .value=${expense.amount} aria-describedby=${msgId(id, "amount")} aria-invalid=${flag(amountMessage)}
              @input=${(event) => {
                expense.amount = event.target.value;
                expense.serverText.amount = "";
              }}
              @blur=${() => (expense.touched.amount = true)} />
          </label>
        </p>
        <span id=${msgId(id, "amount")} class="err">${amountMessage}</span>`}

    <p><button type="button" ?disabled=${state.expenses.length === 1} @click=${() => removeExpense(expense)}>Remove</button></p>
  </li>`;
}

function view(): HtmlResult {
  const nameMessage = topMessage("name");
  const accountMessage = topMessage("account");
  const reasonMessage = topMessage("reason");

  return html`
    <h1>Expense claim</h1>
    <form @submit=${submit}>
      <fieldset ?disabled=${state.sending}>
        <p>
          <label>Your name
            <input .value=${state.name} aria-describedby="name-msg" aria-invalid=${flag(nameMessage)}
              @input=${(event) => {
                state.name = event.target.value;
                state.serverText.name = "";
              }}
              @blur=${() => (state.touched.name = true)} />
          </label>
        </p>
        <span id="name-msg" class="err">${nameMessage}</span>

        <p>
          <label>Account number
            <input inputmode="numeric" .value=${state.account} aria-describedby="account-msg" aria-invalid=${flag(accountMessage)}
              @input=${(event) => {
                state.account = event.target.value;
                state.serverText.account = "";
              }}
              @blur=${() => (state.touched.account = true)} />
          </label>
        </p>
        <span id="account-msg" class="err">${accountMessage}</span>

        <ul aria-label="Expenses">
          ${state.expenses.map(expenseView)}
        </ul>
        <p><button type="button" @click=${addExpense}>Add an expense</button></p>

        <p aria-live="polite">Total: ${money(total())}</p>

        ${reasonShown()
          ? html`<p>
                <label>Reason
                  <input .value=${state.reason} aria-describedby="reason-msg" aria-invalid=${flag(reasonMessage)}
                    @input=${(event) => {
                      state.reason = event.target.value;
                      state.serverText.reason = "";
                    }}
                    @blur=${() => (state.touched.reason = true)} />
                </label>
              </p>
              <span id="reason-msg" class="err">${reasonMessage}</span>`
          : null}

        <p>
          <button type="submit" ?disabled=${state.sending}>Send</button>
          <span class="err">${state.generalError}</span>
        </p>
        <p role="status">${state.result}</p>
      </fieldset>
    </form>
  `;
}

function draw() {
  render(app, view());
}

onUpdate(state, draw);
