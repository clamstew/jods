import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

// Money is kept in cents, so no rounding errors creep in.
const LIMIT_CENTS = 50000; // $500.00: above this, a reason is needed
const MEALS_CENTS = 4000; // $40.00
const MILE_CENTS = 60; // $0.60

type Expense = {
  id: number;
  kind: string;
  for: string;
  amount: string;
  miles: string;
  // true once the field has been left (or Send was pressed)
  touched: { for: boolean; amount: boolean; miles: boolean };
  // messages from the server; "" means none
  serverError: { kind: string; for: string; amount: string; miles: string };
};

let nextId = 1;

function newExpense(): Expense {
  return {
    id: nextId++,
    kind: "Train",
    for: "",
    amount: "",
    miles: "",
    touched: { for: false, amount: false, miles: false },
    serverError: { kind: "", for: "", amount: "", miles: "" },
  };
}

const form = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()] as Expense[],
  touched: { name: false, account: false, reason: false },
  serverError: { name: "", account: "", reason: "" },
  general: "", // messages near Send
  sent: "", // "Claim E-17 was sent"
  sending: false,
  sends: 0, // counts presses of Send, so the page renders again and can focus
});

// Set in send() and used once in onrender(), so the first wrong field gets the focus.
let pendingFocus = false;

// ---- Checks ----------------------------------------------------------------

// Returns the amount in cents, or null if it is wrong.
function parseAmount(text: string): number | null {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return cents > 0 ? cents : null;
}

