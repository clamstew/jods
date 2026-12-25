import { store } from "jods";
import { JodsElement } from "jods/element";
import { html, type HtmlResult } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type Expense = { id: number; kind: Kind; for: string; amount: string; miles: string };
type Problem = { key: string; text: string };

const REASON_ABOVE = 50000; // cents: the reason is asked for when the total is more than $500
const MEAL_LIMIT = 4000; // cents
const MILE_CENTS = 60;

let nextId = 1;
function newExpense(): Expense {
  return { id: nextId++, kind: "Train", for: "", amount: "", miles: "" };
}

// Everything on the page is in this store. A key names a field: "name", "account", "reason",
// or "<expense id>:<field>" such as "3:amount".
const s = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()],
  shown: [] as string[], // keys whose client message is showing
  server: [] as Problem[], // messages from the server; key "" means near Send
  notice: "", // message near Send
  done: "", // "Claim E-17 was sent"
  sending: false,
});

const KIND_NAMES: Kind[] = ["Train", "Meals", "Material", "Car"];

const val = (event: Event) => (event.target as HTMLInputElement | HTMLSelectElement).value;
const domId = (key: string) => "f-" + key.replace(":", "-");
const money = (cents: number) => `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;

// "12.5" -> 1250. Only call this on text that has passed the amount check.
function parseCents(text: string): number {
  const [whole, fraction = ""] = text.split(".");
  return Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
}

function amountProblem(e: Expense): string {
  const text = e.amount.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return "Please enter an amount";
  const cents = parseCents(text);
  if (!Number.isSafeInteger(cents) || cents <= 0) return "Please enter an amount";
  if (e.kind === "Meals" && cents > MEAL_LIMIT) return "Meals are at most $40.00";
  return "";
}

// The miles, or 0 when they are wrong or missing.
function milesValue(e: Expense): number {
  const text = e.miles.trim();
  const n = Number(text);
  return /^\d+$/.test(text) && n > 0 && Number.isSafeInteger(n * MILE_CENTS) ? n : 0;
}

// What an expense counts as in the total. Wrong or missing counts as 0.
function expenseCents(e: Expense): number {
  if (e.kind === "Car") return milesValue(e) * MILE_CENTS;
  return amountProblem(e) === "" ? parseCents(e.amount.trim()) : 0;
}

const total = () => s.expenses.reduce((sum, e) => sum + expenseCents(e), 0);

// The client message for a key, or "" when the field is right.
function problem(key: string): string {
  if (key === "name") return s.name.trim() ? "" : "Please enter your name";
  if (key === "account") return /^\d{8,12}$/.test(s.account.trim()) ? "" : "Please enter 8 to 12 digits";
  if (key === "reason") return s.reason.trim() ? "" : "Please give a reason";
  const [id, field] = key.split(":");
  const e = s.expenses.find((x) => String(x.id) === id);
  if (!e) return "";
  if (field === "for") return e.for.trim() ? "" : "Please say what it was for";
  if (field === "amount") return amountProblem(e);
  if (field === "miles") return milesValue(e) > 0 ? "" : "Please enter the miles";
  return "";
}

// The keys of the fields on the page, in form order.
function fieldKeys(): string[] {
  const keys = ["name", "account"];
  for (const e of s.expenses) {
    keys.push(`${e.id}:kind`, `${e.id}:for`, `${e.id}:${e.kind === "Car" ? "miles" : "amount"}`);
  }
  if (total() > REASON_ABOVE) keys.push("reason");
  return keys;
}

// The text shown at a field: the server's text if it has one, else the client message if it is showing.
function shownText(key: string): string {
  const fromServer = s.server
    .filter((p) => p.key === key)
    .map((p) => p.text)
    .join(" ");
  if (fromServer) return fromServer;
  return s.shown.includes(key) ? problem(key) : "";
}

// The user typed in a field: its server message goes, and a shown message goes once the field is right.
function edited(key: string) {
  s.server = s.server.filter((p) => p.key !== key);
  if (problem(key) === "") s.shown = s.shown.filter((k) => k !== key);
}

// The user left a field: its message shows if the field is wrong.
function left(key: string) {
  const others = s.shown.filter((k) => k !== key);
  s.shown = problem(key) === "" ? others : [...others, key];
}

function focus(key: string) {
  setTimeout(() => document.getElementById(domId(key))?.focus());
}

function kindChanged(e: Expense, kind: Kind) {
  e.kind = kind;
  const hidden = `${e.id}:${kind === "Car" ? "amount" : "miles"}`;
  s.shown = s.shown.filter((k) => k !== hidden);
  s.server = s.server.filter((p) => p.key !== hidden);
  edited(`${e.id}:kind`);
}

function removeExpense(id: number) {
  if (s.expenses.length < 2) return;
  const mine = (key: string) => key.startsWith(`${id}:`);
  s.expenses = s.expenses.filter((e) => e.id !== id);
  s.shown = s.shown.filter((k) => !mine(k));
  s.server = s.server.filter((p) => !mine(p.key));
}

// Field names the server may use, in lower case, and their keys.
const FIELD_NAMES = new Map<string, string>([
  ["name", "name"],
  ["your name", "name"],
  ["account", "account"],
  ["account number", "account"],
  ["reason", "reason"],
]);
const EXPENSE_FIELD_NAMES = new Map<string, string>([
  ["kind", "kind"],
  ["for", "for"],
  ["what for", "for"],
  ["amount", "amount"],
  ["miles", "miles"],
]);

// The key of a server error. Empty when the server names no field we know, or no such expense was sent.
function keyFor(error: any, sentIds: number[]): string {
  const field = String(error?.field ?? "").trim().toLowerCase();
  const top = FIELD_NAMES.get(field);
  if (top) return top;
  const index = error?.expense;
  const own = EXPENSE_FIELD_NAMES.get(field);
  if (own && Number.isInteger(index) && index >= 0 && index < sentIds.length) {
    return `${sentIds[index]}:${own}`;
  }
  return "";
}

async function send() {
  if (s.sending) return;
  s.done = "";
  s.notice = "";
  s.server = s.server.filter((p) => p.key !== "");

  const wrong = fieldKeys().filter((key) => problem(key) !== "");
  if (wrong.length > 0) {
    s.shown = [...new Set([...s.shown, ...wrong])];
    focus(wrong[0]);
    return;
  }

  const body = {
    name: s.name.trim(),
    account: s.account.trim(),
    expenses: s.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: milesValue(e) }
        : { kind: e.kind, for: e.for.trim(), amount: parseCents(e.amount.trim()) }
    ),
    ...(total() > REASON_ABOVE ? { reason: s.reason.trim() } : {}),
  };
  const sentIds = s.expenses.map((e) => e.id);

  s.server = [];
  s.sending = true;
  let response: Response | null = null;
  let data: any = null;
  try {
    response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    data = await response.json().catch(() => null);
  } catch {
    // Nothing came back: the notice below says the claim could not be sent.
  }
  s.sending = false;

  if (response?.ok && typeof data?.number === "string") {
    s.done = `Claim ${data.number} was sent`;
    s.expenses = [newExpense()];
    s.reason = "";
    s.shown = [];
    s.server = [];
    return;
  }

  const problems: Problem[] = Array.isArray(data?.errors)
    ? data.errors
        .map((error: any) => ({ key: keyFor(error, sentIds), text: String(error?.text ?? "") }))
        .filter((p: Problem) => p.text !== "")
    : [];
  const general = typeof data?.error === "string" ? data.error : "";
  s.server = problems;
  s.notice = general || (problems.length === 0 ? "The claim could not be sent" : "");
}

// A text field. `text` is the message showing at it, if any.
function textInput(key: string, value: string, set: (v: string) => void) {
  return (id: string, text: string): HtmlResult => html`<input
    id=${id}
    .value=${value}
    aria-invalid=${text ? "true" : null}
    aria-describedby=${text ? id + "-msg" : null}
    @input=${(event: Event) => {
      set(val(event));
      edited(key);
    }}
    @blur=${() => left(key)}
  />`;
}

function field(key: string, label: string, control: (id: string, text: string) => HtmlResult): HtmlResult {
  const id = domId(key);
  const text = shownText(key);
  return html`<div class="field">
    <label for=${id}>${label}</label>
    ${control(id, text)}
    ${text ? html`<span class="error" id=${id + "-msg"}>${text}</span>` : null}
  </div>`;
}

function expenseRow(e: Expense): HtmlResult {
  const kindId = domId(`${e.id}:kind`);
  return html`<li key=${e.id}>
    <div class="field">
      <label for=${kindId}>Kind</label>
      <select id=${kindId} .value=${e.kind} @change=${(event: Event) => kindChanged(e, val(event) as Kind)}>
        <option>Train</option>
        <option>Meals</option>
        <option>Material</option>
        <option>Car</option>
      </select>
    </div>
    ${field(`${e.id}:for`, "What for", textInput(`${e.id}:for`, e.for, (v) => (e.for = v)))}
    ${e.kind === "Car"
      ? field(`${e.id}:miles`, "Miles", (id, text) => html`${textInput(`${e.id}:miles`, e.miles, (v) => (e.miles = v))(id, text)}
          <span class="worth">${money(expenseCents(e))}</span>`)
      : field(`${e.id}:amount`, "Amount", textInput(`${e.id}:amount`, e.amount, (v) => (e.amount = v)))}
    <button type="button" ?disabled=${s.expenses.length < 2} @click=${() => removeExpense(e.id)}>Remove</button>
  </li>`;
}

class ClaimForm extends JodsElement {
  render() {
    const sum = total();
    const visible = new Set(fieldKeys());
    const near = [...s.server.filter((p) => !visible.has(p.key)).map((p) => p.text), s.notice]
      .filter((t) => t !== "")
      .join(" ");
    return html`
      <h1>Expense claim</h1>
      <form @submit=${(event: Event) => { event.preventDefault(); send(); }}>
        ${field("name", "Your name", textInput("name", s.name, (v) => (s.name = v)))}
        ${field("account", "Account number", textInput("account", s.account, (v) => (s.account = v)))}
        <ul aria-label="Expenses">
          ${s.expenses.map((e) => expenseRow(e))}
        </ul>
        <p>Total: ${money(sum)}</p>
        <p><button type="button" @click=${() => s.expenses.push(newExpense())}>Add an expense</button></p>
        ${sum > REASON_ABOVE ? field("reason", "Reason", textInput("reason", s.reason, (v) => (s.reason = v))) : null}
        <p><button type="submit" ?disabled=${s.sending}>Send</button></p>
        ${near ? html`<p class="error">${near}</p>` : null}
        ${s.done ? html`<p role="status">${s.done}</p>` : null}
      </form>
    `;
  }
}

ClaimForm.define("claim-form");
document.querySelector("#app")!.innerHTML = "<claim-form></claim-form>";
