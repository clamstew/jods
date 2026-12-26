import { type Check, form, FormError } from "jods/form";
import { bind, html, mount, store } from "jods/web";

const newExpense = () => ({ id: crypto.randomUUID(), kind: "Train", for: "", amount: "", miles: "" });
type Expense = ReturnType<typeof newExpense>;

const claim = store({ name: "", account: "", reason: "", expenses: [newExpense()] });

const isCar = (expense: Expense) => expense.kind === "Car";

function amountOf({ amount }: Expense) {
  return /^\d+(\.\d{1,2})?$/.test(amount.trim()) ? Math.round(Number(amount) * 100) : 0;
}
const tooMuch = (expense: Expense) => expense.kind === "Meals" && amountOf(expense) > 4000;
const milesOf = ({ miles }: Expense) => (/^\d+$/.test(miles.trim()) ? Number(miles) : 0);
const worth = (expense: Expense) =>
  isCar(expense) ? milesOf(expense) * 60 : tooMuch(expense) ? 0 : amountOf(expense);
const total = () => claim.expenses.reduce((sum, expense) => sum + worth(expense), 0);
const needsReason = () => total() > 50000;
const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const sending = form({
  check: () => [
    [claim, "name", !claim.name.trim() && "Please enter your name"],
    [claim, "account", !/^\d{8,12}$/.test(claim.account.trim()) && "Please enter 8 to 12 digits"],
    ...claim.expenses.flatMap((expense): Check[] => [
      [expense, "for", !expense.for.trim() && "Please say what it was for"],
      [expense, "miles", isCar(expense) && !milesOf(expense) && "Please enter the miles"],
      [expense, "amount", !isCar(expense) && !amountOf(expense) && "Please enter an amount"],
      [expense, "amount", tooMuch(expense) && "Meals are at most $40.00"],
    ]),
    [claim, "reason", needsReason() && !claim.reason.trim() && "Please give a reason"],
  ],
  async send() {
    const sent = [...claim.expenses];
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: claim.name.trim(),
        account: claim.account.trim(),
        expenses: sent.map((expense) => ({
          kind: expense.kind,
          for: expense.for.trim(),
          ...(isCar(expense) ? { miles: milesOf(expense) } : { amount: amountOf(expense) }),
        })),
        ...(needsReason() && { reason: claim.reason.trim() }),
      }),
    }).catch(() => null);
    const body = await response?.json().catch(() => null);
    if (!response?.ok) {
      const errors: { field: string; expense?: number; text: string }[] = body?.errors ?? [];
      throw new FormError(
        body?.error || "The claim could not be sent",
        errors.map(({ field, expense, text }) => [expense == null ? claim : sent[expense], field, text])
      );
    }
    Object.assign(claim, { reason: "", expenses: [newExpense()] });
    return body.number as string;
  },
});

const field = <T extends object>(label: string, data: T, key: keyof T & string) => html`
  <div>
    <label>${label} <input value=${sending.bind(data, key)} /></label>
    <span role="alert">${sending.message(data, key)}</span>
  </div>
`;

const row = (expense: Expense) => html`
  <li key=${expense.id}>
    <label>
      Kind
      <select value=${bind(expense, "kind")}>
        ${["Train", "Meals", "Material", "Car"].map((kind) => html`<option>${kind}</option>`)}
      </select>
    </label>
    ${field("What for", expense, "for")}
    ${isCar(expense)
      ? html`${field("Miles", expense, "miles")} <span>${money(worth(expense))}</span>`
      : field("Amount", expense, "amount")}
    <button
      type="button"
      ?disabled=${claim.expenses.length === 1}
      @click=${() => claim.expenses.splice(claim.expenses.indexOf(expense), 1)}
    >
      Remove
    </button>
  </li>
`;

mount(
  "#app",
  () => html`
    <h1>Expense claim</h1>
    <form @submit=${sending.send}>
      ${field("Your name", claim, "name")} ${field("Account number", claim, "account")}
      <ul aria-label="Expenses">
        ${claim.expenses.map(row)}
      </ul>
      <button type="button" @click=${() => claim.expenses.push(newExpense())}>Add an expense</button>
      <p>Total: ${money(total())}</p>
      ${needsReason() && field("Reason", claim, "reason")}
      <button ?disabled=${sending.busy}>Send</button>
      ${sending.problem && html`<p role="alert">${sending.problem}</p>`}
      ${sending.result && html`<p>Claim ${sending.result} was sent</p>`}
    </form>
  `
);
