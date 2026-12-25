import { store } from "jods";
import { html, render } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type Expense = { id: number; kind: Kind; for: string; amount: string; miles: string };
type Reply = { number?: unknown; error?: unknown; errors?: unknown };
type ServerError = { field?: unknown; expense?: unknown; text?: unknown };

const MILE_CENTS = 60;
const MEALS_LIMIT_CENTS = 4000;
const REASON_LIMIT_CENTS = 50000;
const CLAIM_FIELDS = ["name", "account", "reason"];
const EXPENSE_FIELDS = ["kind", "for", "amount", "miles"];

let nextId = 1;
function newExpense(): Expense {
  return { id: nextId++, kind: "Train", for: "", amount: "", miles: "" };
}

// Everything about the claim on the page. Keys of `shown` and `serverErrors` are field keys:
// "name", "account", "reason", or "<expense id>:<field>", such as "3:amount".
const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()],
  shown: {} as Record<string, boolean>,
  serverErrors: {} as Record<string, string>,
  notice: "",
  sent: "",
  sending: false,
});

const fk = (e: Expense, field: string) => `${e.id}:${field}`;
const domId = (key: string) => `f-${key.replace(":", "-")}`;
const valueOf = (ev: Event) => (ev.target as HTMLInputElement | HTMLSelectElement).value;
const money = (cents: number) => `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;

// Amount in cents, or null if it is not a number with at most two digits after the point.
function parseCents(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(t)) return null;
  const [whole, fraction = ""] = t.split(".");
  return Number(whole || "0") * 100 + Number(`${fraction}0`.slice(0, 2));
}

// Whole number of miles above 0, or null.
function parseMiles(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

function amountProblem(e: Expense): string | null {
  const cents = parseCents(e.amount);
  if (cents === null || cents <= 0) return "Please enter an amount";
  if (e.kind === "Meals" && cents > MEALS_LIMIT_CENTS) return "Meals are at most $40.00";
  return null;
}

// The message for a field that is wrong, or null if it is right (or unknown).
function problemFor(key: string): string | null {
  if (key === "name") return claim.name.trim() ? null : "Please enter your name";
  if (key === "account") return /^\d{8,12}$/.test(claim.account.trim()) ? null : "Please enter 8 to 12 digits";
  if (key === "reason") return claim.reason.trim() ? null : "Please give a reason";
  const [id, field] = key.split(":");
  const e = claim.expenses.find((x) => String(x.id) === id);
  if (!e) return null;
  if (field === "for") return e.for.trim() ? null : "Please say what it was for";
  if (field === "miles") return parseMiles(e.miles) === null ? "Please enter the miles" : null;
  if (field === "amount") return amountProblem(e);
  return null;
}

// The message shown at a field: the local one once it is shown, otherwise the server's.
function messageFor(key: string): string | null {
  const problem = problemFor(key);
  if (problem !== null && claim.shown[key]) return problem;
  return claim.serverErrors[key] || null;
}

// Fields in the order they are on the page.
function fieldKeys(): string[] {
  const keys = ["name", "account"];
  for (const e of claim.expenses) {
    keys.push(fk(e, "kind"), fk(e, "for"), fk(e, e.kind === "Car" ? "miles" : "amount"));
  }
  if (totalCents() > REASON_LIMIT_CENTS) keys.push("reason");
  return keys;
}

function milesCents(e: Expense): number {
  const miles = parseMiles(e.miles);
  return miles === null ? 0 : miles * MILE_CENTS;
}

function expenseCents(e: Expense): number {
  if (e.kind === "Car") return milesCents(e);
  if (amountProblem(e) !== null) return 0;
  return parseCents(e.amount) ?? 0;
}

function totalCents(): number {
  return claim.expenses.reduce((sum, e) => sum + expenseCents(e), 0);
}

// Called when a field is typed in: its server message goes, and a shown message goes once the field is right.
function changed(key: string) {
  claim.serverErrors[key] = "";
  if (problemFor(key) === null) claim.shown[key] = false;
}

// Called when a field is left: the message appears only if the field is wrong.
function leave(key: string) {
  if (problemFor(key) !== null) claim.shown[key] = true;
}

function setKind(e: Expense, kind: string) {
  e.kind = kind as Kind;
  changed(fk(e, "amount"));
  changed(fk(e, "miles"));
}

function addExpense() {
  claim.expenses.push(newExpense());
}

function removeExpense(id: number) {
  if (claim.expenses.length < 2) return;
  claim.expenses = claim.expenses.filter((e) => e.id !== id);
}

function refuse(ids: number[], reply: Reply) {
  const list: ServerError[] = Array.isArray(reply.errors) ? reply.errors : [];
  const general: string[] = [];
  let mapped = 0;
  for (const item of list) {
    const text = typeof item.text === "string" ? item.text : "";
    const field = typeof item.field === "string" ? item.field : "";
    const index = typeof item.expense === "number" ? item.expense : -1;
    const id = index >= 0 ? ids[index] : undefined;
    let key = "";
    if (index >= 0) {
      if (id !== undefined && EXPENSE_FIELDS.includes(field)) key = `${id}:${field}`;
    } else if (CLAIM_FIELDS.includes(field)) {
      key = field;
    }
    if (key && text) {
      claim.serverErrors[key] = text;
      mapped++;
    } else if (text) {
      general.push(text);
    }
  }
  if (mapped === 0 && general.length === 0) {
    general.push(typeof reply.error === "string" && reply.error ? reply.error : "The claim could not be sent");
  }
  claim.notice = general.join(" ");
}

async function send() {
  if (claim.sending) return;
  claim.sent = "";
  claim.notice = "";

  const keys = fieldKeys();
  const wrong = keys.filter((key) => problemFor(key) !== null);
  if (wrong.length > 0) {
    for (const key of wrong) claim.shown[key] = true;
    redraw();
    document.getElementById(domId(wrong[0]))?.focus();
    return;
  }

  claim.serverErrors = {};
  claim.sending = true;
  const ids = claim.expenses.map((e) => e.id);
  const body = {
    name: claim.name.trim(),
    account: claim.account.trim(),
    expenses: claim.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: parseMiles(e.miles) ?? 0 }
        : { kind: e.kind, for: e.for.trim(), amount: parseCents(e.amount) ?? 0 }
    ),
    ...(totalCents() > REASON_LIMIT_CENTS ? { reason: claim.reason.trim() } : {}),
  };

  let reply: Reply = {};
  let accepted = false;
  try {
    const res = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    reply = (await res.json().catch(() => null)) ?? {};
    accepted = res.ok && typeof reply.number === "string";
  } catch {
    // The request did not go through: nothing is lost, so the claim can be sent again.
  }

  if (accepted) {
    claim.sent = `Claim ${String(reply.number)} was sent`;
    claim.expenses = [newExpense()];
    claim.reason = "";
    claim.shown = {};
  } else {
    refuse(ids, reply);
  }
  claim.sending = false;
}

function textField(key: string, label: string, value: string, set: (v: string) => void, mode: string) {
  return html`<div class="field">
    <label for=${domId(key)}>${label}</label>
    <input
      id=${domId(key)}
      inputmode=${mode}
      aria-invalid=${messageFor(key) !== null ? "true" : "false"}
      .value=${value}
      @input=${(ev: Event) => {
        set(valueOf(ev));
        changed(key);
      }}
      @blur=${() => leave(key)}
    />
    ${note(key)}
  </div>`;
}

function note(key: string) {
  const text = messageFor(key);
  return text ? html`<p class="error">${text}</p>` : null;
}

function row(e: Expense) {
  const car = e.kind === "Car";
  const kindKey = fk(e, "kind");
  const forKey = fk(e, "for");
  return html`<li key=${e.id}>
    <div class="field">
      <label for=${domId(kindKey)}>Kind</label>
      <select id=${domId(kindKey)} .value=${e.kind} @change=${(ev: Event) => setKind(e, valueOf(ev))}>
        <option>Train</option>
        <option>Meals</option>
        <option>Material</option>
        <option>Car</option>
      </select>
    </div>
    ${textField(forKey, "What for", e.for, (v) => (e.for = v), "text")}
    ${car
      ? html`<div class="field">
          <label for=${domId(fk(e, "miles"))}>Miles</label>
          <input
            id=${domId(fk(e, "miles"))}
            inputmode="numeric"
            aria-invalid=${messageFor(fk(e, "miles")) !== null ? "true" : "false"}
            .value=${e.miles}
            @input=${(ev: Event) => {
              e.miles = valueOf(ev);
              changed(fk(e, "miles"));
            }}
            @blur=${() => leave(fk(e, "miles"))}
          />
          <span class="worth">${money(milesCents(e))}</span>
          ${note(fk(e, "miles"))}
        </div>`
      : textField(fk(e, "amount"), "Amount", e.amount, (v) => (e.amount = v), "decimal")}
    <button type="button" ?disabled=${claim.expenses.length === 1} @click=${() => removeExpense(e.id)}>Remove</button>
  </li>`;
}

function view() {
  const total = totalCents();
  return html`<div>
    <h1>Expense claim</h1>
    ${textField("name", "Your name", claim.name, (v) => (claim.name = v), "text")}
    ${textField("account", "Account number", claim.account, (v) => (claim.account = v), "numeric")}
    <ul aria-label="Expenses">${claim.expenses.map((e) => row(e))}</ul>
    <button type="button" @click=${addExpense}>Add an expense</button>
    <p>Total: ${money(total)}</p>
    ${total > REASON_LIMIT_CENTS ? textField("reason", "Reason", claim.reason, (v) => (claim.reason = v), "text") : null}
    <div>
      <button type="button" ?disabled=${claim.sending} @click=${send}>Send</button>
      ${claim.notice ? html`<p class="error">${claim.notice}</p>` : null}
    </div>
    ${claim.sent ? html`<p role="status">${claim.sent}</p>` : null}
  </div>`;
}

const app = document.querySelector<HTMLDivElement>("#app")!;

function redraw() {
  render(app, view());
}

// Draws once now, and again after every change to the claim.
claim.subscribe(redraw);
