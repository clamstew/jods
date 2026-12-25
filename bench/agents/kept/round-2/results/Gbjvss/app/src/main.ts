import { onUpdate, store } from "jods";
import { html, render } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type Expense = { id: number; kind: Kind; for: string; amount: string; miles: string };
type State = {
  name: string;
  account: string;
  reason: string;
  expenses: Expense[];
  // Field keys whose message may show after a blur or a Send press.
  shown: Record<string, boolean>;
  // Messages the server gave for a field, until the field changes or the claim is sent again.
  serverErrors: Record<string, string>;
  general: string; // shown near Send
  notice: string; // "Claim E-17 was sent"
  sending: boolean;
};
type ServerError = { field?: unknown; expense?: unknown; text?: unknown };

const KINDS: Kind[] = ["Train", "Meals", "Material", "Car"];
const MILE_CENTS = 60;
const MEALS_LIMIT = 4000;
const REASON_LIMIT = 50000;
const EXPENSE_FIELDS = ["kind", "for", "amount", "miles"];

let nextId = 1;
function newExpense(): Expense {
  return { id: nextId++, kind: "Train", for: "", amount: "", miles: "" };
}

const state = store<State>({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()],
  shown: {},
  serverErrors: {},
  general: "",
  notice: "",
  sending: false,
});

const app = document.querySelector<HTMLElement>("#app")!;

// Dollars as typed ("12", "12.5", "12.50") to cents. Undefined if wrong or not above 0.
function parseCents(text: string): number | undefined {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return undefined;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents > 0 ? cents : undefined;
}

function parseMiles(text: string): number | undefined {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return undefined;
  const miles = Number(trimmed);
  return miles > 0 ? miles : undefined;
}

// What an expense counts for the total. Wrong or missing counts as 0.
function expenseCents(e: Expense): number {
  if (e.kind === "Car") return (parseMiles(e.miles) ?? 0) * MILE_CENTS;
  const cents = parseCents(e.amount);
  if (cents === undefined || (e.kind === "Meals" && cents > MEALS_LIMIT)) return 0;
  return cents;
}

