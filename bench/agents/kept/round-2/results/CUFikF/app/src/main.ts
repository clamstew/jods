import { store } from "jods";
import { html, render } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type Expense = { id: number; kind: Kind; for: string; amount: string; miles: string };
type State = {
  name: string;
  account: string;
  reason: string;
  expenses: Expense[];
  nextId: number;
  // Field keys ("name", "account", "reason", "e3.for", ...) that the helper has left or Send has tried.
  touched: Record<string, boolean>;
  // Messages from the server, by field key. They stay until the field is changed or the claim is sent.
  errors: Record<string, string>;
  general: string; // server text that names no field, shown near Send
  status: string; // "Claim E-17 was sent"
  sending: boolean;
};
type Problem = { key: string; text: string };
type ServerBody = { number?: unknown; error?: unknown; errors?: unknown };

const MEALS_LIMIT = 4000; // $40.00 in cents
const REASON_LIMIT = 50000; // $500.00 in cents
const MILE_WORTH = 60; // $0.60 in cents

const state = store<State>({
  name: "",
  account: "",
  reason: "",
  expenses: [],
  nextId: 1,
  touched: {},
  errors: {},
  general: "",
  status: "",
  sending: false,
});
state.expenses = [newExpense()];

function newExpense(): Expense {
  const id = state.nextId;
  state.nextId = id + 1;
  return { id, kind: "Train", for: "", amount: "", miles: "" };
}

function keyOf(id: number, field: string): string {
  return `e${id}.${field}`;
}

// Dollars as text ("12", "12.5", "12.50") to cents. Null if the text is not in that form.
function parseCents(text: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

// The amount in cents if it is right, otherwise null.
function amountCents(e: Expense): number | null {
  const cents = parseCents(e.amount);
  if (cents === null || cents <= 0) return null;
  if (e.kind === "Meals" && cents > MEALS_LIMIT) return null;
  return cents;
}

// The miles if they are a whole number above 0, otherwise null.
function milesOf(e: Expense): number | null {
  const text = e.miles.trim();
  if (!/^\d+$/.test(text)) return null;
  const miles = Number(text);
  return miles > 0 ? miles : null;
}

// What an expense counts for in the total. A wrong or missing value counts as 0.
function valueCents(e: Expense): number {
  if (e.kind === "Car") {
    const miles = milesOf(e);
    return miles === null ? 0 : miles * MILE_WORTH;
  }
  return amountCents(e) ?? 0;
}

function total(): number {
  return state.expenses.reduce((sum, e) => sum + valueCents(e), 0);
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

// Every wrong field, in the order they appear on the page.
function problems(): Problem[] {
  const found: Problem[] = [];
  if (!state.name.trim()) found.push({ key: "name", text: "Please enter your name" });
  if (!/^\d{8,12}$/.test(state.account.trim())) {
    found.push({ key: "account", text: "Please enter 8 to 12 digits" });
  }
  for (const e of state.expenses) {
    if (!e.for.trim()) found.push({ key: keyOf(e.id, "for"), text: "Please say what it was for" });
    if (e.kind === "Car") {
      if (milesOf(e) === null) found.push({ key: keyOf(e.id, "miles"), text: "Please enter the miles" });
    } else {
      const cents = parseCents(e.amount);
      if (cents === null || cents <= 0) {
        found.push({ key: keyOf(e.id, "amount"), text: "Please enter an amount" });
      } else if (amountCents(e) === null) {
        found.push({ key: keyOf(e.id, "amount"), text: "Meals are at most $40.00" });
      }
    }
  }
  if (total() > REASON_LIMIT && !state.reason.trim()) {
    found.push({ key: "reason", text: "Please give a reason" });
  }
  return found;
}

// The message shown at a field: the server's text, or else the client's once the field was left.
function messageFor(key: string): string {
  if (state.errors[key]) return state.errors[key];
  if (!state.touched[key]) return "";
  return problems().find((p) => p.key === key)?.text ?? "";
}

function inputText(event: Event): string {
  return (event.target as unknown as { value: string }).value;
}

function patchExpense(id: number, patch: Partial<Expense>): void {
  const e = state.expenses.find((x) => x.id === id);
  if (e) Object.assign(e, patch);
}

function addExpense(): void {
  state.expenses.push(newExpense());
  draw();
}

function removeExpense(id: number): void {
  if (state.expenses.length < 2) return;
  const index = state.expenses.findIndex((x) => x.id === id);
  if (index >= 0) state.expenses.splice(index, 1);
  draw();
}

function textField(key: string, label: string, value: string, write: (text: string) => void) {
  const message = messageFor(key);
  return html`<div class="field">
    <label for=${key}>${label}</label>
    <input
      id=${key}
      .value=${value}
      ?readonly=${state.sending}
      aria-invalid=${message ? "true" : "false"}
      aria-describedby=${`${key}-msg`}
      @input=${(event: Event) => {
        write(inputText(event));
        state.errors[key] = "";
        draw();
      }}
      @blur=${() => {
        state.touched[key] = true;
        draw();
      }}
    />
    <p class="error" id=${`${key}-msg`}>${message}</p>
  </div>`;
}

function expenseRow(e: Expense) {
  const id = e.id;
  const car = e.kind === "Car";
  return html`<li key=${id}>
    <div class="row">
      <div class="field">
        <label for=${keyOf(id, "kind")}>Kind</label>
        <select
          id=${keyOf(id, "kind")}
          .value=${e.kind}
          ?disabled=${state.sending}
          @change=${(event: Event) => {
            patchExpense(id, { kind: inputText(event) as Kind });
            state.errors[keyOf(id, "kind")] = "";
            draw();
          }}
        >
          <option>Train</option>
          <option>Meals</option>
          <option>Material</option>
          <option>Car</option>
        </select>
      </div>
      ${textField(keyOf(id, "for"), "What for", e.for, (text) => patchExpense(id, { for: text }))}
    </div>
    <div class="row">
      ${car
        ? html`<div class="row">
            ${textField(keyOf(id, "miles"), "Miles", e.miles, (text) => patchExpense(id, { miles: text }))}
            <span class="worth">${money(valueCents(e))}</span>
          </div>`
        : textField(keyOf(id, "amount"), "Amount", e.amount, (text) => patchExpense(id, { amount: text }))}
      <button type="button" ?disabled=${state.sending || state.expenses.length < 2} @click=${() => removeExpense(id)}>
        Remove
      </button>
    </div>
  </li>`;
}

function view() {
  const sending = state.sending;
  return html`<h1>Expense claim</h1>
    <form @submit=${submit}>
      ${textField("name", "Your name", state.name, (text) => (state.name = text))}
      ${textField("account", "Account number", state.account, (text) => (state.account = text))}
      <ul aria-label="Expenses">${state.expenses.map(expenseRow)}</ul>
      <p><button type="button" ?disabled=${sending} @click=${addExpense}>Add an expense</button></p>
      ${total() > REASON_LIMIT
        ? textField("reason", "Reason", state.reason, (text) => (state.reason = text))
        : null}
      <p class="total" aria-live="polite">Total: ${money(total())}</p>
      <p><button type="submit" ?disabled=${sending}>Send</button></p>
      <p class="error" role="alert">${state.general}</p>
      <p role="status">${state.status}</p>
    </form>`;
}

function draw(): void {
  render(document.querySelector<HTMLElement>("#app")!, view());
}

function submit(event: Event): void {
  event.preventDefault();
  void send();
}

async function send(): Promise<void> {
  if (state.sending) return;
  state.status = "";

  const found = problems();
  if (found.length > 0) {
    for (const p of found) state.touched[p.key] = true;
    draw();
    document.getElementById(found[0].key)?.focus();
    return;
  }

  const payload = {
    name: state.name.trim(),
    account: state.account.trim(),
    expenses: state.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: milesOf(e) }
        : { kind: e.kind, for: e.for.trim(), amount: amountCents(e) }
    ),
    ...(total() > REASON_LIMIT ? { reason: state.reason.trim() } : {}),
  };

  state.errors = {};
  state.general = "";
  state.sending = true;
  draw();
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body: unknown = await response.json().catch(() => null);
    if (response.ok) sent(body);
    else refused(body);
  } catch {
    // Nothing is lost: the form keeps everything, so the helper can try again.
    state.general = "The claim could not be sent";
  } finally {
    state.sending = false;
    draw();
  }
}

