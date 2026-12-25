import { store } from "jods";
import { html, render } from "jods/html";

// ---------- Types and state ----------

type Kind = "Train" | "Meals" | "Material" | "Car";
type Field = "for" | "amount" | "miles";
type Target = "name" | "account" | "reason" | Field;

type Expense = {
  id: number;
  kind: Kind;
  for: string;
  amount: string;
  miles: string;
  // Shown once the field was left wrong (or Send was pressed), until it is right.
  shown: { for: boolean; amount: boolean; miles: boolean };
  // Messages from the server, kept until the field changes or Send is pressed again.
  server: { for: string; amount: string; miles: string };
};

type ErrorItem = { field?: unknown; expense?: unknown; text?: unknown };
type Answer = { number?: unknown; error?: unknown; errors?: ErrorItem[] };

let nextId = 1;

function newExpense(): Expense {
  return {
    id: nextId++,
    kind: "Train",
    for: "",
    amount: "",
    miles: "",
    shown: { for: false, amount: false, miles: false },
    server: { for: "", amount: "", miles: "" },
  };
}

const form = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()],
  shown: { name: false, account: false, reason: false },
  server: { name: "", account: "", reason: "" },
  general: [] as string[], // server messages with no field, shown near Send
  status: "",
  sending: false,
});

const MEALS_LIMIT = 4000; // cents
const REASON_LIMIT = 50000; // cents
const MILE = 60; // cents

const TARGETS = new Map<string, Target>([
  ["name", "name"],
  ["your name", "name"],
  ["account", "account"],
  ["account number", "account"],
  ["reason", "reason"],
  ["for", "for"],
  ["what for", "for"],
  ["amount", "amount"],
  ["miles", "miles"],
]);

// ---------- Rules ----------

function nameError(name: string): string | null {
  return name.trim() ? null : "Please enter your name";
}

function accountError(account: string): string | null {
  return /^\d{8,12}$/.test(account.trim()) ? null : "Please enter 8 to 12 digits";
}

function reasonError(reason: string): string | null {
  return reason.trim() ? null : "Please give a reason";
}

function forError(e: Expense): string | null {
  return e.for.trim() ? null : "Please say what it was for";
}

// Dollars and cents as text: "12", "12.5", "12.50". Converts to cents.
function cents(text: string): number {
  const [dollars, fraction = ""] = text.trim().split(".");
  return Number(dollars) * 100 + Number((fraction + "00").slice(0, 2));
}

function amountError(e: Expense): string | null {
  const text = e.amount.trim();
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(text) || cents(text) <= 0) {
    return "Please enter an amount";
  }
  if (e.kind === "Meals" && cents(text) > MEALS_LIMIT) return "Meals are at most $40.00";
  return null;
}

function milesError(e: Expense): string | null {
  const text = e.miles.trim();
  return /^\d+$/.test(text) && Number(text) > 0 ? null : "Please enter the miles";
}

// Which fields an expense shows: a car has miles, the other kinds an amount.
function fieldsOf(e: Expense): Field[] {
  return ["for", e.kind === "Car" ? "miles" : "amount"];
}

function errorFor(e: Expense, f: Field): string | null {
  if (f === "for") return forError(e);
  if (f === "amount") return amountError(e);
  return milesError(e);
}

// What an expense is worth in cents. A wrong or missing value counts as 0.
function worth(e: Expense): number {
  if (e.kind === "Car") return milesError(e) ? 0 : Number(e.miles.trim()) * MILE;
  return amountError(e) ? 0 : cents(e.amount);
}

function totalCents(): number {
  return form.expenses.reduce((sum, e) => sum + worth(e), 0);
}

function reasonVisible(): boolean {
  return totalCents() > REASON_LIMIT;
}

function money(c: number): string {
  return `$${Math.floor(c / 100)}.${String(c % 100).padStart(2, "0")}`;
}

// ---------- Messages ----------

function topError(f: "name" | "account" | "reason"): string | null {
  if (f === "name") return nameError(form.name);
  if (f === "account") return accountError(form.account);
  return reasonVisible() ? reasonError(form.reason) : null;
}

function topMessage(f: "name" | "account" | "reason"): string {
  const local = form.shown[f] ? topError(f) : null;
  return local ?? form.server[f];
}

