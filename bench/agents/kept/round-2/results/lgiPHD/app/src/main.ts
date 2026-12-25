import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type TopField = "name" | "account" | "reason";
type ExpenseField = "kind" | "for" | "amount" | "miles";

type Expense = {
  id: number;
  kind: string;
  what: string;
  amount: string;
  miles: string;
  touched: Record<"for" | "amount" | "miles", boolean>;
  server: Record<ExpenseField, string>;
};

type ExpenseMessages = Record<"for" | "amount" | "miles", string>;

const MEALS_MAX = 4000; // cents
const REASON_ABOVE = 50000; // cents
const ACCOUNT = /^\d{8,12}$/;
const MONEY = /^\d{1,9}(\.\d{1,2})?$/;
const MILES = /^\d{1,9}$/;

let lastId = 0;
function newExpense(): Expense {
  lastId += 1;
  return {
    id: lastId,
    kind: "Train",
    what: "",
    amount: "",
    miles: "",
    touched: { for: false, amount: false, miles: false },
    server: { kind: "", for: "", amount: "", miles: "" },
  };
}

const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()] as Expense[],
  // A message from our own check shows only after the field was left (or Send was pressed).
  touched: { name: false, account: false, reason: false } as Record<TopField, boolean>,
  // Messages the server gave for a field. They stay until the field changes or the claim is sent again.
  server: { name: "", account: "", reason: "" } as Record<TopField, string>,
  sending: false,
  notice: "",
});

/* ---------- Rules ---------- */

// Parsed amount in cents, or null when it is wrong or not more than 0.
function amountCents(text: string): number | null {
  const t = text.trim();
  if (!MONEY.test(t)) return null;
  const [dollars, cents = ""] = t.split(".");
  const total = Number(dollars) * 100 + Number(cents.padEnd(2, "0"));
  return total > 0 ? total : null;
}

