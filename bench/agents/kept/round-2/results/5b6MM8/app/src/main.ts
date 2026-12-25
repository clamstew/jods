import { store } from "jods";
import { html, render } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type Field = "for" | "amount" | "miles";

type Expense = {
  id: number;
  kind: Kind;
  for: string;
  amount: string;
  miles: string;
  shown: { for: boolean; amount: boolean; miles: boolean };
};

type Refusal = {
  error?: unknown;
  errors?: { field?: unknown; expense?: unknown; text?: unknown }[];
};

const MEALS_LIMIT = 4000; // cents
const REASON_LIMIT = 50000; // cents: the reason is needed above $500.00
const MILE_CENTS = 60;

let nextId = 1;

function newExpense(): Expense {
  return {
    id: nextId++,
    kind: "Train",
    for: "",
    amount: "",
    miles: "",
    shown: { for: false, amount: false, miles: false },
  };
}

const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()],
  // A field shows its message once it has been left, or after Send.
  shown: { name: false, account: false, reason: false },
  // Messages from the server, keyed by "name", "account", "reason" or "<expense id>:<field>".
  serverErrors: [] as { key: string; text: string }[],
  sendError: "",
  result: "",
  sending: false,
});

// ---- Parsing and checks ----

// Dollars as cents, or null if the text is not an amount with at most two decimals.
function amountCents(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+|\d*\.\d{1,2})$/.test(t)) return null;
  const [whole, fraction = ""] = t.split(".");
  const cents = Number(whole || "0") * 100 + Number((fraction + "00").slice(0, 2));
  return Number.isSafeInteger(cents) ? cents : null;
}

// Whole miles above 0, or null.
function wholeMiles(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const miles = Number(t);
  return miles > 0 && Number.isSafeInteger(miles * MILE_CENTS) ? miles : null;
}

const isCar = (e: Expense) => e.kind === "Car";

function fieldShown(e: Expense, field: Field): boolean {
  if (field === "for") return true;
  return field === "miles" ? isCar(e) : !isCar(e);
}

function expenseProblem(e: Expense, field: Field): string | null {
  if (field === "for") return e.for.trim() ? null : "Please say what it was for";
  if (field === "miles") return wholeMiles(e.miles) === null ? "Please enter the miles" : null;
  const cents = amountCents(e.amount);
  if (cents === null || cents <= 0) return "Please enter an amount";
  if (e.kind === "Meals" && cents > MEALS_LIMIT) return "Meals are at most $40.00";
  return null;
}

// What an expense is worth in cents. A wrong or missing amount or miles counts as 0.
function worth(e: Expense): number {
  if (isCar(e)) return (wholeMiles(e.miles) ?? 0) * MILE_CENTS;
  return expenseProblem(e, "amount") === null ? (amountCents(e.amount) ?? 0) : 0;
}

const total = () => claim.expenses.reduce((sum, e) => sum + worth(e), 0);
const reasonNeeded = () => total() > REASON_LIMIT;

const nameProblem = () => (claim.name.trim() ? null : "Please enter your name");
const accountProblem = () =>
  /^\d{8,12}$/.test(claim.account.trim()) ? null : "Please enter 8 to 12 digits";
const reasonProblem = () =>
  reasonNeeded() && !claim.reason.trim() ? "Please give a reason" : null;

// ---- Server messages ----

const rowKey = (e: Expense, field: Field) => `${e.id}:${field}`;

function serverText(key: string): string | null {
  const texts = claim.serverErrors.filter((err) => err.key === key).map((err) => err.text);
  return texts.length ? texts.join(" ") : null;
}

function forget(...keys: string[]) {
  claim.serverErrors = claim.serverErrors.filter((err) => !keys.includes(err.key));
}

// The message of a field: the server's text, or else the local one once the field has been left.
function messageFor(key: string, local: string | null, shown: boolean): string | null {
  return serverText(key) ?? (shown ? local : null);
}

// Where a server error goes, or null if no field on the page shows it.
// `ids` are the expense ids in the order they were sent.
function attachKey(field: unknown, expense: unknown, ids: number[]): string | null {
  if (field === "name" || field === "account") return field;
  if (field === "reason") return reasonNeeded() ? "reason" : null;
  if (field === "for" || field === "amount" || field === "miles") {
    const id = typeof expense === "number" ? ids[expense] : undefined;
    const row = claim.expenses.find((e) => e.id === id);
    if (row && fieldShown(row, field)) return rowKey(row, field);
  }
  return null;
}

// ---- Actions ----

function addExpense() {
  claim.expenses.push(newExpense());
}

function removeExpense(e: Expense) {
  if (claim.expenses.length > 1) claim.expenses = claim.expenses.filter((x) => x.id !== e.id);
}

function setKind(e: Expense, kind: Kind) {
  e.kind = kind;
  forget(rowKey(e, "amount"), rowKey(e, "miles"));
}

// The id of the first field that is wrong, in page order, or null if all are right.
function firstWrong(): string | null {
  if (nameProblem()) return "name";
  if (accountProblem()) return "account";
  for (const e of claim.expenses) {
    if (expenseProblem(e, "for")) return `for-${e.id}`;
    const field: Field = isCar(e) ? "miles" : "amount";
    if (expenseProblem(e, field)) return `${field}-${e.id}`;
  }
  if (reasonProblem()) return "reason";
  return null;
}

