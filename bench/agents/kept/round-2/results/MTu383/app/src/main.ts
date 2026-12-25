import { onUpdate, store } from "jods";
import { html, render } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type ExpenseField = "kind" | "what" | "amount" | "miles";
type TopField = "name" | "account" | "reason";

type Expense = {
  id: number;
  kind: Kind;
  what: string;
  amount: string;
  miles: string;
  shown: { what: boolean; amount: boolean; miles: boolean };
  errors: { kind: string; what: string; amount: string; miles: string };
};

type ServerError = { field?: unknown; expense?: unknown; text?: unknown };

const MILE_VALUE_CENTS = 60;
const REASON_LIMIT_CENTS = 50000;
const MEALS_LIMIT_CENTS = 4000;
const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;
const MILES_PATTERN = /^\d+$/;
const ACCOUNT_PATTERN = /^\d{8,12}$/;

// Server field names that belong to the claim, and to an expense.
const TOP_FIELDS: Record<string, TopField> = { name: "name", account: "account", reason: "reason" };
const EXPENSE_FIELDS: Record<string, ExpenseField> = {
  kind: "kind",
  for: "what",
  what: "what",
  amount: "amount",
  miles: "miles",
};

const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [] as Expense[],
  shown: { name: false, account: false, reason: false },
  serverErrors: { name: "", account: "", reason: "" },
  note: "",
  sent: "",
  sending: false,
});

let nextId = 1;

function newExpense(): Expense {
  return {
    id: nextId++,
    kind: "Train",
    what: "",
    amount: "",
    miles: "",
    shown: { what: false, amount: false, miles: false },
    errors: { kind: "", what: "", amount: "", miles: "" },
  };
}

claim.expenses = [newExpense()];

// ---- Checks -------------------------------------------------------------

function fieldOf(e: Expense): "amount" | "miles" {
  return e.kind === "Car" ? "miles" : "amount";
}

// The worth of an expense in cents, and the problem with it ("" when right).
// A wrong expense is worth 0.
function amountCheck(e: Expense): { cents: number; problem: string } {
  if (e.kind === "Car") {
    const text = e.miles.trim();
    if (!MILES_PATTERN.test(text) || Number(text) <= 0) {
      return { cents: 0, problem: "Please enter the miles" };
    }
    return { cents: Number(text) * MILE_VALUE_CENTS, problem: "" };
  }
  const text = e.amount.trim();
  if (!AMOUNT_PATTERN.test(text)) return { cents: 0, problem: "Please enter an amount" };
  const [whole, fraction = ""] = text.split(".");
  const cents = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  if (cents <= 0) return { cents: 0, problem: "Please enter an amount" };
  if (e.kind === "Meals" && cents > MEALS_LIMIT_CENTS) {
    return { cents: 0, problem: "Meals are at most $40.00" };
  }
  return { cents, problem: "" };
}

function nameProblem(): string {
  return claim.name.trim() === "" ? "Please enter your name" : "";
}

function accountProblem(): string {
  return ACCOUNT_PATTERN.test(claim.account.trim()) ? "" : "Please enter 8 to 12 digits";
}

function whatProblem(e: Expense): string {
  return e.what.trim() === "" ? "Please say what it was for" : "";
}

function totalCents(): number {
  return claim.expenses.reduce((sum, e) => sum + amountCheck(e).cents, 0);
}

function reasonVisible(): boolean {
  return totalCents() > REASON_LIMIT_CENTS;
}

function reasonProblem(): string {
  return reasonVisible() && claim.reason.trim() === "" ? "Please give a reason" : "";
}

// Every wrong field in form order, with the id of its element.
function wrongFields(): string[] {
  const list: { id: string; problem: string }[] = [
    { id: "name", problem: nameProblem() },
    { id: "account", problem: accountProblem() },
  ];
  for (const e of claim.expenses) {
    list.push({ id: `what-${e.id}`, problem: whatProblem(e) });
    list.push({ id: `${fieldOf(e)}-${e.id}`, problem: amountCheck(e).problem });
  }
  if (reasonVisible()) list.push({ id: "reason", problem: reasonProblem() });
  return list.filter((item) => item.problem !== "").map((item) => item.id);
}

// ---- Display helpers ----------------------------------------------------

function valueOf(event: Event): string {
  return (event.target as HTMLInputElement | HTMLSelectElement).value;
}

function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

