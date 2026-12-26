import { bind, html, mount, store } from "jods/web";

type Kind = "Train" | "Meals" | "Material" | "Car";

type Expense = {
  id: number;
  kind: Kind;
  for: string;
  amount: string;
  miles: string;
  forSeen: boolean; // the field "What for" was left, or Send was pressed
  valueSeen: boolean; // the amount or miles field was left, or Send was pressed
  errKind: string; // message from the server, until the field is changed
  errFor: string;
  errValue: string; // message from the server for amount or miles
};

type ServerError = { field?: unknown; expense?: unknown; text?: unknown };
type Reply = { number?: unknown; error?: unknown; errors?: unknown };

const KINDS: Kind[] = ["Train", "Meals", "Material", "Car"];
const MEALS_LIMIT = 4000; // cents
const REASON_ABOVE = 50000; // cents
const MILE_WORTH = 60; // cents

let nextId = 1;
function newExpense(): Expense {
  return {
    id: nextId++,
    kind: "Train",
    for: "",
    amount: "",
    miles: "",
    forSeen: false,
    valueSeen: false,
    errKind: "",
    errFor: "",
    errValue: "",
  };
}

const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()],
  nameSeen: false,
  accountSeen: false,
  reasonSeen: false,
  errName: "",
  errAccount: "",
  errReason: "",
  errGeneral: "", // shown near Send
  sending: false,
  sent: "",
});

// ---- Reading the values. A wrong or missing amount counts as 0. ----

// Dollars as cents, or null if it is not an amount above 0 with at most two decimals.
function parseCents(text: string): number | null {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return cents > 0 ? cents : null;
}

