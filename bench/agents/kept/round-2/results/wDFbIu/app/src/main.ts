import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type TopField = "name" | "account" | "reason";
type ExpField = "for" | "amount" | "miles";

type Expense = {
  id: number;
  kind: Kind;
  for: string;
  amount: string;
  miles: string;
  // A message of a field shows only after the field was left wrong (or Send was pressed).
  shown: { for: boolean; amount: boolean; miles: boolean };
  // Texts from the server, kept until the field changes or the claim is sent again.
  errors: { kind: string; for: string; amount: string; miles: string };
};

const MEALS_LIMIT = 4000; // cents
const REASON_LIMIT = 50000; // cents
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
    errors: { kind: "", for: "", amount: "", miles: "" },
  };
}

const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()] as Expense[],
  shown: { name: false, account: false, reason: false },
  errors: { name: "", account: "", reason: "" },
  general: "",
  sent: "",
  sending: false,
});

function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

// "12", "12.5" and "12.50" become cents. Anything else, and 0, gives null.
function parseCents(text: string): number | null {
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number(((m[2] ?? "") + "00").slice(0, 2));
  return cents > 0 ? cents : null;
}

// A whole number above 0, or null.
function parseMiles(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,9}$/.test(t)) return null;
  const miles = Number(t);
  return miles > 0 ? miles : null;
}

// The message for a wrong field, or "" when it is right.
function topError(field: TopField): string {
  const value = claim[field].trim();
  if (field === "name") return value ? "" : "Please enter your name";
  if (field === "account") return /^\d{8,12}$/.test(value) ? "" : "Please enter 8 to 12 digits";
  return totalCents() > REASON_LIMIT && !value ? "Please give a reason" : "";
}

function expError(e: Expense, field: ExpField): string {
  if (field === "for") return e.for.trim() ? "" : "Please say what it was for";
  if (field === "miles") return parseMiles(e.miles) === null ? "Please enter the miles" : "";
  const cents = parseCents(e.amount);
  if (cents === null) return "Please enter an amount";
  return e.kind === "Meals" && cents > MEALS_LIMIT ? "Meals are at most $40.00" : "";
}

// What an expense counts for the total. A wrong amount or miles counts as 0.
function expenseCents(e: Expense): number {
  if (e.kind === "Car") return (parseMiles(e.miles) ?? 0) * MILE_CENTS;
  return expError(e, "amount") ? 0 : (parseCents(e.amount) ?? 0);
}

function totalCents(): number {
  return claim.expenses.reduce((sum, e) => sum + expenseCents(e), 0);
}

// Keeps a message only while its field is still wrong.
function tidy(): void {
  claim.shown.name = claim.shown.name && topError("name") !== "";
  claim.shown.account = claim.shown.account && topError("account") !== "";
  claim.shown.reason = claim.shown.reason && topError("reason") !== "";
  for (const e of claim.expenses) {
    e.shown.for = e.shown.for && expError(e, "for") !== "";
    e.shown.amount = e.shown.amount && expError(e, "amount") !== "";
    e.shown.miles = e.shown.miles && expError(e, "miles") !== "";
  }
}

function topMsg(field: TopField): string {
  return claim.errors[field] || (claim.shown[field] ? topError(field) : "");
}

function expMsg(e: Expense, field: ExpField): string {
  return e.errors[field] || (e.shown[field] ? expError(e, field) : "");
}

function setTop(field: TopField, value: string): void {
  claim[field] = value;
  claim.errors[field] = "";
  tidy();
}

function blurTop(field: TopField): void {
  claim.shown[field] = topError(field) !== "";
}

function setExp(e: Expense, field: ExpField, value: string): void {
  e[field] = value;
  e.errors[field] = "";
  tidy();
}

function blurExp(e: Expense, field: ExpField): void {
  e.shown[field] = expError(e, field) !== "";
}

// Shows the message of every wrong field. Returns the id of the first one, in page order.
function checkAll(): string | undefined {
  const wrong: string[] = [];
  if (topError("name")) {
    claim.shown.name = true;
    wrong.push("name");
  }
  if (topError("account")) {
    claim.shown.account = true;
    wrong.push("account");
  }
  for (const e of claim.expenses) {
    const fields: ExpField[] = e.kind === "Car" ? ["for", "miles"] : ["for", "amount"];
    for (const field of fields) {
      if (expError(e, field)) {
        e.shown[field] = true;
        wrong.push(`${field}-${e.id}`);
      }
    }
  }
  if (topError("reason")) {
    claim.shown.reason = true;
    wrong.push("reason");
  }
  return wrong[0];
}

function finish(number: string): void {
  claim.sent = `Claim ${number} was sent`;
  claim.reason = "";
  claim.expenses = [newExpense()];
  claim.shown.name = false;
  claim.shown.account = false;
  claim.shown.reason = false;
}

// Puts the server's texts at their fields, or near Send.
// sentIds are the expense ids in the order they were sent, so "expense" finds the right one.
function refuse(data: any, sentIds: number[]): void {
  const list: any[] = Array.isArray(data?.errors) ? data.errors : [];
  const texts: string[] = [];
  let named = false;
  for (const err of list) {
    const text = typeof err?.text === "string" ? err.text.trim() : "";
    if (!text) continue;
    const field: string = typeof err?.field === "string" ? err.field : "";
    if (field === "name" || field === "account" || (field === "reason" && totalCents() > REASON_LIMIT)) {
      claim.errors[field] = text;
      named = true;
      continue;
    }
    const index = typeof err?.expense === "number" ? err.expense : -1;
    const e = claim.expenses.find((x) => x.id === sentIds[index]);
    if (e && (field === "kind" || field === "for" || field === "amount" || field === "miles")) {
      e.errors[field] = text;
      named = true;
      continue;
    }
    texts.push(text);
  }
  if (!list.length && typeof data?.error === "string" && data.error.trim()) {
    texts.push(data.error.trim());
  }
  if (texts.length) claim.general = texts.join(" ");
  else if (!named) claim.general = "The claim could not be sent";
}