// Parsed whole number of miles, or null when it is wrong or not more than 0.
function milesValue(text: string): number | null {
  const t = text.trim();
  if (!MILES.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

// What an expense counts for in the total. A wrong amount or miles counts as 0.
function valueCents(e: Expense): number {
  if (e.kind === "Car") {
    const miles = milesValue(e.miles);
    return miles === null ? 0 : miles * 60; // a mile is worth $0.60
  }
  const cents = amountCents(e.amount);
  if (cents === null || (e.kind === "Meals" && cents > MEALS_MAX)) return 0;
  return cents;
}

function totalCents(): number {
  return claim.expenses.reduce((sum, e) => sum + valueCents(e), 0);
}

function reasonShown(): boolean {
  return totalCents() > REASON_ABOVE;
}

function expenseMessages(e: Expense): ExpenseMessages {
  const out: ExpenseMessages = {
    for: e.what.trim() ? "" : "Please say what it was for",
    amount: "",
    miles: "",
  };
  if (e.kind === "Car") {
    out.miles = milesValue(e.miles) === null ? "Please enter the miles" : "";
  } else {
    const cents = amountCents(e.amount);
    if (cents === null) out.amount = "Please enter an amount";
    else if (e.kind === "Meals" && cents > MEALS_MAX) out.amount = "Meals are at most $40.00";
  }
  return out;
}

function nameMessage(): string {
  return claim.name.trim() ? "" : "Please enter your name";
}

function accountMessage(): string {
  return ACCOUNT.test(claim.account.trim()) ? "" : "Please enter 8 to 12 digits";
}

function reasonMessage(): string {
  return claim.reason.trim() ? "" : "Please give a reason";
}

// The message to show for a field: the server's text, or ours once the field was left.
function shown(touched: boolean, wrong: string, server: string): string {
  return server || (touched ? wrong : "");
}

// All wrong fields that are on the page, in page order. The key is the element's data-field.
function wrongFields(): { key: string; msg: string }[] {
  const list: { key: string; msg: string }[] = [];
  const add = (key: string, msg: string) => {
    if (msg) list.push({ key, msg });
  };
  add("name", nameMessage());
  add("account", accountMessage());
  for (const e of claim.expenses) {
    const m = expenseMessages(e);
    add(`${e.id}-for`, m.for);
    add(`${e.id}-amount`, m.amount);
    add(`${e.id}-miles`, m.miles);
  }
  if (reasonShown()) add("reason", reasonMessage());
  return list;
}

function touchAll(): void {
  claim.touched.name = true;
  claim.touched.account = true;
  if (reasonShown()) claim.touched.reason = true;
  for (const e of claim.expenses) {
    e.touched.for = true;
    if (e.kind === "Car") e.touched.miles = true;
    else e.touched.amount = true;
  }
}

/* ---------- Server answers ---------- */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

// Puts a server text on its field. False when the server named no field we show.
function place(err: Record<string, unknown> | null, text: string, ids: number[]): boolean {
  const field = err?.field;
  if (typeof field !== "string") return false;
  if (field === "name" || field === "account") {
    claim.server[field] = text;
    return true;
  }
  if (field === "reason") {
    if (!reasonShown()) return false;
    claim.server.reason = text;
    return true;
  }
  // Expense fields: `expense` is the place in the list at the time of sending.
  const index = err?.expense;
  if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= ids.length) {
    return false;
  }
  const e = claim.expenses.find((x) => x.id === ids[index]);
  if (!e) return false;
  if (field === "kind" || field === "for") {
    e.server[field] = text;
    return true;
  }
  if (field === "amount" || field === "miles") {
    if ((field === "miles") !== (e.kind === "Car")) return false; // not on the page
    e.server[field] = text;
    return true;
  }
  return false;
}

// Puts the texts that could not be placed next to Send. Returns that text.
function refusalNotice(record: Record<string, unknown> | null, ids: number[]): string {
  const general: string[] = [];
  let placed = 0;
  const raw = record?.errors;
  const list: unknown[] = Array.isArray(raw) ? raw : [];
  for (const item of list) {
    const err = asRecord(item);
    const text = typeof err?.text === "string" ? err.text.trim() : "";
    if (!text) continue;
    if (place(err, text, ids)) placed += 1;
    else general.push(text);
  }
  if (placed === 0 && general.length === 0) {
    const text = record?.error;
    general.push(typeof text === "string" && text.trim() ? text.trim() : "The claim could not be sent");
  }
  return general.join(" ");
}

function clearServer(): void {
  claim.server = { name: "", account: "", reason: "" };
  for (const e of claim.expenses) {
    e.server = { kind: "", for: "", amount: "", miles: "" };
  }
}

/* ---------- Changes from the page ---------- */

function addExpense(): void {
  claim.expenses.push(newExpense());
}

function removeExpense(id: number): void {
  claim.expenses = claim.expenses.filter((e) => e.id !== id);
}

function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function errorText(msg: string) {
  return msg ? html`<span class="error">${msg}</span>` : null;
}

function expenseRow(e: Expense, count: number) {
  const id = e.id;
  const m = expenseMessages(e);
  const forMsg = shown(e.touched.for, m.for, e.server.for);
  const amountMsg = shown(e.touched.amount, m.amount, e.server.amount);
  const milesMsg = shown(e.touched.miles, m.miles, e.server.miles);

  const amountOrMiles =
    e.kind === "Car"
      ? html`<p>
          <label for=${`${id}-miles`}>Miles</label>
          <input
            id=${`${id}-miles`}
            data-field=${`${id}-miles`}
            inputmode="numeric"
            .value=${e.miles}
            @input=${(ev) => {
              e.miles = ev.target.value;
              e.server.miles = "";
            }}
            @blur=${() => {
              e.touched.miles = true;
            }}
            aria-invalid=${milesMsg ? "true" : "false"}
          />
          <span class="worth">${money(valueCents(e))}</span>
          ${errorText(milesMsg)}
        </p>`
      : html`<p>
          <label for=${`${id}-amount`}>Amount</label>
          <input
            id=${`${id}-amount`}
            data-field=${`${id}-amount`}
            inputmode="decimal"
            .value=${e.amount}
            @input=${(ev) => {
              e.amount = ev.target.value;
              e.server.amount = "";
            }}
            @blur=${() => {
              e.touched.amount = true;
            }}
            aria-invalid=${amountMsg ? "true" : "false"}
          />
          ${errorText(amountMsg)}
        </p>`;

  return html`<li key=${id}>
    <p>
      <label for=${`${id}-kind`}>Kind</label>
      <select
        id=${`${id}-kind`}
        data-field=${`${id}-kind`}
        .value=${e.kind}
        @change=${(ev) => {
          e.kind = ev.target.value;
          e.server.kind = "";
        }}
      >
        <option>Train</option>
        <option>Meals</option>
        <option>Material</option>
        <option>Car</option>
      </select>
    </p>
    <p>
      <label for=${`${id}-for`}>What for</label>
      <input
        id=${`${id}-for`}
        data-field=${`${id}-for`}
        .value=${e.what}
        @input=${(ev) => {
          e.what = ev.target.value;
          e.server.for = "";
        }}
        @blur=${() => {
          e.touched.for = true;
        }}
        aria-invalid=${forMsg ? "true" : "false"}
      />
      ${errorText(forMsg)}
    </p>
    ${amountOrMiles}
    <p>
      <button type="button" ?disabled=${count === 1} @click=${() => removeExpense(id)}>Remove</button>
    </p>
  </li>`;
}

class ClaimForm extends JodsElement {
  private focusKey = "";

  send = async (): Promise<void> => {
    if (claim.sending) return;
    claim.notice = "";
    touchAll();

    const wrong = wrongFields();
    if (wrong.length) {
      this.focusKey = wrong[0].key;
      this.update();
      return;
    }

    const ids = claim.expenses.map((e) => e.id);
    const body = {
      name: claim.name.trim(),
      account: claim.account.trim(),
      expenses: claim.expenses.map((e) =>
        e.kind === "Car"
          ? { kind: e.kind, for: e.what.trim(), miles: milesValue(e.miles) ?? 0 }
          : { kind: e.kind, for: e.what.trim(), amount: amountCents(e.amount) ?? 0 }
      ),
      ...(reasonShown() ? { reason: claim.reason.trim() } : {}),
    };

    clearServer();
    claim.sending = true;
    let response: Response | null = null;
    let data: unknown = null;
    try {
      response = await fetch("/api/claims", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      data = await response.json().catch(() => null);
    } catch {
      // The request did not get through: no response, so the fallback text is used below.
    }
    claim.sending = false;

    const record = asRecord(data);
    if (response?.ok) {
      const number = record?.number;
      claim.notice = number != null ? `Claim ${String(number)} was sent` : "The claim was sent";
      // Name and account stay; the rest is as in a new claim.
      claim.expenses = [newExpense()];
      claim.reason = "";
      claim.touched = { name: false, account: false, reason: false };
      claim.server = { name: "", account: "", reason: "" };
    } else {
      claim.notice = refusalNotice(record, ids);
    }
  };

  onrender() {
    if (!this.focusKey) return;
    const target = this.querySelector<HTMLElement>(`[data-field="${this.focusKey}"]`);
    this.focusKey = "";
    target?.focus();
  }

  render() {
    const total = totalCents();
    const nameMsg = shown(claim.touched.name, nameMessage(), claim.server.name);
    const accountMsg = shown(claim.touched.account, accountMessage(), claim.server.account);
    const reasonMsg = shown(claim.touched.reason, reasonMessage(), claim.server.reason);

    return html`
      <form @submit=${this.send}>
        <fieldset ?disabled=${claim.sending}>
          <p>
            <label for="name">Your name</label>
            <input
              id="name"
              data-field="name"
              .value=${claim.name}
              @input=${(ev) => {
                claim.name = ev.target.value;
                claim.server.name = "";
              }}
              @blur=${() => {
                claim.touched.name = true;
              }}
              aria-invalid=${nameMsg ? "true" : "false"}
            />
            ${errorText(nameMsg)}
          </p>
          <p>
            <label for="account">Account number</label>
            <input
              id="account"
              data-field="account"
              inputmode="numeric"
              .value=${claim.account}
              @input=${(ev) => {
                claim.account = ev.target.value;
                claim.server.account = "";
              }}
              @blur=${() => {
                claim.touched.account = true;
              }}
              aria-invalid=${accountMsg ? "true" : "false"}
            />
            ${errorText(accountMsg)}
          </p>

          <ul aria-label="Expenses">
            ${claim.expenses.map((e) => expenseRow(e, claim.expenses.length))}
          </ul>
          <p>
            <button type="button" @click=${addExpense}>Add an expense</button>
          </p>

          <p>Total: ${money(total)}</p>

          ${total > REASON_ABOVE
            ? html`<p>
                <label for="reason">Reason</label>
                <input
                  id="reason"
                  data-field="reason"
                  .value=${claim.reason}
                  @input=${(ev) => {
                    claim.reason = ev.target.value;
                    claim.server.reason = "";
                  }}
                  @blur=${() => {
                    claim.touched.reason = true;
                  }}
                  aria-invalid=${reasonMsg ? "true" : "false"}
                />
                ${errorText(reasonMsg)}
              </p>`
            : null}

          <p>
            <button type="submit">Send</button>
          </p>
        </fieldset>
        ${claim.notice ? html`<p class="notice" role="status">${claim.notice}</p>` : null}
      </form>
    `;
  }
}

ClaimForm.define("claim-form");