// Returns the number of miles, or null if it is wrong.
function parseMiles(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

function nameError(): string {
  return form.name.trim() ? "" : "Please enter your name";
}

function accountError(): string {
  return /^\d{8,12}$/.test(form.account.trim()) ? "" : "Please enter 8 to 12 digits";
}

function forError(x: Expense): string {
  return x.for.trim() ? "" : "Please say what it was for";
}

function amountError(x: Expense): string {
  if (x.kind === "Car") return "";
  const cents = parseAmount(x.amount);
  if (cents === null) return "Please enter an amount";
  if (x.kind === "Meals" && cents > MEALS_CENTS) return "Meals are at most $40.00";
  return "";
}

function milesError(x: Expense): string {
  return x.kind === "Car" && parseMiles(x.miles) === null ? "Please enter the miles" : "";
}

function reasonError(): string {
  return form.reason.trim() ? "" : "Please give a reason";
}

// What an expense is worth in cents. Wrong or missing counts as 0.
function expenseCents(x: Expense): number {
  if (x.kind === "Car") return (parseMiles(x.miles) ?? 0) * MILE_CENTS;
  if (amountError(x)) return 0;
  return parseAmount(x.amount) ?? 0;
}

function totalCents(): number {
  return form.expenses.reduce((sum, x) => sum + expenseCents(x), 0);
}

function showReason(): boolean {
  return totalCents() > LIMIT_CENTS;
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

// The message of a field: the server's text stays until the field changes;
// our own text appears only after the field was left.
function shown(server: string, touched: boolean, wrong: string): string {
  return server || (touched ? wrong : "");
}

function anyWrong(): boolean {
  return (
    !!nameError() ||
    !!accountError() ||
    (showReason() && !!reasonError()) ||
    form.expenses.some((x) => !!forError(x) || !!amountError(x) || !!milesError(x))
  );
}

function markAllTouched(): void {
  form.touched.name = true;
  form.touched.account = true;
  form.touched.reason = true;
  for (const x of form.expenses) {
    x.touched.for = true;
    x.touched.amount = true;
    x.touched.miles = true;
  }
}

// ---- Actions ---------------------------------------------------------------

function addExpense(): void {
  form.expenses.push(newExpense());
}

function removeExpense(id: number): void {
  if (form.expenses.length === 1) return;
  form.expenses = form.expenses.filter((x) => x.id !== id);
}

function payload(): Record<string, unknown> {
  const expenses = form.expenses.map((x) =>
    x.kind === "Car"
      ? { kind: x.kind, for: x.for.trim(), miles: parseMiles(x.miles) ?? 0 }
      : { kind: x.kind, for: x.for.trim(), amount: parseAmount(x.amount) ?? 0 }
  );
  const body: Record<string, unknown> = {
    name: form.name.trim(),
    account: form.account.trim(),
    expenses,
  };
  if (showReason()) body.reason = form.reason.trim();
  return body;
}

// Puts a server message at its field. Returns false if the field is not on the page now.
function placeServerError(field: unknown, expense: unknown, message: string, ids: number[]): boolean {
  if (field === "name") {
    form.serverError.name = message;
    return true;
  }
  if (field === "account") {
    form.serverError.account = message;
    return true;
  }
  if (field === "reason") {
    if (!showReason()) return false;
    form.serverError.reason = message;
    return true;
  }
  // The expense is found by its id, because the list may have changed since the send.
  const id = typeof expense === "number" ? ids[expense] : undefined;
  const x = form.expenses.find((y) => y.id === id);
  if (!x) return false;
  if (field === "kind") {
    x.serverError.kind = message;
    return true;
  }
  if (field === "for") {
    x.serverError.for = message;
    return true;
  }
  if (field === "amount" && x.kind !== "Car") {
    x.serverError.amount = message;
    return true;
  }
  if (field === "miles" && x.kind === "Car") {
    x.serverError.miles = message;
    return true;
  }
  return false;
}

function showServerErrors(data: any, ids: number[]): void {
  const list: unknown[] = Array.isArray(data?.errors) ? data.errors : [];
  const texts: string[] = [];
  for (const item of list) {
    const { field, expense, text } = (item ?? {}) as { field?: unknown; expense?: unknown; text?: unknown };
    const message = typeof text === "string" && text.trim() ? text : "The claim could not be sent";
    if (!placeServerError(field, expense, message, ids)) texts.push(message);
  }
  if (list.length === 0) {
    texts.push(typeof data?.error === "string" && data.error ? data.error : "The claim could not be sent");
  }
  form.general = texts.join(" ");
}

function finishSend(number: string): void {
  form.sent = `Claim ${number} was sent`;
  // Name and account stay; everything else is as in a new claim.
  form.expenses = [newExpense()];
  form.reason = "";
  form.touched.name = false;
  form.touched.account = false;
  form.touched.reason = false;
  form.serverError.name = "";
  form.serverError.account = "";
  form.serverError.reason = "";
  form.general = "";
}

async function send(): Promise<void> {
  form.sends++;
  form.sent = "";
  form.general = "";
  markAllTouched();
  if (anyWrong()) {
    pendingFocus = true;
    return;
  }
  // The server's messages for the expenses refer to positions in this list.
  const ids = form.expenses.map((x) => x.id);
  const body = payload();
  // Clear the old server messages: the claim is sent again.
  form.serverError.name = "";
  form.serverError.account = "";
  form.serverError.reason = "";
  for (const x of form.expenses) {
    x.serverError.kind = "";
    x.serverError.for = "";
    x.serverError.amount = "";
    x.serverError.miles = "";
  }
  form.sending = true;
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    let data: any = {};
    try {
      data = await response.json();
    } catch {
      // no JSON body: treated as no field named
    }
    if (response.ok && typeof data?.number === "string") finishSend(data.number);
    else showServerErrors(data, ids);
  } catch {
    form.general = "The claim could not be sent";
  } finally {
    form.sending = false;
  }
}

// ---- Page ------------------------------------------------------------------

const expenseRow = (x: Expense) => {
  const id = (name: string) => `e${x.id}-${name}`;
  const forMsg = shown(x.serverError.for, x.touched.for, forError(x));
  const amountMsg = shown(x.serverError.amount, x.touched.amount, amountError(x));
  const milesMsg = shown(x.serverError.miles, x.touched.miles, milesError(x));
  const worth = money(expenseCents(x));

  return html`<li key=${x.id}>
    <label for=${id("kind")}>Kind</label>
    <select id=${id("kind")} .value=${x.kind} aria-describedby=${id("kind-msg")}
      @change=${(e: any) => {
        x.kind = e.target.value;
        x.serverError.kind = "";
        x.serverError.amount = "";
        x.serverError.miles = "";
      }}>
      <option value="Train">Train</option>
      <option value="Meals">Meals</option>
      <option value="Material">Material</option>
      <option value="Car">Car</option>
    </select>
    <span id=${id("kind-msg")} class="error">${x.serverError.kind}</span>

    <label for=${id("for")}>What for</label>
    <input id=${id("for")} .value=${x.for} aria-describedby=${id("for-msg")}
      aria-invalid=${forMsg ? "true" : "false"}
      @input=${(e: any) => {
        x.for = e.target.value;
        x.serverError.for = "";
      }}
      @blur=${() => (x.touched.for = true)} />
    <span id=${id("for-msg")} class="error">${forMsg}</span>

    ${x.kind === "Car"
      ? html`<label for=${id("miles")}>Miles</label>
          <input id=${id("miles")} inputmode="numeric" .value=${x.miles} aria-describedby=${id("miles-msg")}
            aria-invalid=${milesMsg ? "true" : "false"}
            @input=${(e: any) => {
              x.miles = e.target.value;
              x.serverError.miles = "";
            }}
            @blur=${() => (x.touched.miles = true)} />
          <span>${worth}</span>
          <span id=${id("miles-msg")} class="error">${milesMsg}</span>`
      : html`<label for=${id("amount")}>Amount</label>
          <input id=${id("amount")} inputmode="decimal" .value=${x.amount} aria-describedby=${id("amount-msg")}
            aria-invalid=${amountMsg ? "true" : "false"}
            @input=${(e: any) => {
              x.amount = e.target.value;
              x.serverError.amount = "";
            }}
            @blur=${() => (x.touched.amount = true)} />
          <span id=${id("amount-msg")} class="error">${amountMsg}</span>`}

    <button type="button" ?disabled=${form.expenses.length === 1} @click=${() => removeExpense(x.id)}>Remove</button>
  </li>`;
};

class ClaimForm extends JodsElement {
  onrender() {
    if (!pendingFocus) return;
    pendingFocus = false;
    this.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }

  render() {
    const total = totalCents();
    const reasonMsg = shown(form.serverError.reason, form.touched.reason, reasonError());
    const nameMsg = shown(form.serverError.name, form.touched.name, nameError());
    const accountMsg = shown(form.serverError.account, form.touched.account, accountError());

    return html`<form data-sends=${form.sends} @submit=${(e: any) => {
      e.preventDefault();
      send();
    }}>
      <fieldset ?disabled=${form.sending}>
        <p>
          <label for="name">Your name</label>
          <input id="name" .value=${form.name} aria-describedby="name-msg"
            aria-invalid=${nameMsg ? "true" : "false"}
            @input=${(e: any) => {
              form.name = e.target.value;
              form.serverError.name = "";
            }}
            @blur=${() => (form.touched.name = true)} />
          <span id="name-msg" class="error">${nameMsg}</span>
        </p>
        <p>
          <label for="account">Account number</label>
          <input id="account" inputmode="numeric" .value=${form.account} aria-describedby="account-msg"
            aria-invalid=${accountMsg ? "true" : "false"}
            @input=${(e: any) => {
              form.account = e.target.value;
              form.serverError.account = "";
            }}
            @blur=${() => (form.touched.account = true)} />
          <span id="account-msg" class="error">${accountMsg}</span>
        </p>

        <h2>Expenses</h2>
        <ul aria-label="Expenses">${form.expenses.map(expenseRow)}</ul>
        <button type="button" @click=${addExpense}>Add an expense</button>

        ${showReason()
          ? html`<p>
              <label for="reason">Reason</label>
              <input id="reason" .value=${form.reason} aria-describedby="reason-msg"
                aria-invalid=${reasonMsg ? "true" : "false"}
                @input=${(e: any) => {
                  form.reason = e.target.value;
                  form.serverError.reason = "";
                }}
                @blur=${() => (form.touched.reason = true)} />
              <span id="reason-msg" class="error">${reasonMsg}</span>
            </p>`
          : null}

        <p>Total: ${money(total)}</p>
        <p>
          <button type="submit" ?disabled=${form.sending}>Send</button>
          <span class="error" role="alert">${form.general}</span>
          <span role="status">${form.sent}</span>
        </p>
      </fieldset>
    </form>`;
  }
}

ClaimForm.define("claim-form");

document.querySelector<HTMLElement>("#app")!.innerHTML = "<claim-form></claim-form>";