function send() {
  if (claim.sending) return;
  claim.result = "";
  claim.sendError = "";
  claim.serverErrors = [];
  claim.shown.name = true;
  claim.shown.account = true;
  claim.shown.reason = true;
  for (const e of claim.expenses) {
    e.shown.for = true;
    e.shown.amount = true;
    e.shown.miles = true;
  }

  const wrong = firstWrong();
  if (wrong) {
    render(app, view());
    document.getElementById(wrong)?.focus();
    return;
  }

  const ids = claim.expenses.map((e) => e.id);
  const body = {
    name: claim.name.trim(),
    account: claim.account.trim(),
    expenses: claim.expenses.map((e) =>
      isCar(e)
        ? { kind: e.kind, for: e.for.trim(), miles: wholeMiles(e.miles)! }
        : { kind: e.kind, for: e.for.trim(), amount: amountCents(e.amount)! }
    ),
    ...(reasonNeeded() ? { reason: claim.reason.trim() } : {}),
  };

  claim.sending = true;
  fetch("/api/claims", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
    .then(async (res) => {
      const data: Refusal & { number?: unknown } | null = await res.json().catch(() => null);
      if (res.ok && typeof data?.number === "string") sent(data.number);
      else refused(data, ids);
    })
    .catch(() => refused(null, ids))
    .finally(() => {
      claim.sending = false;
    });
}

function sent(number: string) {
  claim.result = `Claim ${number} was sent`;
  claim.expenses = [newExpense()];
  claim.reason = "";
  claim.shown.reason = false;
  claim.serverErrors = [];
  claim.sendError = "";
}

function refused(data: Refusal | null, ids: number[]) {
  const loose: string[] = [];
  const errors = Array.isArray(data?.errors) ? data.errors : [];
  for (const err of errors) {
    const text = typeof err.text === "string" ? err.text : "";
    if (!text) continue;
    const key = attachKey(err.field, err.expense, ids);
    if (key) claim.serverErrors.push({ key, text });
    else loose.push(text);
  }
  if (loose.length === 0 && claim.serverErrors.length === 0) {
    loose.push(typeof data?.error === "string" && data.error ? data.error : "The claim could not be sent");
  }
  claim.sendError = loose.join(" ");
}

// ---- View ----

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const warn = (text: string | null) => (text ? html`<p class="error">${text}</p>` : null);

function expenseView(e: Expense) {
  const amountOrMiles = isCar(e)
    ? html`<label for=${`miles-${e.id}`}>Miles</label>
        <input id=${`miles-${e.id}`} inputmode="numeric" .value=${e.miles}
          @input=${(ev) => { e.miles = ev.target.value; forget(rowKey(e, "miles")); }}
          @blur=${() => (e.shown.miles = true)} />
        ${warn(messageFor(rowKey(e, "miles"), expenseProblem(e, "miles"), e.shown.miles))}
        <span>${money(worth(e))}</span>`
    : html`<label for=${`amount-${e.id}`}>Amount</label>
        <input id=${`amount-${e.id}`} inputmode="decimal" .value=${e.amount}
          @input=${(ev) => { e.amount = ev.target.value; forget(rowKey(e, "amount")); }}
          @blur=${() => (e.shown.amount = true)} />
        ${warn(messageFor(rowKey(e, "amount"), expenseProblem(e, "amount"), e.shown.amount))}`;

  return html`<li key=${e.id}>
    <label for=${`kind-${e.id}`}>Kind</label>
    <select id=${`kind-${e.id}`} .value=${e.kind} @change=${(ev) => setKind(e, ev.target.value)}>
      <option value="Train">Train</option>
      <option value="Meals">Meals</option>
      <option value="Material">Material</option>
      <option value="Car">Car</option>
    </select>
    <label for=${`for-${e.id}`}>What for</label>
    <input id=${`for-${e.id}`} .value=${e.for}
      @input=${(ev) => { e.for = ev.target.value; forget(rowKey(e, "for")); }}
      @blur=${() => (e.shown.for = true)} />
    ${warn(messageFor(rowKey(e, "for"), expenseProblem(e, "for"), e.shown.for))}
    ${amountOrMiles}
    <button type="button" ?disabled=${claim.expenses.length === 1} @click=${() => removeExpense(e)}>Remove</button>
  </li>`;
}

function view() {
  return html`
    <h1>Expense claim</h1>
    <form @submit=${send}>
      <fieldset ?disabled=${claim.sending}>
        <div class="field">
          <label for="name">Your name</label>
          <input id="name" .value=${claim.name}
            @input=${(ev) => { claim.name = ev.target.value; forget("name"); }}
            @blur=${() => (claim.shown.name = true)} />
          ${warn(messageFor("name", nameProblem(), claim.shown.name))}
        </div>
        <div class="field">
          <label for="account">Account number</label>
          <input id="account" inputmode="numeric" .value=${claim.account}
            @input=${(ev) => { claim.account = ev.target.value; forget("account"); }}
            @blur=${() => (claim.shown.account = true)} />
          ${warn(messageFor("account", accountProblem(), claim.shown.account))}
        </div>

        <ul aria-label="Expenses">
          ${claim.expenses.map((e) => expenseView(e))}
        </ul>
        <button type="button" @click=${addExpense}>Add an expense</button>

        <p>Total: ${money(total())}</p>

        ${reasonNeeded()
          ? html`<div class="field">
              <label for="reason">Reason</label>
              <input id="reason" .value=${claim.reason}
                @input=${(ev) => { claim.reason = ev.target.value; forget("reason"); }}
                @blur=${() => (claim.shown.reason = true)} />
              ${warn(messageFor("reason", reasonProblem(), claim.shown.reason))}
            </div>`
          : null}

        ${warn(claim.sendError || null)}
        <button type="submit" ?disabled=${claim.sending}>Send</button>
        ${claim.result ? html`<p role="status">${claim.result}</p>` : null}
      </fieldset>
    </form>
  `;
}

const app = document.querySelector<HTMLElement>("#app")!;
const draw = () => render(app, view());
claim.subscribe(draw);
