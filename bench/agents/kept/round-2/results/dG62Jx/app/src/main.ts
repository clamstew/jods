import { store } from "jods";
import { html, render } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type Expense = { id: number; kind: Kind; for: string; amount: string; miles: string };
// A message from the server, with the key of the field it belongs to.
type Problem = { key: string; text: string };

const COULD_NOT_SEND = "The claim could not be sent";
const MILE_CENTS = 60;
const MEALS_LIMIT = 4000; // $40.00 in cents
const REASON_LIMIT = 50000; // $500.00 in cents
const EXPENSE_FIELDS = ["kind", "for", "amount", "miles"];

let nextId = 1;
function newExpense(): Expense {
  return { id: nextId++, kind: "Train", for: "", amount: "", miles: "" };
}

const state = store({
  name: "",
  account: "",
  expenses: [newExpense()],
  reason: "",
  // Keys of the fields whose own check is shown: set when someone leaves the field, or by Send.
  shown: [] as string[],
  // Messages from the server, each at its field.
  server: [] as Problem[],
  // Messages from the server that name no field, shown near Send.
  general: [] as string[],
  sent: "",
  sending: false,
});

// ---- Values and checks ----

// "12", "12.5", "12.50" -> cents; anything else, or zero, is null.
function parseCents(text: string): number | null {
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents > 0 ? cents : null;
}

// Whole miles above zero, or null.
function parseMiles(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,9}$/.test(trimmed)) return null;
  const miles = Number(trimmed);
  return miles > 0 ? miles : null;
}

// What an expense counts for in the total. A wrong or missing amount counts as 0.
function expenseCents(e: Expense): number {
  if (e.kind === "Car") return (parseMiles(e.miles) ?? 0) * MILE_CENTS;
  const cents = parseCents(e.amount) ?? 0;
  return e.kind === "Meals" && cents > MEALS_LIMIT ? 0 : cents;
}

