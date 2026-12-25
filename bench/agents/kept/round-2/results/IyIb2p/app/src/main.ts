import { onUpdate, store } from "jods";
import { html, render } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type Expense = { id: number; kind: Kind; for: string; amount: string; miles: string };

const kinds: Kind[] = ["Train", "Meals", "Material", "Car"];
const MEALS_LIMIT = 4000; // cents
const REASON_ABOVE = 50000; // cents
const MILE_CENTS = 60;

function blank(id: number): Expense {
  return { id, kind: "Train", for: "", amount: "", miles: "" };
}

// The form's data. Every change redraws the page.
const state = store({
  name: "",
  account: "",
  reason: "",
  nextId: 2,
  expenses: [blank(1)] as Expense[],
});

// Messages and flags of the page itself. Each change calls draw().
const ui = {
  touched: new Set<string>(), // fields that were left, or that Send checked
  serverErrors: {} as Record<string, string>, // field key -> text from the server
  general: [] as string[], // texts shown near Send
  sending: false,
  sent: "",
};

const app = document.querySelector<HTMLElement>("#app")!;

function draw(): void {
  render(app, view());
}

// Parses "12", "12.5", "12.50" into cents. Undefined when wrong.
function cents(text: string): number | undefined {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return undefined;
  const value = Number(match[1]) * 100 + Number((match[2] ?? "0").padEnd(2, "0"));
  return Number.isSafeInteger(value) ? value : undefined;
}

// Whole miles above 0. Undefined when wrong.
function miles(text: string): number | undefined {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return undefined;
  const value = Number(t);
  if (value <= 0 || !Number.isSafeInteger(value * MILE_CENTS)) return undefined;
  return value;
}

// The amount in cents of a non-car expense, if it is right.
function amountOf(e: Expense): number | undefined {
  const value = cents(e.amount);
  if (value === undefined || value <= 0) return undefined;
  if (e.kind === "Meals" && value > MEALS_LIMIT) return undefined;
  return value;
}

// What an expense is worth in cents, if it is right.
function worthOf(e: Expense): number | undefined {
  if (e.kind === "Car") {
    const count = miles(e.miles);
    return count === undefined ? undefined : count * MILE_CENTS;
  }
  return amountOf(e);
}

function totalCents(): number {
  return state.expenses.reduce((sum, e) => sum + (worthOf(e) ?? 0), 0);
}

function showReason(): boolean {
  return totalCents() > REASON_ABOVE;
}

function money(value: number): string {
  return `$${Math.floor(value / 100)}.${String(value % 100).padStart(2, "0")}`;
}

// The keys of the fields on the page, in order. Keys are also the element ids.
function shownKeys(): string[] {
  const keys = ["name", "account"];
  for (const e of state.expenses) {
    keys.push(`e${e.id}-kind`, `e${e.id}-for`, `e${e.id}-${e.kind === "Car" ? "miles" : "amount"}`);
  }
  if (showReason()) keys.push("reason");
  return keys;
}

// The message a field gets from the rules, or undefined when it is right.
function clientError(key: string): string | undefined {
  if (key === "name") return state.name.trim() ? undefined : "Please enter your name";
  if (key === "account") {
    return /^\d{8,12}$/.test(state.account.trim()) ? undefined : "Please enter 8 to 12 digits";
  }
  if (key === "reason") {
    return showReason() && !state.reason.trim() ? "Please give a reason" : undefined;
  }
  const match = /^e(\d+)-(\w+)$/.exec(key);
  if (!match) return undefined;
  const e = state.expenses.find((x) => x.id === Number(match[1]));
  if (!e) return undefined;
  const field = match[2];
  if (field === "for") return e.for.trim() ? undefined : "Please say what it was for";
  if (field === "miles" && e.kind === "Car") {
    return miles(e.miles) === undefined ? "Please enter the miles" : undefined;
  }
  if (field === "amount" && e.kind !== "Car") {
    if (amountOf(e) !== undefined) return undefined;
    if (e.kind === "Meals" && (cents(e.amount) ?? 0) > MEALS_LIMIT) return "Meals are at most $40.00";
    return "Please enter an amount";
  }
  return undefined;
}

// What is shown under a field: the server's text, or else the rule's text once the field was left.
function msgFor(key: string): string | undefined {
  return ui.serverErrors[key] ?? (ui.touched.has(key) ? clientError(key) : undefined);
}

function msg(key: string) {
  const text = msgFor(key);
  return text ? html`<p class="error">${text}</p>` : undefined;
}

function touch(key: string): void {
  ui.touched.add(key);
  draw();
}

// A change to a field: write the value, and drop the server's message for that field.
function edit(key: string, write: (value: string) => void) {
  return (event: Event) => {
    write((event.target as HTMLInputElement | HTMLSelectElement).value);
    delete ui.serverErrors[key];
    draw();
  };
}

function addExpense(): void {
  const id = state.nextId;
  state.nextId = id + 1;
  state.expenses.push(blank(id));
}

function removeExpense(id: number): void {
  if (state.expenses.length < 2) return;
  for (const key of Object.keys(ui.serverErrors)) {
    if (key.startsWith(`e${id}-`)) delete ui.serverErrors[key];
  }
  for (const key of [...ui.touched]) {
    if (key.startsWith(`e${id}-`)) ui.touched.delete(key);
  }
  state.expenses = state.expenses.filter((x) => x.id !== id);
}