// The server's text wins until the field changes; then our own problem shows once the field was left.
function messageOf(server: string, shown: boolean, problem: string): string {
  return server || (shown ? problem : "");
}

function errorText(text: string) {
  return text ? html`<span class="error">${text}</span>` : null;
}

function join(old: string, text: string): string {
  return old ? `${old} ${text}` : text;
}

// ---- Actions ------------------------------------------------------------

function addExpense() {
  claim.expenses = [...claim.expenses, newExpense()];
}

function removeExpense(id: number) {
  if (claim.expenses.length < 2) return;
  claim.expenses = claim.expenses.filter((e) => e.id !== id);
}

function resetForNextClaim() {
  claim.expenses = [newExpense()];
  claim.reason = "";
  claim.shown.name = false;
  claim.shown.account = false;
  claim.shown.reason = false;
  claim.serverErrors.name = "";
  claim.serverErrors.account = "";
  claim.serverErrors.reason = "";
  claim.note = "";
}

// Puts the server's texts at their fields. `ids` is the list of expenses as they were sent.
function applyServerErrors(data: Record<string, unknown>, ids: number[]) {
  const list = Array.isArray(data.errors) ? (data.errors as ServerError[]) : [];
  const showReason = reasonVisible();
  const loose: string[] = [];
  let placed = 0;

  for (const err of list) {
    const text = typeof err?.text === "string" ? err.text : "";
    if (!text) continue;
    const field = typeof err.field === "string" ? err.field : "";

    if (Object.hasOwn(TOP_FIELDS, field)) {
      const key = TOP_FIELDS[field];
      if (key !== "reason" || showReason) {
        claim.serverErrors[key] = join(claim.serverErrors[key], text);
        placed++;
        continue;
      }
    } else if (Object.hasOwn(EXPENSE_FIELDS, field)) {
      const index = typeof err.expense === "number" ? err.expense : -1;
      const id = ids[index];
      const expense = id === undefined ? undefined : claim.expenses.find((e) => e.id === id);
      const key = EXPENSE_FIELDS[field];
      const visible =
        expense !== undefined &&
        (key === "kind" || key === "what" || key === fieldOf(expense));
      if (expense && visible) {
        expense.errors[key] = join(expense.errors[key], text);
        placed++;
        continue;
      }
    }
    loose.push(text);
  }

  if (loose.length) {
    claim.note = loose.join(" ");
  } else if (placed === 0) {
    const fallback = typeof data.error === "string" && data.error ? data.error : "";
    claim.note = fallback || "The claim could not be sent";
  }
}

async function send() {
  if (claim.sending) return;
  claim.sent = "";

  // From now on every field shows its problem.
  claim.shown.name = true;
  claim.shown.account = true;
  claim.shown.reason = true;
  for (const e of claim.expenses) {
    e.shown.what = true;
    e.shown.amount = true;
    e.shown.miles = true;
  }

  const wrong = wrongFields();
  if (wrong.length > 0) {
    document.getElementById(wrong[0])?.focus();
    return;
  }

  // A new attempt: the texts of the last one go away.
  claim.note = "";
  claim.serverErrors.name = "";
  claim.serverErrors.account = "";
  claim.serverErrors.reason = "";
  for (const e of claim.expenses) {
    e.errors.kind = "";
    e.errors.what = "";
    e.errors.amount = "";
    e.errors.miles = "";
  }

  const ids = claim.expenses.map((e) => e.id);
  const withReason = reasonVisible();
  const body = {
    name: claim.name.trim(),
    account: claim.account.trim(),
    expenses: claim.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.what.trim(), miles: Number(e.miles.trim()) }
        : { kind: e.kind, for: e.what.trim(), amount: amountCheck(e).cents }
    ),
    ...(withReason ? { reason: claim.reason.trim() } : {}),
  };

  claim.sending = true;
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    let data: Record<string, unknown> = {};
    try {
      const parsed: unknown = await response.json();
      if (parsed && typeof parsed === "object") data = parsed as Record<string, unknown>;
    } catch {
      // The answer was not JSON; the fallback text is used below.
    }
    if (response.ok && typeof data.number === "string") {
      const number = data.number;
      resetForNextClaim();
      claim.sent = `Claim ${number} was sent`;
    } else {
      applyServerErrors(data, ids);
    }
  } catch {
    claim.note = "The claim could not be sent";
  } finally {
    claim.sending = false;
  }
}

// ---- View ---------------------------------------------------------------