function totalCents(s: State): number {
  return s.expenses.reduce((sum, e) => sum + expenseCents(e), 0);
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

// All fields that are wrong right now, in page order, with their messages.
function problems(s: State): Map<string, string> {
  const found = new Map<string, string>();
  if (!s.name.trim()) found.set("name", "Please enter your name");
  if (!/^\d{8,12}$/.test(s.account.trim())) found.set("account", "Please enter 8 to 12 digits");
  for (const e of s.expenses) {
    if (!e.for.trim()) found.set(`${e.id}-for`, "Please say what it was for");
    if (e.kind === "Car") {
      if (parseMiles(e.miles) === undefined) found.set(`${e.id}-miles`, "Please enter the miles");
    } else {
      const cents = parseCents(e.amount);
      if (cents === undefined) found.set(`${e.id}-amount`, "Please enter an amount");
      else if (e.kind === "Meals" && cents > MEALS_LIMIT)
        found.set(`${e.id}-amount`, "Meals are at most $40.00");
    }
  }
  if (totalCents(s) > REASON_LIMIT && !s.reason.trim())
    found.set("reason", "Please give a reason");
  return found;
}

// The fields that are on the page right now.
function visibleKeys(s: State): Set<string> {
  const keys = new Set(["name", "account"]);
  for (const e of s.expenses) {
    keys.add(`${e.id}-kind`);
    keys.add(`${e.id}-for`);
    keys.add(e.kind === "Car" ? `${e.id}-miles` : `${e.id}-amount`);
  }
  if (totalCents(s) > REASON_LIMIT) keys.add("reason");
  return keys;
}

function claimBody(s: State): string {
  const expenses = s.expenses.map((e) =>
    e.kind === "Car"
      ? { kind: e.kind, for: e.for.trim(), miles: parseMiles(e.miles) }
      : { kind: e.kind, for: e.for.trim(), amount: parseCents(e.amount) }
  );
  return JSON.stringify({
    name: s.name.trim(),
    account: s.account.trim(),
    expenses,
    ...(totalCents(s) > REASON_LIMIT ? { reason: s.reason.trim() } : {}),
  });
}

// A text field: store what is typed, drop a server message for it, and drop its own message once it is right.
function typed(key: string, write: (text: string) => void) {
  return (event: Event) => {
    write((event.target as HTMLInputElement).value);
    delete state.serverErrors[key];
    if (!problems(state).has(key)) delete state.shown[key];
  };
}

// Leaving a field shows its message if it is wrong.
function left(key: string) {
  return () => {
    if (problems(state).has(key)) state.shown[key] = true;
  };
}

function addExpense(): void {
  state.expenses.push(newExpense());
}

function removeExpense(id: number): void {
  const index = state.expenses.findIndex((e) => e.id === id);
  if (index >= 0 && state.expenses.length > 1) state.expenses.splice(index, 1);
}

// The key of the field a server error is about, if it is one of ours.
function fieldKey(item: ServerError, ids: number[]): string | undefined {
  const field = typeof item?.field === "string" ? item.field : "";
  if (field === "name" || field === "account" || field === "reason") return field;
  if (
    EXPENSE_FIELDS.includes(field) &&
    typeof item?.expense === "number" &&
    Number.isInteger(item.expense) &&
    item.expense >= 0 &&
    item.expense < ids.length
  ) {
    return `${ids[item.expense]}-${field}`;
  }
  return undefined;
}

function resetForm(number: string): void {
  state.notice = number ? `Claim ${number} was sent` : "The claim was sent";
  state.reason = "";
  state.expenses = [newExpense()];
  state.shown = {};
  state.serverErrors = {};
  state.general = "";
}

function refuse(data: any, ids: number[]): void {
  const visible = visibleKeys(state);
  const list: ServerError[] = Array.isArray(data?.errors) ? data.errors : [];
  const general: string[] = [];
  let attached = 0;
  for (const item of list) {
    const text = typeof item?.text === "string" ? item.text : "";
    const key = fieldKey(item, ids);
    if (key !== undefined && visible.has(key) && text) {
      if (state.serverErrors[key] === undefined) state.serverErrors[key] = text;
      attached++;
    } else if (text) {
      general.push(text);
    }
  }
  if (general.length > 0) state.general = general.join(" ");
  else if (attached === 0)
    state.general =
      typeof data?.error === "string" && data.error ? data.error : "The claim could not be sent";
}

async function send(): Promise<void> {
  if (state.sending) return;
  state.notice = "";
  state.general = "";

  const found = problems(state);
  if (found.size > 0) {
    for (const key of found.keys()) state.shown[key] = true;
    setTimeout(() => app.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    return;
  }

  const ids = state.expenses.map((e) => e.id);
  const body = claimBody(state);
  state.serverErrors = {};
  state.sending = true;
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
    const data: any = await response.json().catch(() => null);
    if (response.ok) resetForm(typeof data?.number === "string" ? data.number : "");
    else refuse(data, ids);
  } catch {
    state.general = "The claim could not be sent";
  } finally {
    state.sending = false;
  }
}

function draw(): void {
  const found = problems(state);
  const shownMessage = (key: string): string | undefined =>
    state.serverErrors[key] ?? (state.shown[key] ? found.get(key) : undefined);
  const line = (key: string) => {
    const text = shownMessage(key);
    return text ? html`<p class="error" id=${key + "-error"}>${text}</p>` : null;
  };
  const invalid = (key: string) => (shownMessage(key) ? "true" : "false");
  const described = (key: string) => (shownMessage(key) ? key + "-error" : "");

  const expenseItem = (e: Expense) => {
    const k = (field: string) => `${e.id}-${field}`;
    const amountBlock =
      e.kind === "Car"
        ? html`<div class="field">
            <label for=${k("miles")}>Miles</label>
            <input
              id=${k("miles")}
              inputmode="numeric"
              .value=${e.miles}
              aria-invalid=${invalid(k("miles"))}
              aria-describedby=${described(k("miles"))}
              @input=${typed(k("miles"), (v) => (e.miles = v))}
              @blur=${left(k("miles"))}
            />
            <span class="worth">${money(expenseCents(e))}</span>
            ${line(k("miles"))}
          </div>`
        : html`<div class="field">
            <label for=${k("amount")}>Amount</label>
            <input
              id=${k("amount")}
              inputmode="decimal"
              .value=${e.amount}
              aria-invalid=${invalid(k("amount"))}
              aria-describedby=${described(k("amount"))}
              @input=${typed(k("amount"), (v) => (e.amount = v))}
              @blur=${left(k("amount"))}
            />
            ${line(k("amount"))}
          </div>`;
    return html`<li key=${e.id}>
      <div class="field">
        <label for=${k("kind")}>Kind</label>
        <select id=${k("kind")} @input=${typed(k("kind"), (v) => (e.kind = v as Kind))}>
          ${KINDS.map(
            (kind) => html`<option value=${kind} .selected=${e.kind === kind}>${kind}</option>`
          )}
        </select>
      </div>
      <div class="field">
        <label for=${k("for")}>What for</label>
        <input
          id=${k("for")}
          .value=${e.for}
          aria-invalid=${invalid(k("for"))}
          aria-describedby=${described(k("for"))}
          @input=${typed(k("for"), (v) => (e.for = v))}
          @blur=${left(k("for"))}
        />
        ${line(k("for"))}
      </div>
      ${amountBlock}
      <button ?disabled=${state.expenses.length === 1} @click=${() => removeExpense(e.id)}>
        Remove
      </button>
    </li>`;
  };

  const total = totalCents(state);
  render(
    app,
    html`<h1>Expense claim</h1>
      ${state.notice ? html`<p class="notice" role="status">${state.notice}</p>` : null}
      <div class="field">
        <label for="name">Your name</label>
        <input
          id="name"
          .value=${state.name}
          aria-invalid=${invalid("name")}
          aria-describedby=${described("name")}
          @input=${typed("name", (v) => (state.name = v))}
          @blur=${left("name")}
        />
        ${line("name")}
      </div>
      <div class="field">
        <label for="account">Account number</label>
        <input
          id="account"
          inputmode="numeric"
          .value=${state.account}
          aria-invalid=${invalid("account")}
          aria-describedby=${described("account")}
          @input=${typed("account", (v) => (state.account = v))}
          @blur=${left("account")}
        />
        ${line("account")}
      </div>
      <ul aria-label="Expenses">
        ${state.expenses.map(expenseItem)}
      </ul>
      <button @click=${addExpense}>Add an expense</button>
      <p class="total">Total: ${money(total)}</p>
      ${total > REASON_LIMIT
        ? html`<div class="field">
            <label for="reason">Reason</label>
            <input
              id="reason"
              .value=${state.reason}
              aria-invalid=${invalid("reason")}
              aria-describedby=${described("reason")}
              @input=${typed("reason", (v) => (state.reason = v))}
              @blur=${left("reason")}
            />
            ${line("reason")}
          </div>`
        : null}
      <div>
        <button ?disabled=${state.sending} @click=${send}>Send</button>
        ${state.general ? html`<p class="error" role="alert">${state.general}</p>` : null}
      </div>`
  );
}

onUpdate(state, draw);
