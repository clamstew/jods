import { computed, store } from "jods";
import { html, render } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
const kinds: Kind[] = ["Train", "Meals", "Material", "Car"];

type Expense = {
  id: number;
  kind: Kind;
  for: string;
  amount: string;
  miles: string;
  seen: { for: boolean; amount: boolean; miles: boolean };
  server: { kind: string; for: string; amount: string; miles: string };
};

// What the server answers, as far as the page reads it
type Body = { number?: unknown; error?: unknown; errors?: unknown };
type ServerError = { field?: unknown; expense?: unknown; text?: unknown };

const REASON_LIMIT = 50000; // $500.00, in cents
const MEALS_LIMIT = 4000; // $40.00, in cents
const MILE_CENTS = 60; // $0.60, in cents

let lastId = 0;
function newExpense(): Expense {
  lastId++;
  return {
    id: lastId,
    kind: "Train",
    for: "",
    amount: "",
    miles: "",
    seen: { for: false, amount: false, miles: false },
    server: { kind: "", for: "", amount: "", miles: "" },
  };
}

const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()] as Expense[],
  // true once the field was left, or Send was pressed: only then is its message shown
  seen: { name: false, account: false, reason: false },
  // texts from the server, each one stays until its field is changed or Send is pressed again
  server: { name: "", account: "", reason: "" },
  note: "", // text near Send
  status: "", // "Claim E-17 was sent"
  sending: false,
  total: computed((): number => claim.expenses.reduce((sum, e) => sum + expenseCents(e), 0)),
});

// ---- Checks -------------------------------------------------------------

// "12", "12.5", "12.50" → cents. Anything else (or too big) → undefined
function parseCents(text: string): number | undefined {
  const t = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return undefined;
  const [whole, frac = ""] = t.split(".");
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : undefined;
}

function amountProblem(e: Expense): string {
  const cents = parseCents(e.amount);
  if (cents === undefined || cents <= 0) return "Please enter an amount";
  if (e.kind === "Meals" && cents > MEALS_LIMIT) return "Meals are at most $40.00";
  return "";
}

function milesValue(e: Expense): number | undefined {
  const t = e.miles.trim();
  if (!/^\d+$/.test(t)) return undefined;
  const n = Number(t);
  return n > 0 && Number.isSafeInteger(n * MILE_CENTS) ? n : undefined;
}

function milesProblem(e: Expense): string {
  return milesValue(e) === undefined ? "Please enter the miles" : "";
}

function forProblem(e: Expense): string {
  return e.for.trim() === "" ? "Please say what it was for" : "";
}

