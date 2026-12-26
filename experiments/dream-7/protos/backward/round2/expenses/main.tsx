import { action, checks, fetchJson, HttpError, mount, remove, state } from "back";

const newExpense = () => ({
  id: crypto.randomUUID(),
  kind: "Train",
  for: "",
  amount: "",
  miles: "",
});
type Expense = ReturnType<typeof newExpense>;
type Refusal = { field: string; expense?: number; text: string };

const claim = state({ name: "", account: "", expenses: [newExpense()], reason: "" });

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

/** What is wrong now. Fields are named `name`, `reason` or `amount-<id of the expense>`. */
const messages = checks(() => {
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
});

const sending = action(async () => {
  messages.refused = {};
  if (!messages.areRight()) return;

  const { expenses } = claim;
  const ids = expenses.map(({ id }) => id);
  try {
    const { number } = await fetchJson<{ number: string }>("/api/claims", {
      method: "POST",
      body: {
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
      },
    });
    Object.assign(claim, { expenses: [newExpense()], reason: "" });
    return number;
  } catch (error) {
    const refusals: Refusal[] = (error instanceof HttpError && error.body?.errors) || [];
    for (const { field, expense, text } of refusals)
      messages.refused[expense === undefined ? field : `${field}-${ids[expense]}`] = text;
    throw error;
  }
});

type FieldProps = { name: string; label: string; bind: () => string };

const Field = ({ name, label, bind }: FieldProps) => (
  <p>
    <label for={name}>{label}</label>
    <input
      id={name}
      name={name}
      aria-describedby={`${name}-message`}
      aria-invalid={!!messages.of(name)}
      bind={bind}
    />
    <strong id={`${name}-message`}>{messages.of(name)}</strong>
  </p>
);

const ExpenseRow = ({ expense }: { expense: Expense }) => {
  const { id } = expense;
  return (
    <li>
      <label for={`kind-${id}`}>Kind</label>
      <select id={`kind-${id}`} name={`kind-${id}`} bind={() => expense.kind}>
        <option>Train</option>
        <option>Meals</option>
        <option>Material</option>
        <option>Car</option>
      </select>
      <strong>{messages.of(`kind-${id}`)}</strong>
      <Field name={`for-${id}`} label="What for" bind={() => expense.for} />
      {expense.kind === "Car" ? (
        <>
          <Field name={`miles-${id}`} label="Miles" bind={() => expense.miles} />
          <span>{money(amountOf(expense))}</span>
        </>
      ) : (
        <Field name={`amount-${id}`} label="Amount" bind={() => expense.amount} />
      )}
      <button
        type="button"
        disabled={claim.expenses.length === 1}
        onClick={() => remove(claim.expenses, expense)}
      >
        Remove
      </button>
    </li>
  );
};

mount("#app", () => (
  <>
    <h1>Expense claim</h1>
    <form onSubmit={sending.run} onInput={messages.typed} onFocusout={messages.left}>
      <Field name="name" label="Your name" bind={() => claim.name} />
      <Field name="account" label="Account number" bind={() => claim.account} />
      <h2 id="expenses">Expenses</h2>
      <ul aria-labelledby="expenses">
        {claim.expenses.map((expense) => (
          <ExpenseRow key={expense.id} expense={expense} />
        ))}
      </ul>
      <button type="button" onClick={() => claim.expenses.push(newExpense())}>
        Add an expense
      </button>
      <p>Total: {money(total())}</p>
      {needsReason() && <Field name="reason" label="Reason" bind={() => claim.reason} />}
      <button disabled={sending.busy}>Send</button>
      {sending.error && !sending.error.body?.errors?.length && (
        <p role="alert">{sending.error.body?.error ?? "The claim could not be sent"}</p>
      )}
      {sending.data && <p role="status">Claim {sending.data} was sent</p>}
    </form>
  </>
));