function expenseMessage(e: Expense, f: Field): string {
  const local = e.shown[f] ? errorFor(e, f) : null;
  return local ?? e.server[f];
}

// A message goes away as soon as its field is right.
function settle(): void {
  for (const e of form.expenses) {
    for (const f of fieldsOf(e)) {
      if (e.shown[f] && !errorFor(e, f)) e.shown[f] = false;
    }
  }
  for (const f of ["name", "account"] as const) {
    if (form.shown[f] && !topError(f)) form.shown[f] = false;
  }
  if (form.shown.reason && (!reasonVisible() || !reasonError(form.reason))) {
    form.shown.reason = false;
  }
}

function clearServer(): void {
  form.server.name = "";
  form.server.account = "";
  form.server.reason = "";
  for (const e of form.expenses) {
    e.server.for = "";
    e.server.amount = "";
    e.server.miles = "";
  }
}

function fieldId(e: Expense, f: Field): string {
  return `${f}-${e.id}`;
}

// ---------- Actions ----------

function addExpense(): void {
  form.expenses.push(newExpense());
  settle();
}

function removeExpense(id: number): void {
  if (form.expenses.length < 2) return;
  form.expenses = form.expenses.filter((e) => e.id !== id);
  settle();
}

async function send(): Promise<void> {
  if (form.sending) return;
  form.general = [];
  form.status = "";

  // Show the messages of all wrong fields; focus the first one in page order.
  const wrong: string[] = [];
  if (nameError(form.name)) {
    form.shown.name = true;
    wrong.push("name");
  }
  if (accountError(form.account)) {
    form.shown.account = true;
    wrong.push("account");
  }
  for (const e of form.expenses) {
    for (const f of fieldsOf(e)) {
      if (errorFor(e, f)) {
        e.shown[f] = true;
        wrong.push(fieldId(e, f));
      }
    }
  }
  if (reasonVisible() && reasonError(form.reason)) {
    form.shown.reason = true;
    wrong.push("reason");
  }
  if (wrong.length > 0) {
    paint();
    document.getElementById(wrong[0])?.focus();
    return;
  }

  // Ids of the expenses in the order they are sent, so server errors stay with their expense.
  const ids = form.expenses.map((e) => e.id);
  const body = {
    name: form.name.trim(),
    account: form.account.trim(),
    expenses: form.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: Number(e.miles.trim()) }
        : { kind: e.kind, for: e.for.trim(), amount: cents(e.amount) }
    ),
    ...(reasonVisible() ? { reason: form.reason.trim() } : {}),
  };

  clearServer();
  form.sending = true;
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = ((await response.json().catch(() => null)) ?? {}) as Answer;
    if (response.ok) finish(data);
    else refuse(data, ids);
  } catch {
    refuse({}, ids);
  } finally {
    form.sending = false;
  }
}

// The claim was sent: keep name and account, start the rest again.
function finish(data: Answer): void {
  const number = typeof data.number === "string" ? data.number : "";
  form.status = number ? `Claim ${number} was sent` : "The claim was sent";
  form.expenses = [newExpense()];
  form.reason = "";
  form.shown.name = false;
  form.shown.account = false;
  form.shown.reason = false;
}

// The server refused the claim: put each message at its field, the rest near Send.
function refuse(data: Answer, ids: number[]): void {
  const general: string[] = [];
  let placed = 0;
  for (const item of Array.isArray(data.errors) ? data.errors : []) {
    const text = typeof item?.text === "string" ? item.text : "";
    if (!text) continue;
    if (place(item, text, ids)) placed++;
    else general.push(text);
  }
  if (general.length === 0 && placed === 0) {
    general.push(typeof data.error === "string" && data.error ? data.error : "The claim could not be sent");
  }
  form.general = general;
}

// Returns false if the message has no field on the page to go to.
function place(item: ErrorItem, text: string, ids: number[]): boolean {
  const target = TARGETS.get(String(item.field ?? "").trim().toLowerCase());
  if (!target) return false;
  if (target === "name" || target === "account") {
    form.server[target] = text;
    return true;
  }
  if (target === "reason") {
    if (!reasonVisible()) return false;
    form.server.reason = text;
    return true;
  }
  const id = typeof item.expense === "number" ? ids[item.expense] : undefined;
  const e = form.expenses.find((x) => x.id === id);
  if (!e || !fieldsOf(e).includes(target)) return false;
  e.server[target] = text;
  return true;
}