// What an expense counts for in the total: a wrong amount or miles counts as 0
function expenseCents(e: Expense): number {
  if (e.kind === "Car") {
    const miles = milesValue(e);
    return miles === undefined ? 0 : miles * MILE_CENTS;
  }
  if (amountProblem(e) !== "") return 0;
  return parseCents(e.amount) ?? 0;
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

function nameProblem(): string {
  return claim.name.trim() === "" ? "Please enter your name" : "";
}

function accountProblem(): string {
  return /^\d{8,12}$/.test(claim.account.trim()) ? "" : "Please enter 8 to 12 digits";
}

function reasonShown(): boolean {
  return claim.total > REASON_LIMIT;
}

function reasonProblem(): string {
  return claim.reason.trim() === "" ? "Please give a reason" : "";
}

// Every field that is on the page now, in page order, with its problem ("" when right)
type Slot = { id: string; problem: string };
function slots(): Slot[] {
  const list: Slot[] = [
    { id: "name", problem: nameProblem() },
    { id: "account", problem: accountProblem() },
  ];
  for (const e of claim.expenses) {
    list.push({ id: `exp${e.id}-for`, problem: forProblem(e) });
    if (e.kind === "Car") {
      list.push({ id: `exp${e.id}-miles`, problem: milesProblem(e) });
    } else {
      list.push({ id: `exp${e.id}-amount`, problem: amountProblem(e) });
    }
  }
  if (reasonShown()) list.push({ id: "reason", problem: reasonProblem() });
  return list;
}

// ---- Changes ------------------------------------------------------------

function addExpense(): void {
  claim.expenses = [...claim.expenses, newExpense()];
}

function removeExpense(id: number): void {
  claim.expenses = claim.expenses.filter((e) => e.id !== id);
}

function resetForm(): void {
  claim.reason = "";
  claim.expenses = [newExpense()];
  claim.seen = { name: false, account: false, reason: false };
  claim.server = { name: "", account: "", reason: "" };
}

function focusField(id: string): void {
  document.getElementById(id)?.focus();
}

// Can a message from the server for this field be shown on this expense?
function appliesTo(e: Expense, field: string): field is "kind" | "for" | "amount" | "miles" {
  if (field === "kind" || field === "for") return true;
  if (field === "amount") return e.kind !== "Car";
  if (field === "miles") return e.kind === "Car";
  return false;
}

function refuse(data: Body | null, sent: Expense[]): void {
  const raw = data?.errors;
  const list: ServerError[] = Array.isArray(raw) ? raw : [];
  const unplaced: string[] = [];

  for (const err of list) {
    const text = typeof err?.text === "string" && err.text !== "" ? err.text : "The claim could not be sent";
    const field = typeof err?.field === "string" ? err.field : "";
    const index = typeof err?.expense === "number" && Number.isInteger(err.expense) ? err.expense : -1;

    if (index < 0) {
      if (field === "name" || field === "account") {
        claim.server[field] = text;
        continue;
      }
      if (field === "reason" && reasonShown()) {
        claim.server.reason = text;
        continue;
      }
    } else {
      const e = sent[index];
      if (e && appliesTo(e, field)) {
        e.server[field] = text;
        continue;
      }
    }
    unplaced.push(text);
  }

  // Texts that have no field go near Send; if there is no field and no text, say so
  if (list.length === 0) {
    const message = data && typeof data.error === "string" && data.error !== "" ? data.error : "";
    unplaced.push(message || "The claim could not be sent");
  }
  claim.note = unplaced.join(" ");
}

async function send(): Promise<void> {
  if (claim.sending) return;

  // Show the messages of all wrong fields, and focus the first of them
  claim.seen.name = true;
  claim.seen.account = true;
  claim.seen.reason = true;
  for (const e of claim.expenses) {
    e.seen.for = true;
    e.seen.amount = true;
    e.seen.miles = true;
  }
  const wrong = slots().find((s) => s.problem !== "");
  if (wrong) {
    focusField(wrong.id);
    return;
  }

  // Keep the expenses as they are now; server texts go to these objects, even if the list changes
  const sent = claim.expenses.slice();
  const body = {
    name: claim.name.trim(),
    account: claim.account.trim(),
    expenses: sent.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: milesValue(e) ?? 0 }
        : { kind: e.kind, for: e.for.trim(), amount: parseCents(e.amount) ?? 0 }
    ),
    ...(reasonShown() ? { reason: claim.reason.trim() } : {}),
  };

  claim.status = "";
  claim.note = "";
  claim.server = { name: "", account: "", reason: "" };
  for (const e of claim.expenses) {
    e.server = { kind: "", for: "", amount: "", miles: "" };
  }
  claim.sending = true;

  let res: Response;
  try {
    res = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    claim.note = "The claim could not be sent";
    claim.sending = false;
    return;
  }

  const data: Body | null = await res.json().catch(() => null);
  if (res.ok) {
    const id = data && typeof data.number === "string" ? data.number : "";
    resetForm();
    claim.status = id ? `Claim ${id} was sent` : "The claim was sent";
  } else {
    refuse(data, sent);
  }
  claim.sending = false;
}

// ---- Page ---------------------------------------------------------------

// The message for a field: the server's text, else the check's text once the field was left
function pick(server: string, seen: boolean, problem: string): string {
  return server !== "" ? server : seen ? problem : "";
}

function alertText(text: string) {
  return text !== "" ? html`<span class="error" role="alert">${text}</span>` : "";
}