// Maps one error of the server to a key on the page, if it names one.
function keyOf(item: any, ids: number[]): string | undefined {
  if (item?.field === "name" || item?.field === "account" || item?.field === "reason") return item.field;
  if (
    ["kind", "for", "amount", "miles"].includes(item?.field) &&
    typeof item.expense === "number" &&
    ids[item.expense] !== undefined
  ) {
    return `e${ids[item.expense]}-${item.field}`;
  }
  return undefined;
}

async function send(event: Event): Promise<void> {
  event.preventDefault();
  if (ui.sending) return;
  ui.sent = "";
  ui.general = [];

  const keys = shownKeys();
  for (const key of keys) ui.touched.add(key);
  const problems = keys.filter((key) => clientError(key) !== undefined);
  if (problems.length > 0) {
    draw();
    document.getElementById(problems[0])?.focus();
    return;
  }

  const ids = state.expenses.map((e) => e.id);
  const body: Record<string, unknown> = {
    name: state.name.trim(),
    account: state.account.trim(),
    expenses: state.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: miles(e.miles)! }
        : { kind: e.kind, for: e.for.trim(), amount: amountOf(e)! }
    ),
  };
  if (showReason()) body.reason = state.reason.trim();

  ui.sending = true;
  ui.serverErrors = {};
  draw();

  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data: any = await response.json().catch(() => undefined);

    if (response.ok && typeof data?.number === "string") {
      // Sent: keep the name and the account, start the rest as a new claim.
      const id = state.nextId;
      state.nextId = id + 1;
      state.reason = "";
      state.expenses = [blank(id)];
      ui.touched.clear();
      ui.serverErrors = {};
      ui.general = [];
      ui.sent = `Claim ${data.number} was sent`;
    } else {
      const list: any[] = Array.isArray(data?.errors) ? data.errors : [];
      const errors: Record<string, string> = {};
      const general: string[] = [];
      for (const item of list) {
        const text = typeof item?.text === "string" ? item.text : "The claim could not be sent";
        const key = keyOf(item, ids);
        if (key !== undefined && shownKeys().includes(key)) errors[key] = text;
        else general.push(text);
      }
      if (list.length === 0) {
        general.push(typeof data?.error === "string" ? data.error : "The claim could not be sent");
      }
      ui.serverErrors = errors;
      ui.general = general;
    }
  } catch {
    ui.general = ["The claim could not be sent"];
  } finally {
    ui.sending = false;
    draw();
  }
}

function expenseView(e: Expense) {
  const car = e.kind === "Car";
  const kindKey = `e${e.id}-kind`;
  const forKey = `e${e.id}-for`;
  const amountKey = `e${e.id}-amount`;
  const milesKey = `e${e.id}-miles`;
  return html`<li key=${e.id}>
    <div class="field">
      <label for=${kindKey}>Kind</label>
      <select id=${kindKey} @change=${edit(kindKey, (v) => (e.kind = v as Kind))}>
        ${kinds.map((k) => html`<option value=${k} ?selected=${e.kind === k}>${k}</option>`)}
      </select>
      ${msg(kindKey)}
    </div>
    <div class="field">
      <label for=${forKey}>What for</label>
      <input id=${forKey} .value=${e.for} @input=${edit(forKey, (v) => (e.for = v))} @blur=${() => touch(forKey)} />
      ${msg(forKey)}
    </div>
    ${car
      ? html`<div class="field">
          <label for=${milesKey}>Miles</label>
          <input id=${milesKey} inputmode="numeric" .value=${e.miles} @input=${edit(milesKey, (v) => (e.miles = v))} @blur=${() => touch(milesKey)} />
          <span class="worth">${money(worthOf(e) ?? 0)}</span>
          ${msg(milesKey)}
        </div>`
      : html`<div class="field">
          <label for=${amountKey}>Amount</label>
          <input id=${amountKey} inputmode="decimal" .value=${e.amount} @input=${edit(amountKey, (v) => (e.amount = v))} @blur=${() => touch(amountKey)} />
          ${msg(amountKey)}
        </div>`}
    <button type="button" ?disabled=${state.expenses.length < 2} @click=${() => removeExpense(e.id)}>Remove</button>
  </li>`;
}

function view() {
  const total = totalCents();
  return html`
    <h1>Expense claim</h1>
    <form @submit=${send} novalidate>
      <fieldset ?disabled=${ui.sending}>
        <div class="field">
          <label for="name">Your name</label>
          <input id="name" .value=${state.name} @input=${edit("name", (v) => (state.name = v))} @blur=${() => touch("name")} />
          ${msg("name")}
        </div>
        <div class="field">
          <label for="account">Account number</label>
          <input id="account" inputmode="numeric" .value=${state.account} @input=${edit("account", (v) => (state.account = v))} @blur=${() => touch("account")} />
          ${msg("account")}
        </div>

        <ul aria-label="Expenses">
          ${state.expenses.map((e) => expenseView(e))}
        </ul>
        <button type="button" @click=${addExpense}>Add an expense</button>

        <p class="total">Total: ${money(total)}</p>

        ${showReason()
          ? html`<div class="field">
              <label for="reason">Reason</label>
              <input id="reason" .value=${state.reason} @input=${edit("reason", (v) => (state.reason = v))} @blur=${() => touch("reason")} />
              ${msg("reason")}
            </div>`
          : undefined}

        ${ui.sent ? html`<p class="ok">${ui.sent}</p>` : undefined}
        ${ui.general.map((text) => html`<p class="error">${text}</p>`)}
        <button type="submit" ?disabled=${ui.sending}>Send</button>
      </fieldset>
    </form>
  `;
}

onUpdate(state, (_) => draw());
