import { form, FormError, type Check } from "jods/form";
import { bind, html, mount, store } from "jods/web";

type Expense = { id: number; kind: string; for: string; amount: string; miles: string };

let lastId = 0;
function newExpense(): Expense {
  return { id: ++lastId, kind: "Train", for: "", amount: "", miles: "" };
}

const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()],
  sent: "", // "Claim E-17 was sent"
  notice: "", // a text from the server that belongs to no field, or why the claim was not sent
});

const MAX_MEALS = 4000; // cents

/** Dollars written as "12", "12.5" or "12.50", in cents. Null if wrong, missing or not more than 0. */
function parseCents(text: string): number | null {
  const t = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

/** The amount of an expense in cents, or null if it is wrong. Meals are at most $40.00. */
function amountCents(e: Expense): number | null {
  const cents = parseCents(e.amount);
  if (cents === null) return null;
  if (e.kind === "Meals" && cents > MAX_MEALS) return null;
  return cents;
}

/** The miles of a car expense: a whole number, more than 0. Null if wrong or missing. */
function milesOf(e: Expense): number | null {
  const t = e.miles.trim();
  if (!/^\d+$/.test(t)) return null;
  const miles = Number(t);
  return Number.isSafeInteger(miles) && miles > 0 ? miles : null;
}

/** What the expense counts in the total, in cents. A wrong or missing amount or miles counts as 0. */
function worth(e: Expense): number {
  if (e.kind === "Car") return (milesOf(e) ?? 0) * 60; // a mile is $0.60
  return amountCents(e) ?? 0;
}

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const totalCents = () => claim.expenses.reduce((sum, e) => sum + worth(e), 0);
const needsReason = () => totalCents() > 50000; // more than $500.00

function amountMessage(e: Expense): string {
  const cents = parseCents(e.amount);
  return e.kind === "Meals" && cents !== null && cents > MAX_MEALS
    ? "Meals are at most $40.00"
    : "Please enter an amount";
}

const check = (): Check[] => {
  const rows: Check[] = [
    [claim, "name", !claim.name.trim() && "Please enter your name"],
    [claim, "account", !/^\d{8,12}$/.test(claim.account.trim()) && "Please enter 8 to 12 digits"],
  ];
  for (const e of claim.expenses) {
    rows.push([e, "for", !e.for.trim() && "Please say what it was for"]);
    if (e.kind === "Car") {
      rows.push([e, "miles", milesOf(e) === null && "Please enter the miles"]);
    } else {
      rows.push([e, "amount", amountCents(e) === null && amountMessage(e)]);
    }
  }
  rows.push([claim, "reason", needsReason() && !claim.reason.trim() && "Please give a reason"]);
  return rows;
};

/** The form field a server error belongs to, or null if it is not one that is shown. */
function targetOf(field: unknown, index: unknown, sent: Expense[]): [object, string] | null {
  if (field === "name" || field === "account" || field === "reason") return [claim, field];
  const e = typeof index === "number" ? sent[index] : undefined;
  if (!e) return null;
  if (field === "for") return [e, field];
  if (field === "amount" && e.kind !== "Car") return [e, field];
  if (field === "miles" && e.kind === "Car") return [e, field];
  return null;
}

const claimForm = form({
  check,
  send: async () => {
    claim.notice = "";
    claim.sent = "";
    const sent = claim.expenses.slice(); // the expenses as they are now, for the server's places
    const body: Record<string, unknown> = {
      name: claim.name.trim(),
      account: claim.account.trim(),
      expenses: sent.map((e) =>
        e.kind === "Car"
          ? { kind: e.kind, for: e.for.trim(), miles: milesOf(e) }
          : { kind: e.kind, for: e.for.trim(), amount: amountCents(e) }
      ),
    };
    if (needsReason()) body.reason = claim.reason.trim();

    let answer: Response;
    try {
      answer = await fetch("/api/claims", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch {
      claim.notice = "The claim could not be sent";
      throw new FormError("");
    }
    const data: any = await answer.json().catch(() => null);

    if (answer.ok) {
      const number = typeof data?.number === "string" ? data.number : "";
      claim.sent = number ? `Claim ${number} was sent` : "The claim was sent";
      claim.reason = "";
      claim.expenses.splice(0, claim.expenses.length, newExpense());
      return;
    }

    const fields: Check[] = [];
    const texts: string[] = [];
    const errors: any[] = Array.isArray(data?.errors) ? data.errors : [];
    for (const err of errors) {
      const text = typeof err?.text === "string" ? err.text : "";
      const target = targetOf(err?.field, err?.expense, sent);
      if (target) fields.push([target[0], target[1], text]);
      else texts.push(text);
    }
    if (typeof data?.error === "string") texts.push(data.error);
    const notice = texts.filter(Boolean).join(" ");
    claim.notice = notice || (fields.length ? "" : "The claim could not be sent");
    throw new FormError("", fields);
  },
});

function addExpense() {
  claim.expenses.push(newExpense());
}

function removeExpense(e: Expense) {
  const i = claim.expenses.indexOf(e);
  if (i >= 0 && claim.expenses.length > 1) claim.expenses.splice(i, 1);
}

const row = (e: Expense) => html`
  <li key=${e.id}>
    <label for=${`kind-${e.id}`}>Kind</label>
    <select id=${`kind-${e.id}`} value=${bind(e, "kind")}>
      <option>Train</option>
      <option>Meals</option>
      <option>Material</option>
      <option>Car</option>
    </select>
    <label for=${`for-${e.id}`}>What for</label>
    <input id=${`for-${e.id}`} value=${claimForm.bind(e, "for")} />
    ${claimForm.message(e, "for")}
    ${e.kind === "Car"
      ? html`<label for=${`miles-${e.id}`}>Miles</label>
          <input id=${`miles-${e.id}`} type="text" inputmode="numeric" value=${claimForm.bind(e, "miles")} />
          ${claimForm.message(e, "miles")}
          <span>${dollars(worth(e))}</span>`
      : html`<label for=${`amount-${e.id}`}>Amount</label>
          <input id=${`amount-${e.id}`} type="text" inputmode="decimal" value=${claimForm.bind(e, "amount")} />
          ${claimForm.message(e, "amount")}`}
    <button type="button" ?disabled=${claim.expenses.length === 1} @click=${() => removeExpense(e)}>Remove</button>
  </li>
`;

mount("#app", () => html`
  <h1>Expense claim</h1>
  <form @submit=${claimForm.send}>
    <p>
      <label for="name">Your name</label>
      <input id="name" value=${claimForm.bind(claim, "name")} />
      ${claimForm.message(claim, "name")}
    </p>
    <p>
      <label for="account">Account number</label>
      <input id="account" inputmode="numeric" value=${claimForm.bind(claim, "account")} />
      ${claimForm.message(claim, "account")}
    </p>
    <ul aria-label="Expenses">${claim.expenses.map(row)}</ul>
    <p><button type="button" @click=${addExpense}>Add an expense</button></p>
    <p>Total: ${dollars(totalCents())}</p>
    ${needsReason()
      ? html`<p>
          <label for="reason">Reason</label>
          <input id="reason" value=${claimForm.bind(claim, "reason")} />
          ${claimForm.message(claim, "reason")}
        </p>`
      : null}
    <p>
      <button ?disabled=${claimForm.busy}>Send</button>
      ${claim.notice}
    </p>
    <p role="status">${claim.sent}</p>
  </form>
`);
