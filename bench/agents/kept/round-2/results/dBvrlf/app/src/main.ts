import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type RootField = "name" | "account" | "reason";
type ExpenseField = "kind" | "for" | "amount" | "miles";

type Expense = {
  id: number;
  kind: Kind;
  for: string;
  amount: string;
  miles: string;
  seen: { for: boolean; amount: boolean; miles: boolean };
  serverError: { kind: string; for: string; amount: string; miles: string };
};

type ServerAnswer = {
  number?: string;
  error?: string;
  errors?: { field?: string; expense?: number; text?: string }[];
};

const MILE_CENTS = 60;
const MEALS_LIMIT_CENTS = 4000;
const REASON_ABOVE_CENTS = 50000;
const DEFAULT_ERROR = "The claim could not be sent";
const EXPENSE_FIELDS: ExpenseField[] = ["kind", "for", "amount", "miles"];

let lastId = 0;
function newExpense(): Expense {
  lastId += 1;
  return {
    id: lastId,
    kind: "Train",
    for: "",
    amount: "",
    miles: "",
    seen: { for: false, amount: false, miles: false },
    serverError: { kind: "", for: "", amount: "", miles: "" },
  };
}

const form = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()] as Expense[],
  // Messages of a field show once it was left, or once Send found it wrong.
  seen: { name: false, account: false, reason: false },
  // Messages the server gave; they stay until the field is changed or sent again.
  serverError: { name: "", account: "", reason: "" },
  general: "",
  status: "",
  sending: false,
});

// Amount in cents, or null if the text is not 1 to 2 decimals after a whole number.
function parseCents(text: string): number | null {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}

