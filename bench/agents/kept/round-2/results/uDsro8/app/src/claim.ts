import { computed, store } from "jods";

export type Kind = "Train" | "Meals" | "Material" | "Car";
export type ExpenseField = "kind" | "for" | "amount" | "miles";
export type ClaimField = "name" | "account" | "reason";

export type Expense = {
  id: number;
  kind: Kind;
  for: string;
  amount: string;
  miles: string;
  touched: { for: boolean; amount: boolean; miles: boolean };
  server: { kind: string; for: string; amount: string; miles: string };
};

let nextId = 1;

const MEALS_LIMIT = 4000; // cents
const MILE_CENTS = 60; // $0.60 a mile
const REASON_ABOVE = 50000; // cents: a reason is needed above $500

export function newExpense(): Expense {
  return {
    id: nextId++,
    kind: "Train",
    for: "",
    amount: "",
    miles: "",
    touched: { for: false, amount: false, miles: false },
    server: { kind: "", for: "", amount: "", miles: "" },
  };
}

// Amount as cents, or null if it is not a valid amount. Up to 9 digits before the point.
export function parseCents(text: string): number | null {
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number(((m[2] ?? "") + "00").slice(0, 2));
  return cents > 0 ? cents : null;
}

// Whole number of miles, or null if it is not one.
export function parseMiles(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,9}$/.test(t)) return null;
  const miles = Number(t);
  return miles > 0 ? miles : null;
}

// What an expense counts for the total. A wrong or missing amount counts as 0.
export function expenseCents(e: Expense): number {
  if (e.kind === "Car") {
    const miles = parseMiles(e.miles);
    return miles === null ? 0 : miles * MILE_CENTS;
  }
  const cents = parseCents(e.amount);
  if (cents === null || (e.kind === "Meals" && cents > MEALS_LIMIT)) return 0;
  return cents;
}

export const money = (cents: number) =>
  `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;

export const form = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()] as Expense[],
  touched: { name: false, account: false, reason: false },
  server: { name: "", account: "", reason: "" },
  general: [] as string[],
  done: "",
  sending: false,
  total: computed((): number => form.expenses.reduce((sum, e) => sum + expenseCents(e), 0)),
});

export function reasonShown(): boolean {
  return form.total > REASON_ABOVE;
}

// The problem with one expense field, whether or not the user has left it yet. "" if none.
export function expenseProblem(e: Expense, field: "for" | "amount" | "miles"): string {
  if (field === "for") return e.for.trim() ? "" : "Please say what it was for";
  if (field === "amount") {
    if (e.kind === "Car") return "";
    const cents = parseCents(e.amount);
    if (cents === null) return "Please enter an amount";
    if (e.kind === "Meals" && cents > MEALS_LIMIT) return "Meals are at most $40.00";
    return "";
  }
  if (e.kind !== "Car") return "";
  return parseMiles(e.miles) === null ? "Please enter the miles" : "";
}

// The problem with a claim field, whether or not the user has left it yet. "" if none.
export function claimProblem(field: ClaimField): string {
  if (field === "name") return form.name.trim() ? "" : "Please enter your name";
  if (field === "account") return /^\d{8,12}$/.test(form.account.trim()) ? "" : "Please enter 8 to 12 digits";
  return reasonShown() && !form.reason.trim() ? "Please give a reason" : "";
}

// What is shown at a claim field: the server's text, or else the local problem after the field was left.
export function claimMessage(field: ClaimField): string {
  return form.server[field] || (form.touched[field] ? claimProblem(field) : "");
}

// What is shown at an expense field: the server's text, or else the local problem after the field was left.
export function expenseMessage(e: Expense, field: ExpenseField): string {
  if (e.server[field]) return e.server[field];
  if (field === "kind") return "";
  return e.touched[field] ? expenseProblem(e, field) : "";
}

export function touchAll() {
  for (const field of ["name", "account", "reason"] as const) form.touched[field] = true;
  for (const e of form.expenses) {
    e.touched.for = true;
    e.touched.amount = true;
    e.touched.miles = true;
  }
}

// Element ids of all wrong fields, in page order.
export function wrongFieldIds(): string[] {
  const ids: string[] = [];
  if (claimProblem("name")) ids.push("f-name");
  if (claimProblem("account")) ids.push("f-account");
  for (const e of form.expenses) {
    if (expenseProblem(e, "for")) ids.push(`f-${e.id}-for`);
    if (expenseProblem(e, "amount")) ids.push(`f-${e.id}-amount`);
    if (expenseProblem(e, "miles")) ids.push(`f-${e.id}-miles`);
  }
  if (claimProblem("reason")) ids.push("f-reason");
  return ids;
}

export function addExpense() {
  form.expenses.push(newExpense());
}

export function removeExpense(id: number) {
  if (form.expenses.length <= 1) return;
  const index = form.expenses.findIndex((e) => e.id === id);
  if (index >= 0) form.expenses.splice(index, 1);
}

// The body for the server. Only valid claims are turned into one.
export function claimPayload() {
  const expenses = form.expenses.map((e) =>
    e.kind === "Car"
      ? { kind: e.kind, for: e.for.trim(), miles: parseMiles(e.miles)! }
      : { kind: e.kind, for: e.for.trim(), amount: parseCents(e.amount)! },
  );
  return {
    name: form.name.trim(),
    account: form.account.trim(),
    expenses,
    ...(reasonShown() ? { reason: form.reason.trim() } : {}),
  };
}

export function clearServerMessages() {
  form.server = { name: "", account: "", reason: "" };
  for (const e of form.expenses) e.server = { kind: "", for: "", amount: "", miles: "" };
}

// After a sent claim: name and account stay, the rest is as in a new claim.
export function resetForNextClaim() {
  form.expenses = [newExpense()];
  form.reason = "";
  form.touched = { name: false, account: false, reason: false };
  clearServerMessages();
  form.general = [];
}

// Puts the server's texts at their fields. Texts that have no field here go near Send.
export function refuse(data: { errors?: unknown; error?: unknown }, ids: number[]) {
  const general: string[] = [];
  let placed = 0;
  if (Array.isArray(data.errors)) {
    for (const item of data.errors) {
      if (!item || typeof item !== "object") continue;
      const { field, expense, text } = item as { field?: unknown; expense?: unknown; text?: unknown };
      if (typeof text !== "string" || !text) continue;
      if (placeServerText(field, expense, text, ids)) placed++;
      else general.push(text);
    }
  }
  if (placed === 0 && general.length === 0) {
    general.push(typeof data.error === "string" && data.error ? data.error : "The claim could not be sent");
  }
  form.general = general;
}

function placeServerText(field: unknown, expense: unknown, text: string, ids: number[]): boolean {
  if (field === "name" || field === "account") {
    form.server[field] = text;
    return true;
  }
  if (field === "reason") {
    if (!reasonShown()) return false;
    form.server.reason = text;
    return true;
  }
  if (field === "kind" || field === "for" || field === "amount" || field === "miles") {
    if (typeof expense !== "number" || !Number.isInteger(expense)) return false;
    const id: number | undefined = ids[expense];
    const e = form.expenses.find((x) => x.id === id);
    if (!e) return false;
    if (field === "amount" && e.kind === "Car") return false;
    if (field === "miles" && e.kind !== "Car") return false;
    e.server[field] = text;
    return true;
  }
  return false;
}