// Whole miles above 0, or null.
function parseMiles(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

function worthCents(e: Expense): number {
  if (e.kind === "Car") return (parseMiles(e.miles) ?? 0) * MILE_WORTH;
  const c = parseCents(e.amount);
  if (c === null || (e.kind === "Meals" && c > MEALS_LIMIT)) return 0;
  return c;
}

function total(): number {
  return claim.expenses.reduce((sum, e) => sum + worthCents(e), 0);
}

function needsReason(): boolean {
  return total() > REASON_ABOVE;
}

const money = (cents: number) =>
  `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;

// ---- Checks. Each returns the message, or "" when the field is right. ----

function nameError(): string {
  return claim.name.trim() ? "" : "Please enter your name";
}

function accountError(): string {
  return /^\d{8,12}$/.test(claim.account.trim()) ? "" : "Please enter 8 to 12 digits";
}

function reasonError(): string {
  return claim.reason.trim() ? "" : "Please give a reason";
}

function forError(e: Expense): string {
  return e.for.trim() ? "" : "Please say what it was for";
}

function valueError(e: Expense): string {
  if (e.kind === "Car") return parseMiles(e.miles) === null ? "Please enter the miles" : "";
  const c = parseCents(e.amount);
  if (c === null) return "Please enter an amount";
  if (e.kind === "Meals" && c > MEALS_LIMIT) return "Meals are at most $40.00";
  return "";
}

// The ids of the wrong fields, in the order they are on the page.
function wrongFields(): string[] {
  const wrong: string[] = [];
  if (nameError()) wrong.push("name");
  if (accountError()) wrong.push("account");
  for (const e of claim.expenses) {
    if (forError(e)) wrong.push(`for-${e.id}`);
    if (valueError(e)) wrong.push(`value-${e.id}`);
  }
  if (needsReason() && reasonError()) wrong.push("reason");
  return wrong;
}

function focusSoon(id: string) {
  // After the page has been drawn again, so that the field is there and not disabled.
  setTimeout(() => document.getElementById(id)?.focus(), 0);
}

// ---- Changes ----

function addExpense() {
  claim.expenses.push(newExpense());
}

function removeExpense(e: Expense) {
  const i = claim.expenses.findIndex(x => x.id === e.id);
  if (claim.expenses.length > 1 && i >= 0) claim.expenses.splice(i, 1);
}

function clearServerErrors() {
  claim.errName = "";
  claim.errAccount = "";
  claim.errReason = "";
  claim.errGeneral = "";
  for (const e of claim.expenses) {
    e.errKind = "";
    e.errFor = "";
    e.errValue = "";
  }
}

function resetForNextClaim() {
  claim.reason = "";
  claim.nameSeen = false;
  claim.accountSeen = false;
  claim.reasonSeen = false;
  claim.expenses = [newExpense()];
}

// Puts each message of the server at its field. `ids` are the expenses as they were sent.
function showRefusal(ids: number[], data: Reply) {
  const list = Array.isArray(data.errors) ? (data.errors as ServerError[]) : [];
  const rest: string[] = [];
  for (const err of list) {
    const text = typeof err.text === "string" && err.text ? err.text : "The claim could not be sent";
    const field = typeof err.field === "string" ? err.field : "";
    const index = typeof err.expense === "number" ? err.expense : -1;
    const expense = index >= 0 ? claim.expenses.find(e => e.id === ids[index]) : undefined;
    const top = !expense && index < 0;
    if (expense && field === "kind") expense.errKind = text;
    else if (expense && field === "for") expense.errFor = text;
    else if (expense && (field === "amount" || field === "miles")) expense.errValue = text;
    else if (top && field === "name") claim.errName = text;
    else if (top && field === "account") claim.errAccount = text;
    else if (top && field === "reason" && needsReason()) claim.errReason = text;
    else rest.push(text);
  }
  const fallback =
    typeof data.error === "string" && data.error ? data.error : "The claim could not be sent";
  claim.errGeneral = rest.length ? rest.join(" ") : list.length ? "" : fallback;
}

async function send() {
  if (claim.sending) return;
  claim.sent = "";
  claim.nameSeen = true;
  claim.accountSeen = true;
  claim.reasonSeen = true;
  for (const e of claim.expenses) {
    e.forSeen = true;
    e.valueSeen = true;
  }
  const wrong = wrongFields();
  if (wrong.length) {
    focusSoon(wrong[0]);
    return;
  }

  clearServerErrors();
  claim.sending = true;
  const ids = claim.expenses.map(e => e.id);
  const payload = {
    name: claim.name.trim(),
    account: claim.account.trim(),
    expenses: claim.expenses.map(e =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: parseMiles(e.miles) ?? 0 }
        : { kind: e.kind, for: e.for.trim(), amount: parseCents(e.amount) ?? 0 }
    ),
    ...(needsReason() ? { reason: claim.reason.trim() } : {}),
  };
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await response.json().catch(() => ({}))) as Reply;
    if (response.ok) {
      claim.sent =
        typeof data.number === "string" ? `Claim ${data.number} was sent` : "The claim was sent";
      resetForNextClaim();
    } else {
      showRefusal(ids, data);
    }
  } catch {
    claim.errGeneral = "The claim could not be sent";
  } finally {
    claim.sending = false;
  }
}

// ---- The page ----

const error = (id: string, text: string) =>
  text ? html`<p class="error" id=${id}>${text}</p>` : null;

function row(e: Expense) {
  const car = e.kind === "Car";
  const forId = `for-${e.id}`;
  const valueId = `value-${e.id}`;
  const kindId = `kind-${e.id}`;
  const forMsg = e.errFor || (e.forSeen ? forError(e) : "");
  const valueMsg = e.errValue || (e.valueSeen ? valueError(e) : "");
  return html`
    <li key=${e.id}>
      <label for=${kindId}>Kind</label>
      <select id=${kindId} value=${bind(e, "kind")} @change=${() => { e.errKind = ""; }}>
        <option>Train</option>
        <option>Meals</option>
        <option>Material</option>
        <option>Car</option>
      </select>
      ${error(`${kindId}-error`, e.errKind)}

      <label for=${forId}>What for</label>
      <input
        id=${forId}
        value=${bind(e, "for")}
        @input=${() => { e.errFor = ""; }}
        @blur=${() => { e.forSeen = true; }}
        aria-invalid=${forMsg ? "true" : null}
        aria-describedby=${forMsg ? `${forId}-error` : null}
      />
      ${error(`${forId}-error`, forMsg)}

      <label for=${valueId}>${car ? "Miles" : "Amount"}</label>
      <input
        id=${valueId}
        value=${bind(e, car ? "miles" : "amount")}
        @input=${() => { e.errValue = ""; }}
        @blur=${() => { e.valueSeen = true; }}
        aria-invalid=${valueMsg ? "true" : null}
        aria-describedby=${valueMsg ? `${valueId}-error` : null}
      />
      ${car ? html`<span>${money(worthCents(e))}</span>` : null}
      ${error(`${valueId}-error`, valueMsg)}

      <button type="button" ?disabled=${claim.expenses.length <= 1} @click=${() => removeExpense(e)}>Remove</button>
    </li>
  `;
}

mount("#app", () => {
  const nameMsg = claim.errName || (claim.nameSeen ? nameError() : "");
  const accountMsg = claim.errAccount || (claim.accountSeen ? accountError() : "");
  const reasonMsg = claim.errReason || (claim.reasonSeen ? reasonError() : "");
  return html`
    <h1>Expense claim</h1>
    <form @submit=${send}>
      <fieldset ?disabled=${claim.sending}>
        <label for="name">Your name</label>
        <input
          id="name"
          value=${bind(claim, "name")}
          @input=${() => { claim.errName = ""; }}
          @blur=${() => { claim.nameSeen = true; }}
          aria-invalid=${nameMsg ? "true" : null}
          aria-describedby=${nameMsg ? "name-error" : null}
        />
        ${error("name-error", nameMsg)}

        <label for="account">Account number</label>
        <input
          id="account"
          value=${bind(claim, "account")}
          @input=${() => { claim.errAccount = ""; }}
          @blur=${() => { claim.accountSeen = true; }}
          aria-invalid=${accountMsg ? "true" : null}
          aria-describedby=${accountMsg ? "account-error" : null}
        />
        ${error("account-error", accountMsg)}

        <ul aria-label="Expenses">${claim.expenses.map(row)}</ul>
        <button type="button" @click=${addExpense}>Add an expense</button>

        <p>Total: ${money(total())}</p>

        ${needsReason()
          ? html`
              <label for="reason">Reason</label>
              <input
                id="reason"
                value=${bind(claim, "reason")}
                @input=${() => { claim.errReason = ""; }}
                @blur=${() => { claim.reasonSeen = true; }}
                aria-invalid=${reasonMsg ? "true" : null}
                aria-describedby=${reasonMsg ? "reason-error" : null}
              />
              ${error("reason-error", reasonMsg)}
            `
          : null}

        ${error("general-error", claim.errGeneral)}
        <button ?disabled=${claim.sending}>Send</button>
      </fieldset>
      ${claim.sent ? html`<p role="status">${claim.sent}</p>` : null}
    </form>
  `;
});