function row(e: Expense) {
  const forMsg = pick(e.server.for, e.seen.for, forProblem(e));
  const amountMsg = pick(e.server.amount, e.seen.amount, amountProblem(e));
  const milesMsg = pick(e.server.miles, e.seen.miles, milesProblem(e));

  return html`<li key=${e.id}>
    <div class="field">
      <label for=${`exp${e.id}-kind`}>Kind</label>
      <select id=${`exp${e.id}-kind`} @change=${(ev) => {
        e.kind = ev.target.value as Kind;
        e.server.kind = "";
      }}>
        ${kinds.map((k) => html`<option value=${k} ?selected=${k === e.kind}>${k}</option>`)}
      </select>
      ${alertText(e.server.kind)}
    </div>
    <div class="field">
      <label for=${`exp${e.id}-for`}>What for</label>
      <input id=${`exp${e.id}-for`} .value=${e.for} aria-invalid=${forMsg !== "" ? "true" : "false"}
        @input=${(ev) => {
          e.for = ev.target.value;
          e.server.for = "";
        }}
        @blur=${() => (e.seen.for = true)} />
      ${alertText(forMsg)}
    </div>
    ${e.kind === "Car"
      ? html`<div class="field">
          <label for=${`exp${e.id}-miles`}>Miles</label>
          <input id=${`exp${e.id}-miles`} .value=${e.miles} aria-invalid=${milesMsg !== "" ? "true" : "false"}
            @input=${(ev) => {
              e.miles = ev.target.value;
              e.server.miles = "";
            }}
            @blur=${() => (e.seen.miles = true)} />
          <span class="worth">${money(expenseCents(e))}</span>
          ${alertText(milesMsg)}
        </div>`
      : html`<div class="field">
          <label for=${`exp${e.id}-amount`}>Amount</label>
          <input id=${`exp${e.id}-amount`} .value=${e.amount} aria-invalid=${amountMsg !== "" ? "true" : "false"}
            @input=${(ev) => {
              e.amount = ev.target.value;
              e.server.amount = "";
            }}
            @blur=${() => (e.seen.amount = true)} />
          ${alertText(amountMsg)}
        </div>`}
    <button type="button" ?disabled=${claim.expenses.length <= 1 || claim.sending}
      @click=${() => removeExpense(e.id)}>Remove</button>
  </li>`;
}

function view() {
  const nameMsg = pick(claim.server.name, claim.seen.name, nameProblem());
  const accountMsg = pick(claim.server.account, claim.seen.account, accountProblem());
  const reasonMsg = pick(claim.server.reason, claim.seen.reason, reasonProblem());
  const showReason = reasonShown();

  return html`
    <h1>Expense claim</h1>
    <form @submit=${(ev: Event) => {
      ev.preventDefault();
      void send();
    }}>
      <div class="field">
        <label for="name">Your name</label>
        <input id="name" .value=${claim.name} aria-invalid=${nameMsg !== "" ? "true" : "false"}
          @input=${(ev) => {
            claim.name = ev.target.value;
            claim.server.name = "";
          }}
          @blur=${() => (claim.seen.name = true)} />
        ${alertText(nameMsg)}
      </div>
      <div class="field">
        <label for="account">Account number</label>
        <input id="account" .value=${claim.account} aria-invalid=${accountMsg !== "" ? "true" : "false"}
          @input=${(ev) => {
            claim.account = ev.target.value;
            claim.server.account = "";
          }}
          @blur=${() => (claim.seen.account = true)} />
        ${alertText(accountMsg)}
      </div>

      <ul aria-label="Expenses">${claim.expenses.map(row)}</ul>
      <button type="button" ?disabled=${claim.sending} @click=${addExpense}>Add an expense</button>

      <p aria-live="polite">Total: ${money(claim.total)}</p>

      ${showReason
        ? html`<div class="field">
            <label for="reason">Reason</label>
            <input id="reason" .value=${claim.reason} aria-invalid=${reasonMsg !== "" ? "true" : "false"}
              @input=${(ev) => {
                claim.reason = ev.target.value;
                claim.server.reason = "";
              }}
              @blur=${() => (claim.seen.reason = true)} />
            ${alertText(reasonMsg)}
          </div>`
        : ""}

      <div class="field">
        <button ?disabled=${claim.sending}>Send</button>
        ${alertText(claim.note)}
      </div>
      <p role="status">${claim.status}</p>
    </form>
  `;
}

const app = document.querySelector<HTMLElement>("#app")!;
claim.subscribe(() => render(app, view()));