// Whole number of miles above 0, or null.
function parseMiles(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

function nameError(): string {
  return form.name.trim() ? "" : "Please enter your name";
}

function accountError(): string {
  return /^\d{8,12}$/.test(form.account.trim()) ? "" : "Please enter 8 to 12 digits";
}

function reasonError(): string {
  return form.reason.trim() ? "" : "Please give a reason";
}

function forError(e: Expense): string {
  return e.for.trim() ? "" : "Please say what it was for";
}

function amountError(e: Expense): string {
  const cents = parseCents(e.amount);
  if (cents === null || cents <= 0) return "Please enter an amount";
  if (e.kind === "Meals" && cents > MEALS_LIMIT_CENTS) return "Meals are at most $40.00";
  return "";
}

function milesError(e: Expense): string {
  return parseMiles(e.miles) === null ? "Please enter the miles" : "";
}

// What one expense counts in the total. A wrong or missing value counts as 0.
function expenseCents(e: Expense): number {
  if (e.kind === "Car") return (parseMiles(e.miles) ?? 0) * MILE_CENTS;
  if (amountError(e)) return 0;
  return parseCents(e.amount) ?? 0;
}

function totalCents(): number {
  return form.expenses.reduce((sum, e) => sum + expenseCents(e), 0);
}

function needsReason(): boolean {
  return totalCents() > REASON_ABOVE_CENTS;
}

function shown(error: string, seen: boolean, server: string): string {
  return error && seen ? error : server;
}

function isRootField(field: string): field is RootField {
  return field === "name" || field === "account" || field === "reason";
}

function isExpenseField(field: string): field is ExpenseField {
  return (EXPENSE_FIELDS as string[]).includes(field);
}

function shownFor(e: Expense, field: ExpenseField): boolean {
  if (field === "amount") return e.kind !== "Car";
  if (field === "miles") return e.kind === "Car";
  return true;
}

// Current raw text of a field: a root field without id, an expense field with its id.
function valueOf(field: string, id?: number): string | undefined {
  if (id === undefined) {
    if (field === "name") return form.name;
    if (field === "account") return form.account;
    if (field === "reason") return form.reason;
    return undefined;
  }
  const e = form.expenses.find((x) => x.id === id);
  if (!e) return undefined;
  if (field === "kind") return e.kind;
  if (field === "for") return e.for;
  if (field === "amount") return e.amount;
  if (field === "miles") return e.miles;
  return undefined;
}

const keyOf = (field: string, id?: number) => `${id ?? ""}/${field}`;
const valueOfTarget = (ev: Event) => (ev.target as HTMLInputElement).value;

async function send(ev: Event) {
  ev.preventDefault();
  if (form.sending) return;

  // Every wrong field, in the order of the page. Each marks itself as seen.
  const wrong: { id: string; mark: () => void }[] = [];
  const check = (id: string, error: string, mark: () => void) => {
    if (error) wrong.push({ id, mark });
  };
  check("name", nameError(), () => { form.seen.name = true; });
  check("account", accountError(), () => { form.seen.account = true; });
  for (const e of form.expenses) {
    check(`for-${e.id}`, forError(e), () => { e.seen.for = true; });
    if (e.kind === "Car") {
      check(`miles-${e.id}`, milesError(e), () => { e.seen.miles = true; });
    } else {
      check(`amount-${e.id}`, amountError(e), () => { e.seen.amount = true; });
    }
  }
  if (needsReason()) check("reason", reasonError(), () => { form.seen.reason = true; });

  if (wrong.length > 0) {
    for (const w of wrong) w.mark();
    document.getElementById(wrong[0].id)?.focus();
    return;
  }

  // Valid: clear the old answer and remember what was sent, so a late answer
  // does not put a message on a field that has changed meanwhile.
  form.general = "";
  form.status = "";
  form.serverError.name = "";
  form.serverError.account = "";
  form.serverError.reason = "";
  for (const e of form.expenses) {
    e.serverError.kind = "";
    e.serverError.for = "";
    e.serverError.amount = "";
    e.serverError.miles = "";
  }

  const ids = form.expenses.map((e) => e.id);
  const sent = new Map<string, string | undefined>();
  for (const f of ["name", "account", "reason"]) sent.set(keyOf(f), valueOf(f));
  for (const id of ids) for (const f of EXPENSE_FIELDS) sent.set(keyOf(f, id), valueOf(f, id));
  const unchanged = (field: string, id?: number) => valueOf(field, id) === sent.get(keyOf(field, id));

  const payload = {
    name: form.name.trim(),
    account: form.account.trim(),
    expenses: form.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: parseMiles(e.miles) ?? 0 }
        : { kind: e.kind, for: e.for.trim(), amount: parseCents(e.amount) ?? 0 }
    ),
    ...(needsReason() ? { reason: form.reason.trim() } : {}),
  };

  // Places the server's texts on their fields. Returns what has no place: the texts near Send.
  const refuse = (data: ServerAnswer): string[] => {
    const list = data.errors ?? [];
    const unplaced: string[] = [];
    if (list.length === 0) unplaced.push(data.error || DEFAULT_ERROR);
    for (const err of list) {
      const text = err.text || DEFAULT_ERROR;
      const field = err.field ?? "";
      if (err.expense === undefined) {
        if (!isRootField(field)) {
          unplaced.push(text);
        } else if (!unchanged(field)) {
          // Changed while sending: the message is out of date, so it is dropped.
        } else if (field === "reason" && !needsReason()) {
          unplaced.push(text); // the reason field is not on the page
        } else {
          form.serverError[field] = text;
        }
        continue;
      }
      const id = ids[err.expense];
      if (id === undefined) {
        unplaced.push(text);
        continue;
      }
      const e = form.expenses.find((x) => x.id === id);
      if (!e) continue; // the row was removed meanwhile, and its message with it
      if (isExpenseField(field) && shownFor(e, field)) {
        if (unchanged(field, id)) e.serverError[field] = text;
      } else {
        unplaced.push(text);
      }
    }
    return unplaced;
  };

  form.sending = true;
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await response.json().catch(() => ({}))) as ServerAnswer;
    if (response.ok) {
      form.expenses = [newExpense()];
      form.reason = "";
      form.seen.name = false;
      form.seen.account = false;
      form.seen.reason = false;
      form.serverError.reason = "";
      form.status = data.number ? `Claim ${data.number} was sent` : "The claim was sent";
    } else {
      form.general = refuse(data).join(" ");
    }
  } catch {
    form.general = DEFAULT_ERROR;
  } finally {
    form.sending = false;
  }
}

