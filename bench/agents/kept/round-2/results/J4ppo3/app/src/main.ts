import { store } from "jods";
import { html, render } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";

type Expense = {
  id: number;
  kind: Kind;
  what: string;
  amount: string; // dollars, as typed
  miles: string; // as typed, for a car
  leftWhat: boolean; // the helper has left the field, or has tried to send
  leftValue: boolean;
  serverKind: string; // message from the server, "" for none
  serverWhat: string;
  serverValue: string;
};

const MILE_CENTS = 60;
const MEALS_MAX_CENTS = 4000;
const REASON_ABOVE_CENTS = 50000;

let nextId = 1;
function newExpense(): Expense {
  return {
    id: nextId++,
    kind: "Train",
    what: "",
    amount: "",
    miles: "",
    leftWhat: false,
    leftValue: false,
    serverKind: "",
    serverWhat: "",
    serverValue: "",
  };
}

const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()] as Expense[],
  leftName: false,
  leftAccount: false,
  leftReason: false,
  serverName: "",
  serverAccount: "",
  serverReason: "",
  notice: "", // server message near Send
  sent: "", // "Claim E-17 was sent"
  sending: false,
});

// ---- Checks ----

// "12", "12.5" and "12.50" give cents; anything else gives null
function parseCents(text: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

function milesOf(e: Expense): number | null {
  const text = e.miles.trim();
  if (!/^\d+$/.test(text) || Number(text) <= 0) return null;
  return Number(text);
}

function amountOf(e: Expense): number | null {
  const cents = parseCents(e.amount);
  return cents !== null && cents > 0 ? cents : null;
}

function valueMessage(e: Expense): string {
  if (e.kind === "Car") return milesOf(e) === null ? "Please enter the miles" : "";
  const cents = amountOf(e);
  if (cents === null) return "Please enter an amount";
  if (e.kind === "Meals" && cents > MEALS_MAX_CENTS) return "Meals are at most $40.00";
  return "";
}

function whatMessage(e: Expense): string {
  return e.what.trim() === "" ? "Please say what it was for" : "";
}

// What an expense counts for in the total. A wrong or missing value counts as 0.
function worthCents(e: Expense): number {
  if (valueMessage(e) !== "") return 0;
  if (e.kind === "Car") return (milesOf(e) ?? 0) * MILE_CENTS;
  return amountOf(e) ?? 0;
}

function totalCents(): number {
  return claim.expenses.reduce((sum, e) => sum + worthCents(e), 0);
}

function reasonNeeded(): boolean {
  return totalCents() > REASON_ABOVE_CENTS;
}

function nameMessage(): string {
  return claim.name.trim() === "" ? "Please enter your name" : "";
}

function accountMessage(): string {
  return /^\d{8,12}$/.test(claim.account.trim()) ? "" : "Please enter 8 to 12 digits";
}

function reasonMessage(): string {
  return reasonNeeded() && claim.reason.trim() === "" ? "Please give a reason" : "";
}

// The id of the first wrong field, in page order, or "" if all are right
function firstWrongField(): string {
  if (nameMessage() !== "") return "name";
  if (accountMessage() !== "") return "account";
  for (const e of claim.expenses) {
    if (whatMessage(e) !== "") return `what-${e.id}`;
    if (valueMessage(e) !== "") return `value-${e.id}`;
  }
  if (reasonMessage() !== "") return "reason";
  return "";
}

function money(cents: number): string {
  return "$" + (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ---- Actions ----

function addExpense(): void {
  claim.expenses.push(newExpense());
}

function removeExpense(id: number): void {
  if (claim.expenses.length > 1) {
    claim.expenses = claim.expenses.filter((e) => e.id !== id);
  }
}

function parseBody(text: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function send(event: Event): Promise<void> {
  event.preventDefault();
  if (claim.sending) return;

  // Show the messages of every field that is wrong
  claim.leftName = true;
  claim.leftAccount = true;
  claim.leftReason = true;
  claim.serverName = "";
  claim.serverAccount = "";
  claim.serverReason = "";
  claim.notice = "";
  claim.sent = "";
  for (const e of claim.expenses) {
    e.leftWhat = true;
    e.leftValue = true;
    e.serverKind = "";
    e.serverWhat = "";
    e.serverValue = "";
  }

  const wrong = firstWrongField();
  if (wrong !== "") {
    document.getElementById(wrong)?.focus();
    return;
  }

  // Keep the expense objects of this send, so server messages go to the right expense
  const sentExpenses = claim.expenses.slice();
  const total = totalCents();
  const body = {
    name: claim.name.trim(),
    account: claim.account.trim(),
    expenses: sentExpenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.what.trim(), miles: milesOf(e) ?? 0 }
        : { kind: e.kind, for: e.what.trim(), amount: amountOf(e) ?? 0 }
    ),
    ...(total > REASON_ABOVE_CENTS ? { reason: claim.reason.trim() } : {}),
  };

  claim.sending = true;
  let ok = false;
  let data: Record<string, unknown> = {};
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    ok = response.ok;
    data = parseBody(await response.text());
  } catch {
    ok = false;
    data = {};
  }
  claim.sending = false;

  if (ok) {
    claim.sent = typeof data.number === "string" ? `Claim ${data.number} was sent` : "The claim was sent";
    // Name and account stay; the rest is as in a new claim
    claim.expenses = [newExpense()];
    claim.reason = "";
    claim.leftName = false;
    claim.leftAccount = false;
    claim.leftReason = false;
    return;
  }

  // The claim was refused: put each server text at its field
  const near: string[] = [];
  let named = 0;
  if (typeof data.error === "string") near.push(data.error);
  const errors = Array.isArray(data.errors) ? data.errors : [];
  for (const item of errors) {
    if (typeof item !== "object" || item === null) continue;
    const { field, expense, text } = item as { field?: unknown; expense?: unknown; text?: unknown };
    if (typeof text !== "string") continue;
    const target = typeof expense === "number" ? sentExpenses[expense] : undefined;
    if (field === "name") {
      claim.serverName = text;
      named++;
    } else if (field === "account") {
      claim.serverAccount = text;
      named++;
    } else if (field === "reason") {
      claim.serverReason = text;
      named++;
    } else if (
      target !== undefined &&
      claim.expenses.some((e) => e.id === target.id) &&
      (field === "kind" || field === "for" || field === "amount" || field === "miles")
    ) {
      if (field === "kind") target.serverKind = text;
      else if (field === "for") target.serverWhat = text;
      else target.serverValue = text;
      named++;
    } else {
      near.push(text);
    }
  }
  if (near.length > 0) claim.notice = near.join(" ");
  else if (named === 0) claim.notice = "The claim could not be sent";
}

// ---- View ----

const value = (event: Event) => (event.target as HTMLInputElement | HTMLSelectElement).value;

const error = (text: string) => (text === "" ? null : html`<span class="error">${text}</span>`);

function expenseRow(e: Expense, count: number) {
  const whatText = (e.leftWhat ? whatMessage(e) : "") || e.serverWhat;
  const valueText = (e.leftValue ? valueMessage(e) : "") || e.serverValue;
  return html`<li key=${e.id} class="expense">
    <div class="field">
      <label for=${`kind-${e.id}`}>Kind</label>
      <select
        id=${`kind-${e.id}`}
        .value=${e.kind}
        @change=${(event: Event) => {
          e.kind = value(event) as Kind;
          e.leftValue = false;
          e.serverKind = "";
        }}
      >
        <option>Train</option>
        <option>Meals</option>
        <option>Material</option>
        <option>Car</option>
      </select>
      ${error(e.serverKind)}
    </div>
    <div class="field">
      <label for=${`what-${e.id}`}>What for</label>
      <input
        id=${`what-${e.id}`}
        .value=${e.what}
        aria-invalid=${whatText !== "" ? "true" : "false"}
        @input=${(event: Event) => {
          e.what = value(event);
          e.serverWhat = "";
        }}
        @blur=${() => {
          e.leftWhat = true;
        }}
      />
      ${error(whatText)}
    </div>
    ${e.kind === "Car"
      ? html`<div class="field">
          <label for=${`value-${e.id}`}>Miles</label>
          <input
            id=${`value-${e.id}`}
            inputmode="numeric"
            .value=${e.miles}
            aria-invalid=${valueText !== "" ? "true" : "false"}
            @input=${(event: Event) => {
              e.miles = value(event);
              e.serverValue = "";
            }}
            @blur=${() => {
              e.leftValue = true;
            }}
          />
          <span class="worth">${money(worthCents(e))}</span>
          ${error(valueText)}
        </div>`
      : html`<div class="field">
          <label for=${`value-${e.id}`}>Amount</label>
          <input
            id=${`value-${e.id}`}
            inputmode="decimal"
            .value=${e.amount}
            aria-invalid=${valueText !== "" ? "true" : "false"}
            @input=${(event: Event) => {
              e.amount = value(event);
              e.serverValue = "";
            }}
            @blur=${() => {
              e.leftValue = true;
            }}
          />
          ${error(valueText)}
        </div>`}
    <button type="button" ?disabled=${count <= 1} @click=${() => removeExpense(e.id)}>Remove</button>
  </li>`;
}

function view() {
  const nameText = (claim.leftName ? nameMessage() : "") || claim.serverName;
  const accountText = (claim.leftAccount ? accountMessage() : "") || claim.serverAccount;
  const reasonText = (claim.leftReason ? reasonMessage() : "") || claim.serverReason;
  return html`
    <h1>Expense claim</h1>
    ${claim.sent !== "" && html`<p class="sent" role="status">${claim.sent}</p>`}
    <form @submit=${send}>
      <div class="field">
        <label for="name">Your name</label>
        <input
          id="name"
          .value=${claim.name}
          aria-invalid=${nameText !== "" ? "true" : "false"}
          @input=${(event: Event) => {
            claim.name = value(event);
            claim.serverName = "";
          }}
          @blur=${() => {
            claim.leftName = true;
          }}
        />
        ${error(nameText)}
      </div>
      <div class="field">
        <label for="account">Account number</label>
        <input
          id="account"
          inputmode="numeric"
          .value=${claim.account}
          aria-invalid=${accountText !== "" ? "true" : "false"}
          @input=${(event: Event) => {
            claim.account = value(event);
            claim.serverAccount = "";
          }}
          @blur=${() => {
            claim.leftAccount = true;
          }}
        />
        ${error(accountText)}
      </div>

      <ul aria-label="Expenses" class="expenses">
        ${claim.expenses.map((e) => expenseRow(e, claim.expenses.length))}
      </ul>
      <button type="button" @click=${() => addExpense()}>Add an expense</button>

      <p class="total">Total: ${money(totalCents())}</p>

      ${reasonNeeded() &&
      html`<div class="field">
        <label for="reason">Reason</label>
        <input
          id="reason"
          .value=${claim.reason}
          aria-invalid=${reasonText !== "" ? "true" : "false"}
          @input=${(event: Event) => {
            claim.reason = value(event);
            claim.serverReason = "";
          }}
          @blur=${() => {
            claim.leftReason = true;
          }}
        />
        ${error(reasonText)}
      </div>`}

      <div class="send">
        <button type="submit" ?disabled=${claim.sending}>Send</button>
        ${error(claim.notice)}
      </div>
    </form>
  `;
}

const app = document.querySelector<HTMLDivElement>("#app")!;
claim.subscribe(() => render(app, view()));