async function send(): Promise<void> {
  if (claim.sending) return;
  const first = checkAll();
  if (first) {
    queueMicrotask(() => document.getElementById(first)?.focus());
    return;
  }

  // A new try: the server's texts from the last one are gone.
  claim.general = "";
  claim.sent = "";
  claim.errors.name = "";
  claim.errors.account = "";
  claim.errors.reason = "";
  for (const e of claim.expenses) {
    e.errors.kind = "";
    e.errors.for = "";
    e.errors.amount = "";
    e.errors.miles = "";
  }

  const sentIds = claim.expenses.map((e) => e.id);
  const over = totalCents() > REASON_LIMIT;
  const body = {
    name: claim.name.trim(),
    account: claim.account.trim(),
    expenses: claim.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: parseMiles(e.miles) ?? 0 }
        : { kind: e.kind, for: e.for.trim(), amount: parseCents(e.amount) ?? 0 }
    ),
    ...(over ? { reason: claim.reason.trim() } : {}),
  };

  claim.sending = true;
  try {
    const res = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && typeof data?.number === "string") finish(data.number);
    else refuse(data, sentIds);
  } catch {
    refuse(null, sentIds);
  } finally {
    claim.sending = false;
  }
}

function fieldMsg(text: string) {
  return text ? html`<p class="error" role="alert">${text}</p>` : null;
}

class ClaimForm extends JodsElement {
  render() {
    return html`
      <h1>Expense claim</h1>
      <form @submit=${(ev) => { ev.preventDefault(); send(); }}>
        <fieldset ?disabled=${claim.sending}>
          <div class="field">
            <label for="name">Your name</label>
            <input id="name" .value=${claim.name}
              @input=${(ev) => setTop("name", ev.target.value)} @blur=${() => blurTop("name")} />
            ${fieldMsg(topMsg("name"))}
          </div>
          <div class="field">
            <label for="account">Account number</label>
            <input id="account" inputmode="numeric" .value=${claim.account}
              @input=${(ev) => setTop("account", ev.target.value)} @blur=${() => blurTop("account")} />
            ${fieldMsg(topMsg("account"))}
          </div>

          <ul aria-label="Expenses">
            ${claim.expenses.map((e) => html`<li key=${e.id}>
              <div class="field">
                <label for=${"kind-" + e.id}>Kind</label>
                <select id=${"kind-" + e.id} .value=${e.kind}
                  @change=${(ev) => { e.kind = ev.target.value; e.errors.kind = ""; tidy(); }}>
                  <option>Train</option>
                  <option>Meals</option>
                  <option>Material</option>
                  <option>Car</option>
                </select>
                ${fieldMsg(e.errors.kind)}
              </div>
              <div class="field">
                <label for=${"for-" + e.id}>What for</label>
                <input id=${"for-" + e.id} .value=${e.for}
                  @input=${(ev) => setExp(e, "for", ev.target.value)} @blur=${() => blurExp(e, "for")} />
                ${fieldMsg(expMsg(e, "for"))}
              </div>
              ${e.kind === "Car"
                ? html`<div class="field">
                    <label for=${"miles-" + e.id}>Miles</label>
                    <input id=${"miles-" + e.id} inputmode="numeric" .value=${e.miles}
                      @input=${(ev) => setExp(e, "miles", ev.target.value)} @blur=${() => blurExp(e, "miles")} />
                    <span class="worth">${money(expenseCents(e))}</span>
                    ${fieldMsg(expMsg(e, "miles"))}
                    ${fieldMsg(e.errors.amount)}
                  </div>`
                : html`<div class="field">
                    <label for=${"amount-" + e.id}>Amount</label>
                    <input id=${"amount-" + e.id} inputmode="decimal" .value=${e.amount}
                      @input=${(ev) => setExp(e, "amount", ev.target.value)} @blur=${() => blurExp(e, "amount")} />
                    ${fieldMsg(expMsg(e, "amount"))}
                    ${fieldMsg(e.errors.miles)}
                  </div>`}
              <button type="button" ?disabled=${claim.expenses.length === 1}
                @click=${() => { claim.expenses = claim.expenses.filter((x) => x.id !== e.id); }}>Remove</button>
            </li>`)}
          </ul>

          <button type="button" @click=${() => claim.expenses.push(newExpense())}>Add an expense</button>
          <p>Total: ${money(totalCents())}</p>

          ${totalCents() > REASON_LIMIT
            ? html`<div class="field">
                <label for="reason">Reason</label>
                <input id="reason" .value=${claim.reason}
                  @input=${(ev) => setTop("reason", ev.target.value)} @blur=${() => blurTop("reason")} />
                ${fieldMsg(topMsg("reason"))}
              </div>`
            : null}

          <button type="submit" ?disabled=${claim.sending}>Send</button>
          ${fieldMsg(claim.general)}
        </fieldset>
      </form>
      <p role="status">${claim.sent}</p>
    `;
  }
}
ClaimForm.define("claim-form");

document.querySelector("#app")!.innerHTML = "<claim-form></claim-form>";