class ClaimForm extends JodsElement {
  render() {
    const reasonNeeded = needsReason();
    return html`
      <h1>Expense claim</h1>
      <form novalidate @submit=${send}>
        <p>
          <label for="name">Your name</label>
          <input id="name" .value=${form.name}
            @input=${(ev: Event) => { form.name = valueOfTarget(ev); form.serverError.name = ""; }}
            @blur=${() => { form.seen.name = true; }} />
          <span class="error">${shown(nameError(), form.seen.name, form.serverError.name)}</span>
        </p>
        <p>
          <label for="account">Account number</label>
          <input id="account" inputmode="numeric" .value=${form.account}
            @input=${(ev: Event) => { form.account = valueOfTarget(ev); form.serverError.account = ""; }}
            @blur=${() => { form.seen.account = true; }} />
          <span class="error">${shown(accountError(), form.seen.account, form.serverError.account)}</span>
        </p>

        <ul aria-label="Expenses">
          ${form.expenses.map((e) => html`<li key=${e.id}>
            <p>
              <label for=${"kind-" + e.id}>Kind</label>
              <select id=${"kind-" + e.id} .value=${e.kind}
                @change=${(ev: Event) => { e.kind = valueOfTarget(ev) as Kind; e.serverError.kind = ""; }}>
                <option>Train</option>
                <option>Meals</option>
                <option>Material</option>
                <option>Car</option>
              </select>
              <span class="error">${e.serverError.kind}</span>
            </p>
            <p>
              <label for=${"for-" + e.id}>What for</label>
              <input id=${"for-" + e.id} .value=${e.for}
                @input=${(ev: Event) => { e.for = valueOfTarget(ev); e.serverError.for = ""; }}
                @blur=${() => { e.seen.for = true; }} />
              <span class="error">${shown(forError(e), e.seen.for, e.serverError.for)}</span>
            </p>
            ${e.kind === "Car"
              ? html`<p>
                  <label for=${"miles-" + e.id}>Miles</label>
                  <input id=${"miles-" + e.id} inputmode="numeric" .value=${e.miles}
                    @input=${(ev: Event) => { e.miles = valueOfTarget(ev); e.serverError.miles = ""; }}
                    @blur=${() => { e.seen.miles = true; }} />
                  <span>${money((parseMiles(e.miles) ?? 0) * MILE_CENTS)}</span>
                  <span class="error">${shown(milesError(e), e.seen.miles, e.serverError.miles)}</span>
                </p>`
              : html`<p>
                  <label for=${"amount-" + e.id}>Amount</label>
                  <input id=${"amount-" + e.id} inputmode="decimal" .value=${e.amount}
                    @input=${(ev: Event) => { e.amount = valueOfTarget(ev); e.serverError.amount = ""; }}
                    @blur=${() => { e.seen.amount = true; }} />
                  <span class="error">${shown(amountError(e), e.seen.amount, e.serverError.amount)}</span>
                </p>`}
            <button type="button" ?disabled=${form.expenses.length === 1}
              @click=${() => { form.expenses = form.expenses.filter((x) => x.id !== e.id); }}>Remove</button>
          </li>`)}
        </ul>
        <p><button type="button" @click=${() => { form.expenses.push(newExpense()); }}>Add an expense</button></p>

        <p>Total: ${money(totalCents())}</p>

        ${reasonNeeded
          ? html`<p>
              <label for="reason">Reason</label>
              <input id="reason" .value=${form.reason}
                @input=${(ev: Event) => { form.reason = valueOfTarget(ev); form.serverError.reason = ""; }}
                @blur=${() => { form.seen.reason = true; }} />
              <span class="error">${shown(reasonError(), form.seen.reason, form.serverError.reason)}</span>
            </p>`
          : null}

        <p>
          <button ?disabled=${form.sending}>Send</button>
          <span class="error" role="alert">${form.general}</span>
          <span role="status">${form.status}</span>
        </p>
      </form>
    `;
  }
}

ClaimForm.define("claim-form");
document.querySelector("#app")!.append(document.createElement("claim-form"));
