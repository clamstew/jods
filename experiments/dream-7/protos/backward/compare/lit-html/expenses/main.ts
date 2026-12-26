import { html, nothing, render } from "lit-html";
import { live } from "lit-html/directives/live.js";
import { repeat } from "lit-html/directives/repeat.js";

const newExpense = () => ({
  id: crypto.randomUUID(),
  kind: "Train",
  for: "",
  amount: "",
  miles: "",
});
type Expense = ReturnType<typeof newExpense>;
type Refusal = { field: string; expense?: number; text: string };

const claim = { name: "", account: "", expenses: [newExpense()], reason: "" };

/** Fields are named `name`, `reason` or `amount-<id of the expense>`. */
const messages = {
  shown: {} as Record<string, boolean>, // wrong when it was left, or at the last "Send"
  refused: {} as Record<string, string>, // texts from the server
};
const sending = { busy: false, error: "", number: "" };

/** In cents. What is wrong counts as 0. */
const amountOf = ({ kind, amount, miles }: Expense) => {
  if (kind === "Car") return /^\d+$/.test(miles.trim()) ? Number(miles) * 60 : 0;
  return /^\d+(\.\d{1,2})?$/.test(amount.trim()) ? Math.round(Number(amount) * 100) : 0;
};
const isTooMuch = (expense: Expense) => expense.kind === "Meals" && amountOf(expense) > 4000;
const total = () =>
  claim.expenses.reduce((sum, one) => sum + (isTooMuch(one) ? 0 : amountOf(one)), 0);
const needsReason = () => total() > 50_000;
const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** The message for each field that is wrong now, in the order of the page. */
function problems() {
  const found: Record<string, string> = {};
  if (!claim.name.trim()) found.name = "Please enter your name";
  if (!/^\d{8,12}$/.test(claim.account.trim())) found.account = "Please enter 8 to 12 digits";
  for (const expense of claim.expenses) {
    const { id, kind } = expense;
    if (!expense.for.trim()) found[`for-${id}`] = "Please say what it was for";
    if (isTooMuch(expense)) found[`amount-${id}`] = "Meals are at most $40.00";
    if (amountOf(expense)) continue;
    if (kind === "Car") found[`miles-${id}`] = "Please enter the miles";
    else found[`amount-${id}`] = "Please enter an amount";
  }
  if (needsReason() && !claim.reason.trim()) found.reason = "Please give a reason";
  return found;
}

const messageOf = (field: string) =>
  messages.refused[field] ?? (messages.shown[field] && problems()[field]);

function changed(field: string) {
  delete messages.refused[field];
  if (!problems()[field]) delete messages.shown[field];
  update();
}

function leave(field: string) {
  if (problems()[field]) messages.shown[field] = true;
  update();
}

async function send(event: SubmitEvent) {
  event.preventDefault();
  if (sending.busy) return;
  const wrong = Object.keys(problems());
  messages.refused = {};
  messages.shown = Object.fromEntries(wrong.map((field) => [field, true]));
  Object.assign(sending, { busy: !wrong.length, error: "", number: "" });
  update();
  if (wrong.length) {
    document.querySelector<HTMLElement>(`#${wrong[0]}`)!.focus();
    return;
  }

  const { expenses } = claim;
  const ids = expenses.map(({ id }) => id);
  const response = await fetch("/api/claims", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: claim.name.trim(),
      account: claim.account.trim(),
      expenses: expenses.map((expense) => ({
        kind: expense.kind,
        for: expense.for.trim(),
        ...(expense.kind === "Car"
          ? { miles: Number(expense.miles) }
          : { amount: amountOf(expense) }),
      })),
      reason: needsReason() ? claim.reason.trim() : undefined,
    }),
  }).catch(() => null);
  const body = await response?.json().catch(() => null);
  sending.busy = false;
  const refusals: Refusal[] = body?.errors ?? [];
  if (response?.ok) {
    sending.number = body.number;
    Object.assign(claim, { expenses: [newExpense()], reason: "" });
  } else if (refusals.length) {
    for (const { field, expense, text } of refusals)
      messages.refused[expense === undefined ? field : `${field}-${ids[expense]}`] = text;
  } else sending.error = body?.error ?? "The claim could not be sent";
  update();
}

const value = (event: Event) => (event.target as HTMLInputElement).value;

const message = (field: string) =>
  html`<strong id=${`${field}-message`}>${messageOf(field) || nothing}</strong>`;

const field = (id: string, label: string, text: string, write: (text: string) => void) => html`
  <p>
    <label for=${id}>${label}</label>
    <input
      id=${id}
      aria-describedby=${`${id}-message`}
      aria-invalid=${!!messageOf(id)}
      .value=${live(text)}
      @input=${(event: Event) => {
        write(value(event));
        changed(id);
      }}
      @blur=${() => leave(id)}
    />
    ${message(id)}
  </p>
`;

const expenseRow = (expense: Expense) => {
  const { id } = expense;
  return html`
    <li>
      <label for=${`kind-${id}`}>Kind</label>
      <select
        id=${`kind-${id}`}
        aria-describedby=${`kind-${id}-message`}
        .value=${live(expense.kind)}
        @input=${(event: Event) => {
          expense.kind = value(event);
          changed(`kind-${id}`);
        }}
      >
        <option>Train</option>
        <option>Meals</option>
        <option>Material</option>
        <option>Car</option>
      </select>
      ${message(`kind-${id}`)}
      ${field(`for-${id}`, "What for", expense.for, (text) => (expense.for = text))}
      ${
        expense.kind === "Car"
          ? html`
              ${field(`miles-${id}`, "Miles", expense.miles, (text) => (expense.miles = text))}
              <span>${money(amountOf(expense))}</span>
            `
          : field(`amount-${id}`, "Amount", expense.amount, (text) => (expense.amount = text))
      }
      <button
        type="button"
        ?disabled=${claim.expenses.length === 1}
        @click=${() => {
          claim.expenses = claim.expenses.filter((other) => other !== expense);
          update();
        }}
      >
        Remove
      </button>
    </li>
  `;
};

const page = () => html`
  <h1>Expense claim</h1>
  <form @submit=${send}>
    ${field("name", "Your name", claim.name, (text) => (claim.name = text))}
    ${field("account", "Account number", claim.account, (text) => (claim.account = text))}
    <h2 id="expenses">Expenses</h2>
    <ul aria-labelledby="expenses">
      ${repeat(claim.expenses, (expense) => expense.id, expenseRow)}
    </ul>
    <button
      type="button"
      @click=${() => {
        claim.expenses.push(newExpense());
        update();
      }}
    >
      Add an expense
    </button>
    <p>Total: ${money(total())}</p>
    ${
      needsReason()
        ? field("reason", "Reason", claim.reason, (text) => (claim.reason = text))
        : nothing
    }
    <button ?disabled=${sending.busy}>Send</button>
    ${sending.error ? html`<p role="alert">${sending.error}</p>` : nothing}
    ${sending.number ? html`<p role="status">Claim ${sending.number} was sent</p>` : nothing}
  </form>
`;

function update() {
  render(page(), document.querySelector<HTMLElement>("#app")!);
}
update();