function view() {
  const total = totalCents();
  const showReason = reasonVisible();

  return html`
    <h1>Expense claim</h1>
    <form @submit=${(event: Event) => {
      event.preventDefault();
      void send();
    }}>
      <p>
        <label for="name">Your name</label>
        <input id="name" .value=${claim.name} ?disabled=${claim.sending}
          @input=${(event: Event) => {
            claim.name = valueOf(event);
            claim.serverErrors.name = "";
          }}
          @blur=${() => {
            claim.shown.name = true;
          }} />
        ${errorText(messageOf(claim.serverErrors.name, claim.shown.name, nameProblem()))}
      </p>

      <p>
        <label for="account">Account number</label>
        <input id="account" inputmode="numeric" .value=${claim.account} ?disabled=${claim.sending}
          @input=${(event: Event) => {
            claim.account = valueOf(event);
            claim.serverErrors.account = "";
          }}
          @blur=${() => {
            claim.shown.account = true;
          }} />
        ${errorText(messageOf(claim.serverErrors.account, claim.shown.account, accountProblem()))}
      </p>

      <ul aria-label="Expenses">
        ${claim.expenses.map(
          (e) => html`<li key=${e.id}>
            <p>
              <label for=${`kind-${e.id}`}>Kind</label>
              <select id=${`kind-${e.id}`} .value=${e.kind} ?disabled=${claim.sending}
                @change=${(event: Event) => {
                  e.kind = valueOf(event) as Kind;
                  e.errors.kind = "";
                }}>
                <option>Train</option>
                <option>Meals</option>
                <option>Material</option>
                <option>Car</option>
              </select>
              ${errorText(e.errors.kind)}
            </p>

            <p>
              <label for=${`what-${e.id}`}>What for</label>
              <input id=${`what-${e.id}`} .value=${e.what} ?disabled=${claim.sending}
                @input=${(event: Event) => {
                  e.what = valueOf(event);
                  e.errors.what = "";
                }}
                @blur=${() => {
                  e.shown.what = true;
                }} />
              ${errorText(messageOf(e.errors.what, e.shown.what, whatProblem(e)))}
            </p>

            ${fieldOf(e) === "miles"
              ? html`<p>
                  <label for=${`miles-${e.id}`}>Miles</label>
                  <input id=${`miles-${e.id}`} inputmode="numeric" .value=${e.miles} ?disabled=${claim.sending}
                    @input=${(event: Event) => {
                      e.miles = valueOf(event);
                      e.errors.miles = "";
                    }}
                    @blur=${() => {
                      e.shown.miles = true;
                    }} />
                  <span class="worth">${money(amountCheck(e).cents)}</span>
                  ${errorText(messageOf(e.errors.miles, e.shown.miles, amountCheck(e).problem))}
                </p>`
              : html`<p>
                  <label for=${`amount-${e.id}`}>Amount</label>
                  <input id=${`amount-${e.id}`} inputmode="decimal" .value=${e.amount} ?disabled=${claim.sending}
                    @input=${(event: Event) => {
                      e.amount = valueOf(event);
                      e.errors.amount = "";
                    }}
                    @blur=${() => {
                      e.shown.amount = true;
                    }} />
                  ${errorText(messageOf(e.errors.amount, e.shown.amount, amountCheck(e).problem))}
                </p>`}

            <p>
              <button type="button" ?disabled=${claim.expenses.length < 2 || claim.sending}
                @click=${() => removeExpense(e.id)}>Remove</button>
            </p>
          </li>`
        )}
      </ul>

      <p><button type="button" ?disabled=${claim.sending} @click=${() => addExpense()}>Add an expense</button></p>

      <p>Total: ${money(total)}</p>

      ${showReason
        ? html`<p>
            <label for="reason">Reason</label>
            <input id="reason" .value=${claim.reason} ?disabled=${claim.sending}
              @input=${(event: Event) => {
                claim.reason = valueOf(event);
                claim.serverErrors.reason = "";
              }}
              @blur=${() => {
                claim.shown.reason = true;
              }} />
            ${errorText(messageOf(claim.serverErrors.reason, claim.shown.reason, reasonProblem()))}
          </p>`
        : null}

      <p><button type="submit" ?disabled=${claim.sending}>Send</button></p>
      ${errorText(claim.note)}
      ${claim.sent ? html`<p class="sent" role="status">${claim.sent}</p>` : null}
    </form>
  `;
}

const app = document.querySelector<HTMLElement>("#app")!;
onUpdate(claim, () => render(app, view()));
