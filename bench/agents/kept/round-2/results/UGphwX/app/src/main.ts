import { computed, onUpdate, store } from "jods";
import { html, render } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
const KINDS: Kind[] = ["Train", "Meals", "Material", "Car"];

// Money is kept in cents. A mile is worth 60 cents.
const MEALS_LIMIT = 4000;
const REASON_ABOVE = 50000;
const MILE_CENTS = 60;

type Messages = Record<string, string | undefined>;
type Flags = Record<string, boolean>;

type Expense = {
  id: number;
  kind: Kind;
  for: string;
  amount: string;
  miles: string;
  touched: Flags;
  serverErrors: Messages;
};

let nextId = 1;

function newExpense(): Expense {
  return {
    id: nextId++,
    kind: "Train",
    for: "",
    amount: "",
    miles: "",
    touched: {},
    serverErrors: {},
  };
}

const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()] as Expense[],
  touched: {} as Flags,
  serverErrors: {} as Messages,
  general: "",
  sent: "",
  sending: false,
  total: computed(
    (): number => claim.expenses.reduce((sum: number, e: Expense) => sum + worth(e), 0)
  ),
});

// ---- Rules ----

// "12", "12.", "12.5", "12.50", ".5" -> cents. Anything else -> undefined.
function parseMoney(text: string): number | undefined {
  const match = /^(\d*)(?:\.(\d{0,2}))?$/.exec(text.trim());
  if (!match || (match[1] === "" && !match[2])) return undefined;
  return Number(match[1] || "0") * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

// Whole miles, or 0 when the text is wrong.
function milesCount(text: string): number {
  const trimmed = text.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : 0;
}

function forError(e: Expense): string | undefined {
  return e.for.trim() ? undefined : "Please say what it was for";
}

function amountError(e: Expense): string | undefined {
  const cents = parseMoney(e.amount);
  if (!cents) return "Please enter an amount";
  if (e.kind === "Meals" && cents > MEALS_LIMIT) return "Meals are at most $40.00";
  return undefined;
}

function milesError(e: Expense): string | undefined {
  return milesCount(e.miles) === 0 ? "Please enter the miles" : undefined;
}

function nameError(): string | undefined {
  return claim.name.trim() ? undefined : "Please enter your name";
}

function accountError(): string | undefined {
  return /^\d{8,12}$/.test(claim.account.trim()) ? undefined : "Please enter 8 to 12 digits";
}

function reasonError(): string | undefined {
  return claim.reason.trim() ? undefined : "Please give a reason";
}

// What an expense counts for in the total, in cents. Wrong or missing counts as 0.
function worth(e: Expense): number {
  if (e.kind === "Car") return milesCount(e.miles) * MILE_CENTS;
  return amountError(e) ? 0 : (parseMoney(e.amount) ?? 0);
}

function money(cents: number): string {
  const rest = String(cents % 100).padStart(2, "0");
  return `$${Math.floor(cents / 100)}.${rest}`;
}

// The message to show: a server message wins, else the local one once the field was left.
function shown(owner: { touched: Flags; serverErrors: Messages }, field: string, local: string | undefined) {
  return owner.serverErrors[field] ?? (owner.touched[field] ? local : undefined);
}

function visibleFields(e: Expense): string[] {
  return e.kind === "Car" ? ["kind", "for", "miles"] : ["kind", "for", "amount"];
}

// Every wrong field, in the order they are on the page.
function wrongFields(): { id: string }[] {
  const list: { id: string }[] = [];
  if (nameError()) list.push({ id: "name" });
  if (accountError()) list.push({ id: "account" });
  for (const e of claim.expenses) {
    if (forError(e)) list.push({ id: `for-${e.id}` });
    if (e.kind === "Car") {
      if (milesError(e)) list.push({ id: `miles-${e.id}` });
    } else if (amountError(e)) {
      list.push({ id: `amount-${e.id}` });
    }
  }
  if (claim.total > REASON_ABOVE && reasonError()) list.push({ id: "reason" });
  return list;
}

// ---- Changes ----

function typed(event: Event): string {
  return (event.target as HTMLInputElement | HTMLSelectElement).value;
}

function touchClaim(field: string) {
  claim.touched = { ...claim.touched, [field]: true };
}

function touchExpense(e: Expense, field: string) {
  e.touched = { ...e.touched, [field]: true };
}

function setClaimServer(field: string) {
  claim.serverErrors = { ...claim.serverErrors, [field]: undefined };
}

function setExpenseServer(e: Expense, field: string) {
  e.serverErrors = { ...e.serverErrors, [field]: undefined };
}

function addExpense() {
  claim.expenses.push(newExpense());
}

function removeExpense(id: number) {
  if (claim.expenses.length > 1) {
    claim.expenses = claim.expenses.filter((e: Expense) => e.id !== id);
  }
}

function resetClaim(number: unknown) {
  claim.sent = typeof number === "string" ? `Claim ${number} was sent` : "The claim was sent";
  claim.expenses = [newExpense()];
  claim.reason = "";
  claim.touched = {};
  claim.serverErrors = {};
  claim.general = "";
  claim.sending = false;
}

// Puts the server's texts at their fields, or in `general` when they name no field we show.
function showServerErrors(data: unknown) {
  const body = (data ?? {}) as { errors?: unknown; error?: unknown };
  const list = Array.isArray(body.errors) ? body.errors : [];
  const general: string[] = [];
  const claimTexts: Messages = {};
  const rowTexts = new Map<number, Messages>();
  let placed = 0;

  const join = (into: Messages, field: string, text: string) => {
    into[field] = into[field] ? `${into[field]} ${text}` : text;
  };

  for (const item of list) {
    const { field, expense, text } = (item ?? {}) as { field?: unknown; expense?: unknown; text?: unknown };
    if (typeof text !== "string" || !text) continue;
    if (typeof field === "string" && expense === undefined && ["name", "account", "reason"].includes(field)) {
      if (field === "reason" && claim.total <= REASON_ABOVE) {
        general.push(text);
      } else {
        join(claimTexts, field, text);
        placed++;
      }
      continue;
    }
    const row = typeof expense === "number" ? claim.expenses[expense] : undefined;
    if (typeof field === "string" && row && visibleFields(row).includes(field)) {
      const texts = rowTexts.get(row.id) ?? {};
      join(texts, field, text);
      rowTexts.set(row.id, texts);
      placed++;
      continue;
    }
    general.push(text);
  }

  if (typeof body.error === "string" && body.error) general.push(body.error);
  if (placed === 0 && general.length === 0) general.push("The claim could not be sent");

  claim.serverErrors = claimTexts;
  for (const e of claim.expenses) e.serverErrors = rowTexts.get(e.id) ?? {};
  claim.general = general.join(" ");
}

async function send() {
  if (claim.sending) return;

  // Show every wrong field, and put the focus on the first of them.
  claim.touched = { name: true, account: true, reason: true };
  for (const e of claim.expenses) e.touched = { for: true, amount: true, miles: true };
  const wrong = wrongFields();
  if (wrong.length > 0) {
    document.getElementById(wrong[0].id)?.focus();
    return;
  }

  // A new try clears the messages from the last one.
  claim.general = "";
  claim.sent = "";
  claim.serverErrors = {};
  for (const e of claim.expenses) e.serverErrors = {};
  claim.sending = true;

  const total = claim.total;
  const body = {
    name: claim.name.trim(),
    account: claim.account.trim(),
    expenses: claim.expenses.map((e: Expense) => {
      const base = { kind: e.kind, for: e.for.trim() };
      return e.kind === "Car"
        ? { ...base, miles: milesCount(e.miles) }
        : { ...base, amount: parseMoney(e.amount) ?? 0 };
    }),
    ...(total > REASON_ABOVE ? { reason: claim.reason.trim() } : {}),
  };

  let response: Response;
  try {
    response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    claim.general = "The claim could not be sent";
    claim.sending = false;
    return;
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (response.ok) {
    resetClaim((data as { number?: unknown } | null)?.number);
  } else {
    showServerErrors(data);
    claim.sending = false;
  }
}

// ---- View ----

function expenseRow(e: Expense) {
  const car = e.kind === "Car";
  const forMessage = shown(e, "for", forError(e));
  const amountMessage = shown(e, "amount", amountError(e));
  const milesMessage = shown(e, "miles", milesError(e));

  return html`<li key=${e.id}>
    <label for=${"kind-" + e.id}>Kind</label>
    <select id=${"kind-" + e.id} @change=${(event: Event) => {
      e.kind = typed(event) as Kind;
      setExpenseServer(e, "kind");
    }}>
      ${KINDS.map((k) => html`<option value=${k} ?selected=${e.kind === k}>${k}</option>`)}
    </select>

    <label for=${"for-" + e.id}>What for</label>
    <input id=${"for-" + e.id} .value=${e.for}
      @input=${(event: Event) => { e.for = typed(event); setExpenseServer(e, "for"); }}
      @blur=${() => touchExpense(e, "for")} />
    ${forMessage && html`<span class="error">${forMessage}</span>`}

    ${car
      ? html`<label for=${"miles-" + e.id}>Miles</label>
        <input id=${"miles-" + e.id} inputmode="numeric" .value=${e.miles}
          @input=${(event: Event) => { e.miles = typed(event); setExpenseServer(e, "miles"); }}
          @blur=${() => touchExpense(e, "miles")} />
        <span>${money(milesCount(e.miles) * MILE_CENTS)}</span>
        ${milesMessage && html`<span class="error">${milesMessage}</span>`}`
      : html`<label for=${"amount-" + e.id}>Amount</label>
        <input id=${"amount-" + e.id} inputmode="decimal" .value=${e.amount}
          @input=${(event: Event) => { e.amount = typed(event); setExpenseServer(e, "amount"); }}
          @blur=${() => touchExpense(e, "amount")} />
        ${amountMessage && html`<span class="error">${amountMessage}</span>`}`}

    <button type="button" ?disabled=${claim.expenses.length === 1}
      @click=${() => removeExpense(e.id)}>Remove</button>
  </li>`;
}

function view() {
  const nameMessage = shown(claim, "name", nameError());
  const accountMessage = shown(claim, "account", accountError());
  const reasonMessage = shown(claim, "reason", reasonError());
  const total = claim.total;

  return html`
    <h1>Expense claim</h1>
    ${claim.sent && html`<p role="status">${claim.sent}</p>`}
    <form @submit=${(event: Event) => { event.preventDefault(); send(); }}>
      <fieldset ?disabled=${claim.sending}>
        <p>
          <label for="name">Your name</label>
          <input id="name" .value=${claim.name}
            @input=${(event: Event) => { claim.name = typed(event); setClaimServer("name"); }}
            @blur=${() => touchClaim("name")} />
          ${nameMessage && html`<span class="error">${nameMessage}</span>`}
        </p>
        <p>
          <label for="account">Account number</label>
          <input id="account" inputmode="numeric" .value=${claim.account}
            @input=${(event: Event) => { claim.account = typed(event); setClaimServer("account"); }}
            @blur=${() => touchClaim("account")} />
          ${accountMessage && html`<span class="error">${accountMessage}</span>`}
        </p>

        <ul aria-label="Expenses">
          ${claim.expenses.map(expenseRow)}
        </ul>
        <button type="button" @click=${addExpense}>Add an expense</button>

        <p>Total: ${money(total)}</p>

        ${total > REASON_ABOVE && html`<p>
          <label for="reason">Reason</label>
          <input id="reason" .value=${claim.reason}
            @input=${(event: Event) => { claim.reason = typed(event); setClaimServer("reason"); }}
            @blur=${() => touchClaim("reason")} />
          ${reasonMessage && html`<span class="error">${reasonMessage}</span>`}
        </p>`}

        ${claim.general && html`<p class="error">${claim.general}</p>`}
        <button type="submit" ?disabled=${claim.sending}>Send</button>
      </fieldset>
    </form>
  `;
}

const app = document.querySelector<HTMLDivElement>("#app")!;
onUpdate(claim, () => render(app, view()));