function totalCents(): number {
  return state.expenses.reduce((sum, e) => sum + expenseCents(e), 0);
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

// Every wrong field that is shown, in page order, with its message.
function checkAll(): Record<string, string> {
  const errors: Record<string, string> = {};
  if (state.name.trim() === "") errors.name = "Please enter your name";
  if (!/^\d{8,12}$/.test(state.account.trim())) errors.account = "Please enter 8 to 12 digits";
  for (const e of state.expenses) {
    if (e.for.trim() === "") errors[`e${e.id}.for`] = "Please say what it was for";
    if (e.kind === "Car") {
      if (parseMiles(e.miles) === null) errors[`e${e.id}.miles`] = "Please enter the miles";
    } else {
      const cents = parseCents(e.amount);
      if (cents === null) errors[`e${e.id}.amount`] = "Please enter an amount";
      else if (e.kind === "Meals" && cents > MEALS_LIMIT) {
        errors[`e${e.id}.amount`] = "Meals are at most $40.00";
      }
    }
  }
  if (totalCents() > REASON_LIMIT && state.reason.trim() === "") {
    errors.reason = "Please give a reason";
  }
  return errors;
}

// The keys of the fields on the page right now.
function visibleKeys(): string[] {
  const keys = ["name", "account"];
  for (const e of state.expenses) {
    keys.push(`e${e.id}.kind`, `e${e.id}.for`, `e${e.id}.${e.kind === "Car" ? "miles" : "amount"}`);
  }
  if (totalCents() > REASON_LIMIT) keys.push("reason");
  return keys;
}

// ---- Messages ----

function setShown(key: string, on: boolean) {
  state.shown = state.shown.filter((k) => k !== key).concat(on ? [key] : []);
}

// The message at a field: its own check if it is shown and wrong, else the server's text.
function messageFor(key: string): string {
  if (state.shown.includes(key)) {
    const error = checkAll()[key];
    if (error) return error;
  }
  return state.server.find((p) => p.key === key)?.text ?? "";
}

// Someone left the field: show its message if it is wrong.
function left(key: string) {
  setShown(key, Boolean(checkAll()[key]));
}

// Someone changed the field: a server message goes away. A shown message follows the field.
function edited(key: string) {
  state.server = state.server.filter((p) => p.key !== key);
  if (state.shown.includes(key)) setShown(key, Boolean(checkAll()[key]));
}

// Maps a server error to a field key, or null if it names none we can show.
function fieldKey(field: unknown, expense: unknown, ids: number[]): string | null {
  if (field === "name" || field === "account" || field === "reason") return field;
  if (typeof field !== "string" || !EXPENSE_FIELDS.includes(field)) return null;
  if (typeof expense !== "number" || !Number.isInteger(expense)) return null;
  if (expense < 0 || expense >= ids.length) return null;
  return `e${ids[expense]}.${field}`;
}

function showRefusal(data: unknown, ids: number[]) {
  const body = (data ?? {}) as { error?: unknown; errors?: unknown };
  const items: unknown[] = Array.isArray(body.errors) ? body.errors : [];
  const server: Problem[] = [];
  const general: string[] = [];
  for (const item of items) {
    const { field, expense, text } = (item ?? {}) as {
      field?: unknown;
      expense?: unknown;
      text?: unknown;
    };
    const message = typeof text === "string" && text !== "" ? text : COULD_NOT_SEND;
    const key = fieldKey(field, expense, ids);
    if (key) server.push({ key, text: message });
    else general.push(message);
  }
  if (server.length === 0 && general.length === 0) {
    general.push(typeof body.error === "string" && body.error !== "" ? body.error : COULD_NOT_SEND);
  }
  state.server = server;
  state.general = general;
}

// ---- Actions ----

function fieldValue(event: Event): string {
  return (event.target as HTMLInputElement | HTMLSelectElement).value;
}

function addExpense() {
  state.expenses.push(newExpense());
}

function removeExpense(id: number) {
  if (state.expenses.length === 1) return;
  const prefix = `e${id}.`;
  state.expenses = state.expenses.filter((e) => e.id !== id);
  state.shown = state.shown.filter((k) => !k.startsWith(prefix));
  state.server = state.server.filter((p) => !p.key.startsWith(prefix));
}

function focusField(key: string) {
  setTimeout(() => {
    document.querySelector<HTMLElement>(`[data-field="${key}"]`)?.focus();
  }, 0);
}

async function send() {
  if (state.sending) return;
  state.general = [];
  state.sent = "";

  const errors = checkAll();
  const keys = Object.keys(errors);
  if (keys.length > 0) {
    state.shown = state.shown.filter((k) => !keys.includes(k)).concat(keys);
    focusField(keys[0]);
    return;
  }

  state.server = [];
  state.sending = true;
  const ids = state.expenses.map((e) => e.id);
  const body = {
    name: state.name.trim(),
    account: state.account.trim(),
    expenses: state.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: parseMiles(e.miles) ?? 0 }
        : { kind: e.kind, for: e.for.trim(), amount: parseCents(e.amount) ?? 0 }
    ),
    ...(totalCents() > REASON_LIMIT ? { reason: state.reason.trim() } : {}),
  };

  let response: Response;
  try {
    response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    state.sending = false;
    state.general = [COULD_NOT_SEND];
    return;
  }
  const data: unknown = await response.json().catch(() => null);
  state.sending = false;

  const claimNumber = (data as { number?: unknown } | null)?.number;
  if (response.ok && typeof claimNumber === "string") {
    // The name and the account stay; the rest is as in a new claim.
    state.expenses = [newExpense()];
    state.reason = "";
    state.sent = `Claim ${claimNumber} was sent`;
  } else {
    showRefusal(data, ids);
  }
}

// ---- Page ----

function fieldMessage(key: string) {
  const text = messageFor(key);
  return text ? html`<p class="error">${text}</p>` : null;
}

