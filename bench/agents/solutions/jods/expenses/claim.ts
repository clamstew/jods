import { store } from "jods";

export type Expense = {
  id: number;
  kind: string;
  for: string;
  amount: string;
  miles: string;
};
type Field = "name" | "account" | "reason" | "for" | "amount" | "miles";
/** A field of the claim, or of one of its expenses. */
export type Place = `${Field}` | `${Field} ${number}`;

let lastId = 0;
const newExpense = (): Expense => ({ id: ++lastId, kind: "Train", for: "", amount: "", miles: "" });

export const claim = store({ name: "", account: "", reason: "", expenses: [newExpense()] });
export const page = store({
  left: {} as Record<string, boolean>, // the fields that the person has left
  refused: {} as Record<string, string>, // what the server has said about a field
  sending: false,
  error: "",
  number: "",
});

export const addExpense = () => claim.expenses.push(newExpense());
export const removeExpense = (id: number) =>
  (claim.expenses = claim.expenses.filter((expense) => expense.id !== id));

const amount = (text: string) => (/^\s*\d+(\.\d\d?)?\s*$/.test(text) ? Math.round(Number(text) * 100) : 0);
const miles = (text: string) => (/^\s*\d+\s*$/.test(text) ? Number(text) : 0);

/** What an expense adds to the total, in cents. */
export function cents(expense: Expense) {
  if (expense.kind === "Car") return miles(expense.miles) * 60;
  const value = amount(expense.amount);
  return expense.kind === "Meals" && value > 4000 ? 0 : value;
}
export const total = () => claim.expenses.reduce((sum, expense) => sum + cents(expense), 0);
export const needsReason = () => total() > 50000;

/** What is wrong with each field now, from the top of the form to its end. */
function check() {
  const wrong: Partial<Record<Place, string>> = {};
  if (!claim.name.trim()) wrong.name = "Please enter your name";
  if (!/^\s*\d{8,12}\s*$/.test(claim.account)) wrong.account = "Please enter 8 to 12 digits";
  for (const expense of claim.expenses) {
    const { id, kind } = expense;
    if (!expense.for.trim()) wrong[`for ${id}`] = "Please say what it was for";
    if (kind === "Car") {
      if (!cents(expense)) wrong[`miles ${id}`] = "Please enter the miles";
    } else if (!amount(expense.amount)) wrong[`amount ${id}`] = "Please enter an amount";
    else if (!cents(expense)) wrong[`amount ${id}`] = "Meals are at most $40.00";
  }
  if (needsReason() && !claim.reason.trim()) wrong.reason = "Please give a reason";
  return wrong;
}

export const message = (place: Place) => (page.left[place] && check()[place]) || page.refused[place];

/** Sends the claim, or returns the first field that is wrong. */
export async function send(): Promise<Place | undefined> {
  if (page.sending) return;
  page.error = page.number = "";
  const wrong = Object.keys(check()) as Place[];
  for (const place of wrong) page.left[place] = true;
  if (wrong.length) return wrong[0];

  page.refused = {};
  page.sending = true;
  const ids = claim.expenses.map(({ id }) => id);
  const response = await fetch("/api/claims", {
    method: "POST",
    body: JSON.stringify({
      name: claim.name.trim(),
      account: claim.account.trim(),
      reason: needsReason() ? claim.reason.trim() : undefined,
      expenses: claim.expenses.map((expense) => {
        const { kind } = expense;
        const what = { kind, for: expense.for.trim() };
        return kind === "Car" ? { ...what, miles: miles(expense.miles) } : { ...what, amount: cents(expense) };
      }),
    }),
  }).catch(() => null);
  const body = await response?.json().catch(() => null);
  page.sending = false;

  if (response?.ok) {
    page.number = body.number;
    page.left = {};
    claim.expenses = [newExpense()];
    claim.reason = "";
  } else if (body?.errors?.length) {
    for (const { field, expense, text } of body.errors) {
      page.refused[expense === undefined ? field : `${field} ${ids[expense]}`] = text;
    }
  } else page.error = body?.error ?? "The claim could not be sent";
}
