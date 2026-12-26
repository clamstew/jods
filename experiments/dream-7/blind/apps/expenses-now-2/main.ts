import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
const KINDS: Kind[] = ["Train", "Meals", "Material", "Car"];

const REASON_ABOVE_CENTS = 50000; // the reason is asked for above $500.00
const MEALS_MAX_CENTS = 4000; // meals are at most $40.00
const CENTS_PER_MILE = 60; // a mile is worth $0.60

type Expense = { id: number; kind: Kind; for: string; amount: string; miles: string };
// A message from the server for one field. The id is the field's id, such as "name" or "amount-3".
type Problem = { id: string; text: string };

let nextId = 1;
function newExpense(): Expense {
  return { id: nextId++, kind: "Train", for: "", amount: "", miles: "" };
}

const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()] as Expense[],
  // Ids of the fields that someone has left, or that were shown by pressing Send.
  touched: [] as string[],
  serverErrors: [] as Problem[],
  general: "", // server text that names no field, shown near Send
  status: "",
  sending: false,
});

const value = (e: Event) => (e.target as HTMLInputElement).value;

// Amount in cents, or null when the text is not dollars with at most two digits after the point.
function parseAmount(text: string): number | null {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

// Whole miles above 0, or null.
function parseMiles(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const miles = Number(t);
  return miles > 0 && Number.isSafeInteger(miles * CENTS_PER_MILE) ? miles : null;
}

function amountError(e: Expense): string {
  const cents = parseAmount(e.amount);
  if (cents === null || cents <= 0) return "Please enter an amount";
  if (e.kind === "Meals" && cents > MEALS_MAX_CENTS) return "Meals are at most $40.00";
  return "";
}

// What an expense counts in the total. A wrong or missing amount or number of miles counts as 0.
function expenseCents(e: Expense): number {
  if (e.kind === "Car") {
    const miles = parseMiles(e.miles);
    return miles === null ? 0 : miles * CENTS_PER_MILE;
  }
  return amountError(e) ? 0 : (parseAmount(e.amount) ?? 0);
}

function totalCents(): number {
  return claim.expenses.reduce((sum, e) => sum + expenseCents(e), 0);
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

function expenseOf(id: string): Expense | undefined {
  const num = Number(id.slice(id.indexOf("-") + 1));
  return claim.expenses.find(e => e.id === num);
}

// The fields on the page now, in the order they appear.
function fieldIds(): string[] {
  const ids = ["name", "account"];
  for (const e of claim.expenses) {
    ids.push(`kind-${e.id}`, `for-${e.id}`, e.kind === "Car" ? `miles-${e.id}` : `amount-${e.id}`);
  }
  if (totalCents() > REASON_ABOVE_CENTS) ids.push("reason");
  return ids;
}

// The message a field has by its own check, or "" when it is right.
function localError(id: string): string {
  if (id === "name") return claim.name.trim() ? "" : "Please enter your name";
  if (id === "account") return /^\d{8,12}$/.test(claim.account.trim()) ? "" : "Please enter 8 to 12 digits";
  if (id === "reason") return claim.reason.trim() ? "" : "Please give a reason";
  const e = expenseOf(id);
  if (!e) return "";
  const field = id.slice(0, id.indexOf("-"));
  if (field === "for") return e.for.trim() ? "" : "Please say what it was for";
  if (field === "miles") return parseMiles(e.miles) === null ? "Please enter the miles" : "";
  if (field === "amount") return amountError(e);
  return "";
}

// The message shown at a field: the server's text until the field changes, else its own check once it was left.
function errorFor(id: string): string {
  const server = claim.serverErrors.find(p => p.id === id);
  if (server) return server.text;
  return claim.touched.includes(id) ? localError(id) : "";
}

function touch(...ids: string[]) {
  for (const id of ids) if (!claim.touched.includes(id)) claim.touched.push(id);
}

// A field was changed: its server message goes away.
function changed(id: string) {
  if (claim.serverErrors.some(p => p.id === id)) {
    claim.serverErrors = claim.serverErrors.filter(p => p.id !== id);
  }
}

// Focus after the page has drawn the new messages.
function focusLater(id: string) {
  setTimeout(() => document.getElementById(id)?.focus());
}

function addExpense() {
  claim.expenses.push(newExpense());
}

function removeExpense(id: number) {
  claim.expenses = claim.expenses.filter(e => e.id !== id);
}

async function send() {
  if (claim.sending) return;
  claim.general = "";
  claim.status = "";
  claim.serverErrors = [];

  const ids = fieldIds();
  touch(...ids);
  const wrong = ids.filter(id => localError(id) !== "");
  if (wrong.length) {
    focusLater(wrong[0]);
    return;
  }

  // Which expense each index of the request is, in case the list changes while we wait.
  const sentIds = claim.expenses.map(e => e.id);
  const payload = {
    name: claim.name.trim(),
    account: claim.account.trim(),
    expenses: claim.expenses.map(e =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: parseMiles(e.miles) }
        : { kind: e.kind, for: e.for.trim(), amount: parseAmount(e.amount) }
    ),
    ...(totalCents() > REASON_ABOVE_CENTS ? { reason: claim.reason.trim() } : {}),
  };

  claim.sending = true;
  let response: Response | null = null;
  let data: any = null;
  try {
    response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    data = await response.json().catch(() => null);
  } catch {
    // No answer from the server: the form keeps everything, so the claim can be sent again.
  }
  claim.sending = false;

  if (response?.ok) {
    const number = typeof data?.number === "string" ? data.number : "";
    claim.status = number ? `Claim ${number} was sent` : "Claim was sent";
    claim.reason = "";
    claim.expenses = [newExpense()];
    claim.touched = [];
    claim.serverErrors = [];
    return;
  }

  const errors: any[] = Array.isArray(data?.errors) ? data.errors : [];
  const usable = errors.filter(err => typeof err?.text === "string");
  const shown = fieldIds();
  const general: string[] = [];
  for (const err of usable) {
    const field = typeof err.field === "string" ? err.field : "";
    let id = field;
    if (typeof err.expense === "number") {
      const expenseId = sentIds[err.expense];
      id = expenseId === undefined ? "" : `${field}-${expenseId}`;
    }
    if (id && shown.includes(id)) claim.serverErrors.push({ id, text: err.text });
    else general.push(err.text);
  }
  if (usable.length === 0) {
    claim.general = typeof data?.error === "string" ? data.error : "The claim could not be sent";
  } else {
    claim.general = general.join(" ");
  }

  const first = shown.find(id => claim.serverErrors.some(p => p.id === id));
  if (first) focusLater(first);
}

const note = (id: string) => html`<p class="error" id=${"err-" + id}>${errorFor(id)}</p>`;

class ClaimForm extends JodsElement {
  render() {
    const reasonShown = totalCents() > REASON_ABOVE_CENTS;
    return html`
      <h1>Expense claim</h1>
      <form @submit=${send}>
        <fieldset ?disabled=${claim.sending}>
          <div>
            <label for="name">Your name</label>
            <input id="name" .value=${claim.name}
              aria-invalid=${errorFor("name") ? "true" : null}
              aria-describedby=${errorFor("name") ? "err-name" : null}
              @input=${(e: Event) => { claim.name = value(e); changed("name"); }}
              @blur=${() => touch("name")} />
            ${note("name")}
          </div>

          <div>
            <label for="account">Account number</label>
            <input id="account" inputmode="numeric" .value=${claim.account}
              aria-invalid=${errorFor("account") ? "true" : null}
              aria-describedby=${errorFor("account") ? "err-account" : null}
              @input=${(e: Event) => { claim.account = value(e); changed("account"); }}
              @blur=${() => touch("account")} />
            ${note("account")}
          </div>

          <ul aria-label="Expenses">
            ${claim.expenses.map(exp => {
              const kindId = "kind-" + exp.id;
              const forId = "for-" + exp.id;
              const amountId = "amount-" + exp.id;
              const milesId = "miles-" + exp.id;
              return html`
                <li key=${exp.id}>
                  <div>
                    <label for=${kindId}>Kind</label>
                    <select id=${kindId}
                      @change=${(e: Event) => { exp.kind = value(e) as Kind; changed(kindId); }}>
                      ${KINDS.map(k => html`<option value=${k} .selected=${exp.kind === k}>${k}</option>`)}
                    </select>
                    ${note(kindId)}
                  </div>

                  <div>
                    <label for=${forId}>What for</label>
                    <input id=${forId} .value=${exp.for}
                      aria-invalid=${errorFor(forId) ? "true" : null}
                      aria-describedby=${errorFor(forId) ? "err-" + forId : null}
                      @input=${(e: Event) => { exp.for = value(e); changed(forId); }}
                      @blur=${() => touch(forId)} />
                    ${note(forId)}
                  </div>

                  ${exp.kind === "Car"
                    ? html`<div>
                        <label for=${milesId}>Miles</label>
                        <input id=${milesId} inputmode="numeric" .value=${exp.miles}
                          aria-invalid=${errorFor(milesId) ? "true" : null}
                          aria-describedby=${errorFor(milesId) ? "err-" + milesId : null}
                          @input=${(e: Event) => { exp.miles = value(e); changed(milesId); }}
                          @blur=${() => touch(milesId)} />
                        <span>${money(expenseCents(exp))}</span>
                        ${note(milesId)}
                      </div>`
                    : html`<div>
                        <label for=${amountId}>Amount</label>
                        <input id=${amountId} inputmode="decimal" .value=${exp.amount}
                          aria-invalid=${errorFor(amountId) ? "true" : null}
                          aria-describedby=${errorFor(amountId) ? "err-" + amountId : null}
                          @input=${(e: Event) => { exp.amount = value(e); changed(amountId); }}
                          @blur=${() => touch(amountId)} />
                        ${note(amountId)}
                      </div>`}

                  <button type="button" ?disabled=${claim.expenses.length === 1}
                    @click=${() => removeExpense(exp.id)}>Remove</button>
                </li>`;
            })}
          </ul>
          <button type="button" @click=${addExpense}>Add an expense</button>

          <p>Total: ${money(totalCents())}</p>

          ${reasonShown
            ? html`<div>
                <label for="reason">Reason</label>
                <input id="reason" .value=${claim.reason}
                  aria-invalid=${errorFor("reason") ? "true" : null}
                  aria-describedby=${errorFor("reason") ? "err-reason" : null}
                  @input=${(e: Event) => { claim.reason = value(e); changed("reason"); }}
                  @blur=${() => touch("reason")} />
                ${note("reason")}
              </div>`
            : null}

          <div>
            <button type="submit" ?disabled=${claim.sending}>Send</button>
            <p class="error" role="alert">${claim.general}</p>
          </div>
        </fieldset>
      </form>
      <p role="status">${claim.status}</p>
    `;
  }
}
ClaimForm.define("claim-form");

document.querySelector("#app")!.append(document.createElement("claim-form"));