// ---------- View ----------

function view() {
  const total = totalCents();
  return html`
    <h1>Expense claim</h1>
    <form novalidate @submit=${send}>
      <p>
        <label for="name">Your name</label>
        <input
          id="name"
          .value=${form.name}
          @input=${(e) => {
            form.name = e.target.value;
            form.server.name = "";
            settle();
          }}
          @blur=${() => (form.shown.name = nameError(form.name) !== null)}
        />
        <span class="error">${topMessage("name")}</span>
      </p>

      <p>
        <label for="account">Account number</label>
        <input
          id="account"
          inputmode="numeric"
          .value=${form.account}
          @input=${(e) => {
            form.account = e.target.value;
            form.server.account = "";
            settle();
          }}
          @blur=${() => (form.shown.account = accountError(form.account) !== null)}
        />
        <span class="error">${topMessage("account")}</span>
      </p>

      <ul aria-label="Expenses">
        ${form.expenses.map(
          (e) => html`<li key=${e.id}>
            <p>
              <label for=${"kind-" + e.id}>Kind</label>
              <select
                id=${"kind-" + e.id}
                @change=${(ev) => {
                  e.kind = ev.target.value;
                  settle();
                }}
              >
                <option value="Train" .selected=${e.kind === "Train"}>Train</option>
                <option value="Meals" .selected=${e.kind === "Meals"}>Meals</option>
                <option value="Material" .selected=${e.kind === "Material"}>Material</option>
                <option value="Car" .selected=${e.kind === "Car"}>Car</option>
              </select>
            </p>
            <p>
              <label for=${fieldId(e, "for")}>What for</label>
              <input
                id=${fieldId(e, "for")}
                .value=${e.for}
                @input=${(ev) => {
                  e.for = ev.target.value;
                  e.server.for = "";
                  settle();
                }}
                @blur=${() => (e.shown.for = forError(e) !== null)}
              />
              <span class="error">${expenseMessage(e, "for")}</span>
            </p>
            ${e.kind === "Car"
              ? html`<p>
                  <label for=${fieldId(e, "miles")}>Miles</label>
                  <input
                    id=${fieldId(e, "miles")}
                    inputmode="numeric"
                    .value=${e.miles}
                    @input=${(ev) => {
                      e.miles = ev.target.value;
                      e.server.miles = "";
                      settle();
                    }}
                    @blur=${() => (e.shown.miles = milesError(e) !== null)}
                  />
                  <span class="worth">${money(worth(e))}</span>
                  <span class="error">${expenseMessage(e, "miles")}</span>
                </p>`
              : html`<p>
                  <label for=${fieldId(e, "amount")}>Amount</label>
                  <input
                    id=${fieldId(e, "amount")}
                    inputmode="decimal"
                    .value=${e.amount}
                    @input=${(ev) => {
                      e.amount = ev.target.value;
                      e.server.amount = "";
                      settle();
                    }}
                    @blur=${() => (e.shown.amount = amountError(e) !== null)}
                  />
                  <span class="error">${expenseMessage(e, "amount")}</span>
                </p>`}
            <p>
              <button
                type="button"
                ?disabled=${form.expenses.length < 2}
                @click=${() => removeExpense(e.id)}
              >
                Remove
              </button>
            </p>
          </li>`
        )}
      </ul>
      <p>
        <button type="button" @click=${addExpense}>Add an expense</button>
      </p>

      <p>Total: ${money(total)}</p>

      ${total > REASON_LIMIT
        ? html`<p>
            <label for="reason">Reason</label>
            <input
              id="reason"
              .value=${form.reason}
              @input=${(ev) => {
                form.reason = ev.target.value;
                form.server.reason = "";
                settle();
              }}
              @blur=${() => (form.shown.reason = reasonVisible() && reasonError(form.reason) !== null)}
            />
            <span class="error">${topMessage("reason")}</span>
          </p>`
        : null}

      <p>
        <button ?disabled=${form.sending}>Send</button>
        <span class="error">${form.general.join(" ")}</span>
      </p>
    </form>
    <p role="status">${form.status}</p>
  `;
}

const app = document.querySelector<HTMLDivElement>("#app")!;

function paint(): void {
  render(app, view());
}

form.subscribe(() => paint());