function readBody(body: unknown): ServerBody {
  return (typeof body === "object" && body !== null ? body : {}) as ServerBody;
}

function sent(body: unknown): void {
  const data = readBody(body);
  const number = typeof data.number === "string" ? data.number : "";
  state.status = number ? `Claim ${number} was sent` : "The claim was sent";
  // The name and the account number stay; the rest starts as a new claim.
  state.expenses = [newExpense()];
  state.reason = "";
  state.touched = {};
  state.errors = {};
  state.general = "";
}

function refused(body: unknown): void {
  const data = readBody(body);
  const others: string[] = [];
  let named = 0;
  if (Array.isArray(data.errors)) {
    for (const item of data.errors as unknown[]) {
      const { field, expense, text } = (typeof item === "object" && item !== null ? item : {}) as {
        field?: unknown;
        expense?: unknown;
        text?: unknown;
      };
      if (typeof text !== "string") continue;
      const key = serverKey(field, expense);
      if (key) {
        state.errors[key] = text;
        named++;
      } else {
        others.push(text);
      }
    }
  }
  if (named === 0 && others.length === 0) {
    others.push(typeof data.error === "string" && data.error ? data.error : "The claim could not be sent");
  }
  state.general = others.join(" ");
}

// The field key the server means, if that field is on the page now. Otherwise null.
function serverKey(field: unknown, expense: unknown): string | null {
  if (field === "name" || field === "account") return field;
  if (field === "reason") return total() > REASON_LIMIT ? "reason" : null;
  if (field !== "kind" && field !== "for" && field !== "amount" && field !== "miles") return null;
  if (typeof expense !== "number" || !Number.isInteger(expense)) return null;
  const e = state.expenses[expense];
  if (!e) return null;
  const car = e.kind === "Car";
  if ((field === "amount" && car) || (field === "miles" && !car)) return null;
  return keyOf(e.id, field);
}

draw();
