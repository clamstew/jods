import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type Owner = { shown: Record<string, boolean>; server: Record<string, string> };
type Problem = { id: string; text: string };

type Expense = {
  id: number;
  kind: Kind;
  for: string;
  amount: string;
  miles: string;
  shown: { for: boolean; amount: boolean; miles: boolean };
  server: { kind: string; for: string; amount: string; miles: string };
};

const CENTS_PER_MILE = 60;
const REASON_OVER = 50000; // $500.00 in cents
const MEALS_MAX = 4000; // $40.00 in cents
const FAILED = "The claim could not be sent";
const CLAIM_FIELDS = ["name", "account", "reason"] as const;
const EXPENSE_FIELDS = ["kind", "for", "amount", "miles"] as const;

let lastId = 0;
function newExpense(): Expense {
  lastId += 1;
  return {
    id: lastId,
    kind: "Train",
    for: "",
    amount: "",
    miles: "",
    shown: { for: false, amount: false, miles: false },
    server: { kind: "", for: "", amount: "", miles: "" },
  };
}

const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()],
  shown: { name: false, account: false, reason: false },
  server: { name: "", account: "", reason: "" },
  loose: [] as string[], // server texts that belong to no visible field
  status: "",
  sending: false,
});

// ---- parsing and money ----

function parseCents(text: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

function parseMiles(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const miles = Number(trimmed);
  return miles > 0 && Number.isSafeInteger(miles * CENTS_PER_MILE) ? miles : null;
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

// What an expense counts for in the total: a wrong amount or miles counts as 0.
function expenseCents(x: Expense): number {
  if (x.kind === "Car") {
    const miles = parseMiles(x.miles);
    return miles === null ? 0 : miles * CENTS_PER_MILE;
  }
  const cents = parseCents(x.amount);
  return cents === null || (x.kind === "Meals" && cents > MEALS_MAX) ? 0 : cents;
}

function totalCents(): number {
  return claim.expenses.reduce((sum, x) => sum + expenseCents(x), 0);
}

// ---- validation ----

function expenseProblems(x: Expense): Problem[] {
  const out: Problem[] = [];
  if (!x.for.trim()) out.push({ id: `for-${x.id}`, text: "Please say what it was for" });
  if (x.kind === "Car") {
    if (parseMiles(x.miles) === null) out.push({ id: `miles-${x.id}`, text: "Please enter the miles" });
  } else {
    const cents = parseCents(x.amount);
    if (cents === null) out.push({ id: `amount-${x.id}`, text: "Please enter an amount" });
    else if (x.kind === "Meals" && cents > MEALS_MAX)
      out.push({ id: `amount-${x.id}`, text: "Meals are at most $40.00" });
  }
  return out;
}

// All wrong fields, in the order they are on the page.
function problems(): Problem[] {
  const out: Problem[] = [];
  if (!claim.name.trim()) out.push({ id: "name", text: "Please enter your name" });
  if (!/^\d{8,12}$/.test(claim.account.trim()))
    out.push({ id: "account", text: "Please enter 8 to 12 digits" });
  for (const x of claim.expenses) out.push(...expenseProblems(x));
  if (totalCents() > REASON_OVER && !claim.reason.trim())
    out.push({ id: "reason", text: "Please give a reason" });
  return out;
}

// ---- actions ----

function addExpense() {
  claim.expenses.push(newExpense());
}

function removeExpense(id: number) {
  claim.expenses = claim.expenses.filter((x) => x.id !== id);
}

function showAllProblems() {
  claim.shown.name = true;
  claim.shown.account = true;
  claim.shown.reason = true;
  for (const x of claim.expenses) {
    x.shown.for = true;
    x.shown.amount = true;
    x.shown.miles = true;
  }
}

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (list as readonly string[]).includes(value);
}

// Put the server's errors on their fields; the rest go near "Send".
function refuse(data: unknown, ids: number[]) {
  const body = (data ?? {}) as { errors?: unknown; error?: unknown };
  const loose: string[] = [];
  if (Array.isArray(body.errors) && body.errors.length > 0) {
    for (const item of body.errors as { field?: unknown; expense?: unknown; text?: unknown }[]) {
      const text = typeof item?.text === "string" && item.text ? item.text : FAILED;
      const field = item?.field;
      if (typeof item?.expense === "number") {
        const id = ids[item.expense];
        if (id === undefined) {
          loose.push(text);
          continue;
        }
        const x = claim.expenses.find((e) => e.id === id);
        if (!x) continue; // that expense was removed meanwhile, and its message with it
        if (isOneOf(EXPENSE_FIELDS, field)) x.server[field] = text;
        else loose.push(text);
      } else if (isOneOf(CLAIM_FIELDS, field)) {
        claim.server[field] = text;
      } else {
        loose.push(text);
      }
    }
  } else {
    loose.push(typeof body.error === "string" && body.error ? body.error : FAILED);
  }
  claim.loose = loose;
}

async function send(event: Event) {
  event.preventDefault();
  if (claim.sending) return;
  claim.status = "";
  showAllProblems();

  const wrong = problems();
  if (wrong.length > 0) {
    (document.getElementById(wrong[0].id) as HTMLElement | null)?.focus();
    return;
  }

  const ids = claim.expenses.map((x) => x.id);
  const body = {
    name: claim.name.trim(),
    account: claim.account.trim(),
    expenses: claim.expenses.map((x) =>
      x.kind === "Car"
        ? { kind: x.kind, for: x.for.trim(), miles: parseMiles(x.miles) }
        : { kind: x.kind, for: x.for.trim(), amount: parseCents(x.amount) }
    ),
    ...(totalCents() > REASON_OVER ? { reason: claim.reason.trim() } : {}),
  };

  claim.sending = true;
  claim.loose = [];
  claim.server.name = "";
  claim.server.account = "";
  claim.server.reason = "";
  for (const x of claim.expenses) {
    x.server.kind = "";
    x.server.for = "";
    x.server.amount = "";
    x.server.miles = "";
  }

  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data: unknown = await response.json().catch(() => null);
    const number = (data as { number?: unknown } | null)?.number;
    if (response.status === 201 && typeof number === "string") {
      claim.status = `Claim ${number} was sent`;
      claim.expenses = [newExpense()];
      claim.reason = "";
      claim.shown.name = false;
      claim.shown.account = false;
      claim.shown.reason = false;
      claim.loose = [];
    } else {
      refuse(data, ids);
    }
  } catch {
    claim.loose = [FAILED];
  } finally {
    claim.sending = false;
  }
}

