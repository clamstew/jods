import { bind, html, mount, store } from "jods/web";
import { form, FormError, type Check } from "jods/form";

type Expense = { id: number; kind: string; for: string; amount: string; miles: string };

let nextId = 1;
const newExpense = (): Expense => ({ id: nextId++, kind: "Train", for: "", amount: "", miles: "" });

const LIMIT_CENTS = 50000; // a total above $500 needs a reason
const MEALS_MAX_CENTS = 4000; // meals are at most $40.00
const MILE_CENTS = 60; // a mile is worth $0.60

const claim = store({ name: "", account: "", reason: "", expenses: [newExpense()] });
const ui = store({ notice: "", sent: "" });

// Whole cents of "12", "12.5" or "12.50"; null when wrong or not above 0.
function amountCents(text: string): number | null {
  const s = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [dollars, cents = ""] = s.split(".");
  const value = Number(dollars) * 100 + Number((cents + "00").slice(0, 2));
  return value > 0 ? value : null;
}

// Whole miles above 0; null when wrong.
function milesValue(text: string): number | null {
  const s = text.trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

// What an expense counts for in the total. Wrong or missing counts as 0.
function worthCents(e: Expense): number {
  if (e.kind === "Car") {
    const miles = milesValue(e.miles);
    return miles === null ? 0 : miles * MILE_CENTS;
  }
  const cents = amountCents(e.amount);
  if (cents === null) return 0;
  if (e.kind === "Meals" && cents > MEALS_MAX_CENTS) return 0;
  return cents;
}

const total = () => claim.expenses.reduce((sum, e) => sum + worthCents(e), 0);
const money = (cents: number) => `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;

function amountMessage(e: Expense): string | false {
  const cents = amountCents(e.amount);
  if (cents === null) return "Please enter an amount";
  if (e.kind === "Meals" && cents > MEALS_MAX_CENTS) return "Meals are at most $40.00";
  return false;
}

// Where a server error goes: a visible field, or null (then it is shown near Send).
function targetOf(field: unknown, index: unknown, expenses: Expense[]): { object: object; key: string } | null {
  if (field === "name" || field === "account") return { object: claim, key: field };
  if (field === "reason") return total() > LIMIT_CENTS ? { object: claim, key: "reason" } : null;
  if (field === "for" || field === "amount" || field === "miles") {
    const e = typeof index === "number" ? expenses[index] : undefined;
    if (!e) return null;
    if (field === "amount" && e.kind === "Car") return null;
    if (field === "miles" && e.kind !== "Car") return null;
    return { object: e, key: field };
  }
  return null;
}

async function sendClaim(): Promise<void> {
  ui.notice = "";
  ui.sent = "";
  // The expenses as they are now: the server's indexes refer to this list.
  const expenses = claim.expenses.slice();
  const body = {
    name: claim.name.trim(),
    account: claim.account.trim(),
    expenses: expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: milesValue(e.miles)! }
        : { kind: e.kind, for: e.for.trim(), amount: amountCents(e.amount)! }
    ),
    ...(total() > LIMIT_CENTS ? { reason: claim.reason.trim() } : {}),
  };

  let response: Response;
  try {
    response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    ui.notice = "The claim could not be sent";
    throw new FormError(ui.notice);
  }
  const data: any = await response.json().catch(() => ({}));

  if (response.ok) {
    const number = typeof data?.number === "string" ? data.number : "";
    ui.sent = number ? `Claim ${number} was sent` : "The claim was sent";
    claim.reason = "";
    claim.expenses.splice(0, claim.expenses.length, newExpense());
    return;
  }

  const fields: Check[] = [];
  const general: string[] = [];
  const errors: any[] = Array.isArray(data?.errors) ? data.errors : [];
  for (const err of errors) {
    const text = typeof err?.text === "string" && err.text ? err.text : "The claim could not be sent";
    const target = targetOf(err?.field, err?.expense, expenses);
    if (target) fields.push([target.object, target.key, text]);
    else general.push(text);
  }
  if (!errors.length && typeof data?.error === "string" && data.error) general.push(data.error);
  ui.notice = general.join(" ") || (fields.length ? "" : "The claim could not be sent");
  throw new FormError(ui.notice || "The claim could not be sent", fields);
}

const claimForm = form({
  check: () => {
    const checks: Check[] = [
      [claim, "name", claim.name.trim() ? false : "Please enter your name"],
      [claim, "account", /^\d{8,12}$/.test(claim.account.trim()) ? false : "Please enter 8 to 12 digits"],
    ];
    for (const e of claim.expenses) {
      checks.push([e, "for", e.for.trim() ? false : "Please say what it was for"]);
      if (e.kind === "Car") {
        checks.push([e, "miles", milesValue(e.miles) === null ? "Please enter the miles" : false]);
      } else {
        checks.push([e, "amount", amountMessage(e)]);
      }
    }
    if (total() > LIMIT_CENTS) {
      checks.push([claim, "reason", claim.reason.trim() ? false : "Please give a reason"]);
    }
    return checks;
  },
  send: sendClaim,
});

const note = (msg: string | null) => (msg ? html`<span class="error" role="alert">${msg}</span>` : null);

const addExpense = () => {
  claim.expenses.push(newExpense());
};

const removeExpense = (e: Expense) => {
  const i = claim.expenses.indexOf(e);
  if (i >= 0 && claim.expenses.length > 1) claim.expenses.splice(i, 1);
};

const row = (e: Expense) => html`
  <li key=${e.id}>
    <label for=${"kind-" + e.id}>Kind</label>
    <select id=${"kind-" + e.id} value=${bind(e, "kind")}>
      <option>Train</option><option>Meals</option><option>Material</option><option>Car</option>
    </select>
    <label for=${"for-" + e.id}>What for</label>
    <input id=${"for-" + e.id} value=${bind(e, "for")} />
    ${note(claimForm.message(e, "for"))}
    ${e.kind === "Car"
      ? html`<label for=${"miles-" + e.id}>Miles</label>
          <input id=${"miles-" + e.id} value=${bind(e, "miles")} />
          ${note(claimForm.message(e, "miles"))}
          <span class="worth">${money(worthCents(e))}</span>`
      : html`<label for=${"amount-" + e.id}>Amount</label>
          <input id=${"amount-" + e.id} value=${bind(e, "amount")} />
          ${note(claimForm.message(e, "amount"))}`}
    <button type="button" ?disabled=${claim.expenses.length < 2} @click=${() => removeExpense(e)}>Remove</button>
  </li>
`;

mount("#app", () => html`
  <h1>Expense claim</h1>
  <form @submit=${claimForm.send}>
    <p>
      <label for="name">Your name</label>
      <input id="name" value=${bind(claim, "name")} />
      ${note(claimForm.message(claim, "name"))}
    </p>
    <p>
      <label for="account">Account number</label>
      <input id="account" value=${bind(claim, "account")} />
      ${note(claimForm.message(claim, "account"))}
    </p>
    <ul aria-label="Expenses">${claim.expenses.map(row)}</ul>
    <p><button type="button" @click=${addExpense}>Add an expense</button></p>
    <p>Total: ${money(total())}</p>
    ${total() > LIMIT_CENTS
      ? html`<p>
          <label for="reason">Reason</label>
          <input id="reason" value=${bind(claim, "reason")} />
          ${note(claimForm.message(claim, "reason"))}
        </p>`
      : null}
    <p>
      <button ?disabled=${claimForm.busy}>Send</button>
      ${note(ui.notice || null)}
    </p>
    <p role="status">${ui.sent}</p>
  </form>
`);