function reasonField() {
  return html`
    <label>Reason
      <input
        .value=${state.reason}
        data-field="reason"
        @input=${(ev: Event) => {
          state.reason = fieldValue(ev);
          edited("reason");
        }}
        @blur=${() => left("reason")}
      />
    </label>
    ${fieldMessage("reason")}
  `;
}

function expenseRow(e: Expense) {
  const keyOf = (field: string) => `e${e.id}.${field}`;
  const car = e.kind === "Car";
  return html`
    <li key=${e.id}>
      <label>Kind
        <select
          data-field=${keyOf("kind")}
          @change=${(ev: Event) => {
            e.kind = fieldValue(ev) as Kind;
            // The amount and the miles are different fields; a new one starts unchecked.
            setShown(keyOf("amount"), false);
            setShown(keyOf("miles"), false);
          }}
        >
          <option value="Train" ?selected=${e.kind === "Train"}>Train</option>
          <option value="Meals" ?selected=${e.kind === "Meals"}>Meals</option>
          <option value="Material" ?selected=${e.kind === "Material"}>Material</option>
          <option value="Car" ?selected=${e.kind === "Car"}>Car</option>
        </select>
      </label>
      <label>What for
        <input
          .value=${e.for}
          data-field=${keyOf("for")}
          @input=${(ev: Event) => {
            e.for = fieldValue(ev);
            edited(keyOf("for"));
          }}
          @blur=${() => left(keyOf("for"))}
        />
      </label>
      ${fieldMessage(keyOf("for"))}
      ${car
        ? html`
            <label>Miles
              <input
                .value=${e.miles}
                data-field=${keyOf("miles")}
                inputmode="numeric"
                @input=${(ev: Event) => {
                  e.miles = fieldValue(ev);
                  edited(keyOf("miles"));
                }}
                @blur=${() => left(keyOf("miles"))}
              />
            </label>
            <span class="worth">${money(expenseCents(e))}</span>
            ${fieldMessage(keyOf("miles"))}
          `
        : html`
            <label>Amount
              <input
                .value=${e.amount}
                data-field=${keyOf("amount")}
                inputmode="decimal"
                @input=${(ev: Event) => {
                  e.amount = fieldValue(ev);
                  edited(keyOf("amount"));
                }}
                @blur=${() => left(keyOf("amount"))}
              />
            </label>
            ${fieldMessage(keyOf("amount"))}
          `}
      <button type="button" ?disabled=${state.expenses.length === 1} @click=${() => removeExpense(e.id)}>Remove</button>
    </li>
  `;
}

function view() {
  const total = totalCents();
  const visible = visibleKeys();
  // Server messages for fields that are not on the page show near Send.
  const notes = [
    ...state.general,
    ...state.server.filter((p) => !visible.includes(p.key)).map((p) => p.text),
  ];
  return html`
    <main>
      <h1>Expense claim</h1>
      <label>Your name
        <input
          .value=${state.name}
          data-field="name"
          @input=${(ev: Event) => {
            state.name = fieldValue(ev);
            edited("name");
          }}
          @blur=${() => left("name")}
        />
      </label>
      ${fieldMessage("name")}
      <label>Account number
        <input
          .value=${state.account}
          data-field="account"
          inputmode="numeric"
          @input=${(ev: Event) => {
            state.account = fieldValue(ev);
            edited("account");
          }}
          @blur=${() => left("account")}
        />
      </label>
      ${fieldMessage("account")}

      <ul aria-label="Expenses">
        ${state.expenses.map((e) => expenseRow(e))}
      </ul>
      <p><button type="button" @click=${addExpense}>Add an expense</button></p>

      <p class="total">Total: ${money(total)}</p>
      ${total > REASON_LIMIT ? reasonField() : null}

      <p><button type="button" ?disabled=${state.sending} @click=${send}>Send</button></p>
      ${notes.map((text) => html`<p class="error">${text}</p>`)}
      ${state.sent ? html`<p class="sent">${state.sent}</p>` : null}
    </main>
  `;
}

const app = document.querySelector<HTMLElement>("#app")!;
state.subscribe(() => render(app, view()));