// ---- view ----

function view() {
  const wrong = problems();
  const total = totalCents();
  const reasonVisible = total > REASON_OVER;

  // Server texts whose field is not on the page now (for example, miles for a train) go near "Send".
  const loose = [...claim.loose];
  for (const x of claim.expenses) {
    if (x.kind === "Car" && x.server.amount) loose.push(x.server.amount);
    if (x.kind !== "Car" && x.server.miles) loose.push(x.server.miles);
  }
  if (!reasonVisible && claim.server.reason) loose.push(claim.server.reason);

  // The message of a field: the server's text, or else our own if the field was left wrong.
  const message = (id: string, owner: Owner, field: string): string =>
    owner.server[field] || (owner.shown[field] ? wrong.find((p) => p.id === id)?.text : "") || "";

  const expenseView = (x: Expense) => {
    const car = x.kind === "Car";
    return html`<li key=${x.id}>
      <label for=${"kind-" + x.id}>Kind</label>
      <select id=${"kind-" + x.id} @change=${(ev) => { x.kind = ev.target.value; x.server.kind = ""; }}>
        <option value="Train" .selected=${x.kind === "Train"}>Train</option>
        <option value="Meals" .selected=${x.kind === "Meals"}>Meals</option>
        <option value="Material" .selected=${x.kind === "Material"}>Material</option>
        <option value="Car" .selected=${x.kind === "Car"}>Car</option>
      </select>
      <p class="error">${x.server.kind || null}</p>

      <label for=${"for-" + x.id}>What for</label>
      <input id=${"for-" + x.id} .value=${x.for}
        @input=${(ev) => { x.for = ev.target.value; x.server.for = ""; }}
        @blur=${() => { x.shown.for = true; }} />
      <p class="error">${message("for-" + x.id, x, "for") || null}</p>

      ${car
        ? html`<label for=${"miles-" + x.id}>Miles</label>
            <input id=${"miles-" + x.id} .value=${x.miles}
              @input=${(ev) => { x.miles = ev.target.value; x.server.miles = ""; }}
              @blur=${() => { x.shown.miles = true; }} />
            <span>${money(expenseCents(x))}</span>
            <p class="error">${message("miles-" + x.id, x, "miles") || null}</p>`
        : html`<label for=${"amount-" + x.id}>Amount</label>
            <input id=${"amount-" + x.id} .value=${x.amount}
              @input=${(ev) => { x.amount = ev.target.value; x.server.amount = ""; }}
              @blur=${() => { x.shown.amount = true; }} />
            <p class="error">${message("amount-" + x.id, x, "amount") || null}</p>`}

      <button type="button" ?disabled=${claim.expenses.length < 2}
        @click=${() => removeExpense(x.id)}>Remove</button>
    </li>`;
  };

  return html`
    <form @submit=${send}>
      <label for="name">Your name</label>
      <input id="name" .value=${claim.name}
        @input=${(ev) => { claim.name = ev.target.value; claim.server.name = ""; }}
        @blur=${() => { claim.shown.name = true; }} />
      <p class="error">${message("name", claim, "name") || null}</p>

      <label for="account">Account number</label>
      <input id="account" inputmode="numeric" .value=${claim.account}
        @input=${(ev) => { claim.account = ev.target.value; claim.server.account = ""; }}
        @blur=${() => { claim.shown.account = true; }} />
      <p class="error">${message("account", claim, "account") || null}</p>

      <ul aria-label="Expenses">${claim.expenses.map((x) => expenseView(x))}</ul>
      <button type="button" @click=${addExpense}>Add an expense</button>

      <p>Total: ${money(total)}</p>

      ${reasonVisible
        ? html`<label for="reason">Reason</label>
            <input id="reason" .value=${claim.reason}
              @input=${(ev) => { claim.reason = ev.target.value; claim.server.reason = ""; }}
              @blur=${() => { claim.shown.reason = true; }} />
            <p class="error">${message("reason", claim, "reason") || null}</p>`
        : null}

      <button type="submit" ?disabled=${claim.sending}>Send</button>
      <p class="error" role="alert">${loose.join(" ") || null}</p>
      <p role="status">${claim.status || null}</p>
    </form>
  `;
}

class ClaimForm extends JodsElement {
  render() {
    return view();
  }
}
ClaimForm.define("claim-form");
document.querySelector("#app")!.innerHTML = "<claim-form></claim-form>";
