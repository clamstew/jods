import { StrictMode, useEffect, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";

const kinds = ["Train", "Meals", "Material", "Car"];
const MILE = 60;
const REASON_ABOVE = 500_00;

type Expense = { id: string; kind: string; for: string; amount: string; miles: string };
/** The key of a field is "account", or "<id of the expense>.amount". */
type Texts = Record<string, string>;

const newExpense = (): Expense => ({ id: crypto.randomUUID(), kind: "Train", for: "", amount: "", miles: "" });
const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** Cents, or 0 if the text is no amount. */
const cents = (text: string) => (/^\d+(\.\d{1,2})?$/.test(text.trim()) ? Math.round(Number(text) * 100) : 0);
const miles = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text) : 0);
const isTooMuch = ({ kind, amount }: Expense) => kind === "Meals" && cents(amount) > 40_00;
const worth = (expense: Expense) =>
  expense.kind === "Car" ? miles(expense.miles) * MILE : isTooMuch(expense) ? 0 : cents(expense.amount);

function App() {
  const [name, setName] = useState("");
  const [account, setAccount] = useState("");
  const [reason, setReason] = useState("");
  const [expenses, setExpenses] = useState([newExpense()]);
  /** Fields that were left, or all of them after "Send". */
  const [left, setLeft] = useState<Set<string>>(new Set());
  const [refused, setRefused] = useState<Texts>({});
  const [failure, setFailure] = useState("");
  const [sent, setSent] = useState("");
  const [sending, setSending] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const [focusWrong, setFocusWrong] = useState(0);

  useEffect(() => {
    if (focusWrong) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [focusWrong]);

  const total = expenses.reduce((sum, expense) => sum + worth(expense), 0);
  const needsReason = total > REASON_ABOVE;

  const wrong: Texts = {};
  if (!name.trim()) wrong.name = "Please enter your name";
  if (!/^\d{8,12}$/.test(account.trim())) wrong.account = "Please enter 8 to 12 digits";
  if (needsReason && !reason.trim()) wrong.reason = "Please give a reason";
  for (const expense of expenses) {
    if (!expense.for.trim()) wrong[`${expense.id}.for`] = "Please say what it was for";
    if (expense.kind === "Car") {
      if (!miles(expense.miles)) wrong[`${expense.id}.miles`] = "Please enter the miles";
    } else if (!cents(expense.amount)) wrong[`${expense.id}.amount`] = "Please enter an amount";
    else if (isTooMuch(expense)) wrong[`${expense.id}.amount`] = "Meals are at most $40.00";
  }
  const messageOf = (key: string) => (left.has(key) && wrong[key]) || refused[key];

  /** What every field needs. */
  const field = (key: string, value: string, set: (value: string) => void) => ({
    value,
    "aria-invalid": Boolean(messageOf(key)),
    onChange: (event: { target: { value: string } }) => {
      set(event.target.value);
      setRefused(({ [key]: _, ...others }) => others);
    },
    onBlur: () => setLeft((old) => new Set(old).add(key)),
  });
  const message = (key: string) => messageOf(key) && <strong> {messageOf(key)}</strong>;

  const change = (id: string, values: Partial<Expense>) =>
    setExpenses((old) => old.map((expense) => (expense.id === id ? { ...expense, ...values } : expense)));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    setSent("");
    setFailure("");
    if (Object.keys(wrong).length) {
      setLeft(new Set(Object.keys(wrong)));
      setFocusWrong((n) => n + 1);
      return;
    }
    setRefused({});
    setSending(true);
    const claim = {
      name: name.trim(),
      account: account.trim(),
      expenses: expenses.map((expense) => ({
        kind: expense.kind,
        for: expense.for.trim(),
        ...(expense.kind === "Car" ? { miles: miles(expense.miles) } : { amount: cents(expense.amount) }),
      })),
      ...(needsReason ? { reason: reason.trim() } : {}),
    };
    try {
      const response = await fetch("/api/claims", { method: "POST", body: JSON.stringify(claim) });
      const body = await response.json().catch(() => null);
      if (response.ok) {
        setSent(body.number);
        setExpenses([newExpense()]);
        setReason("");
        setLeft(new Set());
      } else if (body?.errors?.length) {
        const texts: Texts = {};
        for (const { field, expense, text } of body.errors) {
          texts[expense === undefined ? field : `${expenses[expense].id}.${field}`] = text;
        }
        setRefused(texts);
      } else setFailure(body?.error ?? "The claim could not be sent");
    } catch {
      setFailure("The claim could not be sent");
    } finally {
      setSending(false);
    }
  }

  return (
    <form ref={form} onSubmit={submit} noValidate>
      <h1>Expense claim</h1>
      <p>
        <label>Your name <input {...field("name", name, setName)} /></label>
        {message("name")}
      </p>
      <p>
        <label>Account number <input {...field("account", account, setAccount)} /></label>
        {message("account")}
      </p>
      <h2 id="expenses">Expenses</h2>
      <ul aria-labelledby="expenses">
        {expenses.map((expense) => {
          const { id, kind } = expense;
          return (
            <li key={id}>
              <label>
                Kind{" "}
                <select value={kind} onChange={(event) => change(id, { kind: event.target.value })}>
                  {kinds.map((kind) => (
                    <option key={kind}>{kind}</option>
                  ))}
                </select>
              </label>
              <label>What for <input {...field(`${id}.for`, expense.for, (text) => change(id, { for: text }))} /></label>
              {message(`${id}.for`)}
              {kind === "Car" ? (
                <>
                  <label>Miles <input {...field(`${id}.miles`, expense.miles, (text) => change(id, { miles: text }))} /></label>
                  <span> {money(worth(expense))}</span>
                  {message(`${id}.miles`)}
                </>
              ) : (
                <>
                  <label>Amount <input {...field(`${id}.amount`, expense.amount, (text) => change(id, { amount: text }))} /></label>
                  {message(`${id}.amount`)}
                </>
              )}
              <button
                type="button"
                disabled={expenses.length === 1}
                onClick={() => setExpenses((old) => old.filter((other) => other.id !== id))}
              >
                Remove
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={() => setExpenses((old) => [...old, newExpense()])}>
        Add an expense
      </button>
      <p>Total: {money(total)}</p>
      {needsReason && (
        <p>
          <label>Reason <input {...field("reason", reason, setReason)} /></label>
          {message("reason")}
        </p>
      )}
      <button disabled={sending}>Send</button>
      {failure && <p role="alert">{failure}</p>}
      {sent && <p role="status">Claim {sent} was sent</p>}
    </form>
  );
}

createRoot(document.querySelector("#app")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
