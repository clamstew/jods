import { store } from "jods";
import { html, render } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type Expense = { id: number; kind: Kind; for: string; amount: string; miles: string };
type Field = { key: string; error?: string };

// All money is kept in cents, so sums are exact.
const MILE_CENTS = 60;
const MEALS_LIMIT_CENTS = 4000;
const REASON_ABOVE_CENTS = 50000;
const DEFAULT_FAILURE = "The claim could not be sent";

let nextId = 1;
function newExpense(): Expense {
  return { id: nextId++, kind: "Train", for: "", amount: "", miles: "" };
}

// Field keys are the ids of the inputs: "name", "account", "reason", or "kind-<id>", "for-<id>", "value-<id>".
// Expenses are keyed by id, not by position, so messages stay with their own expense.
const state = store({
  name: "",
  account: "",
  expenses: [newExpense()],
  reason: "",
  touched: {} as Record<string, boolean>, // fields that were left, or that Send tried to check
  server: {} as Record<string, string>, // messages from the server, until the field changes
  sending: false,
  notice: "", // text near Send
});

const money = (cents: number) => `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;

// "12", "12.5" and "12.50" are fine. Anything else is null.
function parseCents(text: string): number | null {
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

// Whole miles above 0, or null.
function milesOf(e: Expense): number | null {
  const text = e.miles.trim();
  const miles = /^\d{1,12}$/.test(text) ? Number(text) : 0;
  return miles > 0 ? miles : null;
}

function valueError(e: Expense): string | undefined {
  if (e.kind === "Car") return milesOf(e) === null ? "Please enter the miles" : undefined;
  const cents = parseCents(e.amount);
  if (cents === null || cents <= 0) return "Please enter an amount";
  if (e.kind === "Meals" && cents > MEALS_LIMIT_CENTS) return "Meals are at most $40.00";
  return undefined;
}

// What an expense counts for in the total. A wrong or missing amount counts as 0.
function worthCents(e: Expense): number {
  if (valueError(e)) return 0;
  if (e.kind === "Car") return (milesOf(e) ?? 0) * MILE_CENTS;
  return parseCents(e.amount) ?? 0;
}

function totalCents(): number {
  return state.expenses.reduce((sum, e) => sum + worthCents(e), 0);
}

// The fields on the page now, in reading order, with their own rule-based error.
function fields(): Field[] {
  const list: Field[] = [
    { key: "name", error: state.name.trim() ? undefined : "Please enter your name" },
    {
      key: "account",
      error: /^\d{8,12}$/.test(state.account.trim()) ? undefined : "Please enter 8 to 12 digits",
    },
  ];
  for (const e of state.expenses) {
    list.push(
      { key: `kind-${e.id}` },
      { key: `for-${e.id}`, error: e.for.trim() ? undefined : "Please say what it was for" },
      { key: `value-${e.id}`, error: valueError(e) },
    );
  }
  if (totalCents() > REASON_ABOVE_CENTS) {
    list.push({ key: "reason", error: state.reason.trim() ? undefined : "Please give a reason" });
  }
  return list;
}

function without<T>(map: Record<string, T>, key: string): Record<string, T> {
  const copy = { ...map };
  delete copy[key];
  return copy;
}

// Typing: the value goes into the state, and a server message for this field goes away.
function typed(key: string, write: (value: string) => void) {
  return (event: Event) => {
    write((event.target as HTMLInputElement).value);
    if (state.server[key]) state.server = without(state.server, key);
  };
}

// Leaving a field: from now on its message shows while it is wrong.
function left(key: string) {
  return () => {
    state.touched = { ...state.touched, [key]: true };
  };
}

function changeKind(e: Expense, valueId: string, event: Event) {
  e.kind = (event.target as HTMLSelectElement).value as Kind;
  // The field under this id is now a different one (amount or miles), so it starts fresh.
  state.touched = without(state.touched, valueId);
  state.server = without(state.server, valueId);
}

function add() {
  state.expenses.push(newExpense());
}

function remove(id: number) {
  if (state.expenses.length > 1) state.expenses = state.expenses.filter((e) => e.id !== id);
}

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

// Turns a field name from the server into a field key. "expense" is the place in the list, from 0.
function keyFor(field: unknown, index: unknown, ids: number[]): string | undefined {
  if (field === "name" || field === "account" || field === "reason") return field;
  if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= ids.length) {
    return undefined;
  }
  const id = ids[index];
  if (field === "kind" || field === "for") return `${field}-${id}`;
  if (field === "amount" || field === "miles") return `value-${id}`;
  return undefined;
}

function refuse(data: Record<string, unknown>, ids: number[]) {
  const current = fields();
  const placed: Record<string, string> = {};
  const loose: string[] = [];
  const items: unknown[] = Array.isArray(data.errors) ? data.errors : [];
  for (const item of items) {
    const { field, expense, text } = asRecord(item);
    if (typeof text !== "string") continue;
    const key = keyFor(field, expense, ids);
    if (key && current.some((f) => f.key === key)) {
      placed[key] = placed[key] ? `${placed[key]} ${text}` : text;
    } else {
      loose.push(text);
    }
  }
  state.server = placed;
  if (loose.length) {
    state.notice = loose.join(" ");
  } else if (Object.keys(placed).length === 0) {
    state.notice = typeof data.error === "string" && data.error ? data.error : DEFAULT_FAILURE;
  }
}

async function send(event: Event) {
  event.preventDefault();
  if (state.sending) return;

  const list = fields();
  state.notice = "";

  if (list.some((f) => f.error)) {
    // Show the messages of all wrong fields, and focus the first of them.
    const touched = { ...state.touched };
    for (const f of list) if (f.error) touched[f.key] = true;
    state.touched = touched;
    const first = list.find((f) => f.error || state.server[f.key]);
    if (first) document.getElementById(first.key)?.focus();
    return;
  }

  const ids = state.expenses.map((e) => e.id);
  const body = JSON.stringify({
    name: state.name.trim(),
    account: state.account.trim(),
    expenses: state.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: milesOf(e) ?? 0 }
        : { kind: e.kind, for: e.for.trim(), amount: parseCents(e.amount) ?? 0 },
    ),
    ...(totalCents() > REASON_ABOVE_CENTS ? { reason: state.reason.trim() } : {}),
  });

  state.server = {};
  state.sending = true;
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
    const data = asRecord(await response.json().catch(() => null));
    if (response.ok) {
      const number = typeof data.number === "string" ? ` ${data.number}` : "";
      // Name and account stay. The rest is as in a new claim.
      state.expenses = [newExpense()];
      state.reason = "";
      state.touched = {};
      state.server = {};
      state.notice = `Claim${number} was sent`;
    } else {
      refuse(data, ids);
    }
  } catch {
    state.notice = DEFAULT_FAILURE;
  } finally {
    state.sending = false;
  }
}

function view() {
  const list = fields();
  const errors: Record<string, string | undefined> = {};
  for (const f of list) errors[f.key] = f.error;

  // A server message wins. Otherwise the rule message shows once the field was left.
  const message = (key: string) =>
    state.server[key] || (state.touched[key] ? errors[key] : undefined);
  const note = (key: string) => {
    const text = message(key);
    return text ? html`<p class="error" role="alert">${text}</p>` : null;
  };

  const total = totalCents();

  const expenseView = (e: Expense) => {
    const kindId = `kind-${e.id}`;
    const forId = `for-${e.id}`;
    const valueId = `value-${e.id}`;
    return html`<li key=${e.id}>
      <div class="field">
        <label for=${kindId}>Kind</label>
        <select id=${kindId} .value=${e.kind} @change=${(event: Event) => changeKind(e, valueId, event)}>
          <option>Train</option>
          <option>Meals</option>
          <option>Material</option>
          <option>Car</option>
        </select>
      </div>
      <div class="field">
        <label for=${forId}>What for</label>
        <input id=${forId} .value=${e.for} @input=${typed(forId, (v) => (e.for = v))} @blur=${left(forId)} />
        ${note(forId)}
      </div>
      ${e.kind === "Car"
        ? html`<div class="field">
            <label for=${valueId}>Miles</label>
            <input id=${valueId} inputmode="numeric" .value=${e.miles} @input=${typed(valueId, (v) => (e.miles = v))} @blur=${left(valueId)} />
            <span class="worth">${money(worthCents(e))}</span>
            ${note(valueId)}
          </div>`
        : html`<div class="field">
            <label for=${valueId}>Amount</label>
            <input id=${valueId} inputmode="decimal" .value=${e.amount} @input=${typed(valueId, (v) => (e.amount = v))} @blur=${left(valueId)} />
            ${note(valueId)}
          </div>`}
      <button type="button" ?disabled=${state.expenses.length === 1} @click=${() => remove(e.id)}>Remove</button>
    </li>`;
  };

  return html`
    <h1>Expense claim</h1>
    <form novalidate @submit=${send}>
      <fieldset ?disabled=${state.sending}>
        <div class="field">
          <label for="name">Your name</label>
          <input id="name" .value=${state.name} @input=${typed("name", (v) => (state.name = v))} @blur=${left("name")} />
          ${note("name")}
        </div>
        <div class="field">
          <label for="account">Account number</label>
          <input id="account" inputmode="numeric" .value=${state.account} @input=${typed("account", (v) => (state.account = v))} @blur=${left("account")} />
          ${note("account")}
        </div>
        <ul aria-label="Expenses">${state.expenses.map(expenseView)}</ul>
        <button type="button" @click=${add}>Add an expense</button>
        <p class="total">Total: ${money(total)}</p>
        ${total > REASON_ABOVE_CENTS
          ? html`<div class="field">
              <label for="reason">Reason</label>
              <input id="reason" .value=${state.reason} @input=${typed("reason", (v) => (state.reason = v))} @blur=${left("reason")} />
              ${note("reason")}
            </div>`
          : null}
      </fieldset>
      <button type="submit" ?disabled=${state.sending}>Send</button>
      <p role="status">${state.notice}</p>
    </form>
  `;
}

const app = document.querySelector<HTMLDivElement>("#app")!;

function draw() {
  render(app, view());
}

// Runs now, and after each change the page reads.
state.subscribe(draw);
