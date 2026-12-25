import { store } from "jods";
import { html, render } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type Expense = { id: number; kind: Kind; for: string; amount: string; miles: string };
type Reply = { ok: boolean; body: Record<string, unknown> };

const KINDS: readonly string[] = ["Train", "Meals", "Material", "Car"];
const FIELDS = ["kind", "for", "amount", "miles"];
const MILE_CENTS = 60;
const MEALS_LIMIT = 4000;
const REASON_LIMIT = 50000;
const AMOUNT_MESSAGE = "Please enter an amount";
const DEFAULT_ERROR = "The claim could not be sent";

let nextId = 1;
function newExpense(): Expense {
  return { id: nextId++, kind: "Train", for: "", amount: "", miles: "" };
}

// The data of the claim. Change it directly; the page is drawn again after each change.
const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()],
});

// Page state that is not part of the claim.
// Keys of fields are "name", "account", "reason", or "<expense id>.<field>".
const ui = {
  shown: new Set<string>(), // fields that were left wrong, or that were checked by Send
  server: new Map<string, string>(), // messages from the server, per field
  notes: [] as string[], // messages near Send
  notice: "", // "Claim E-17 was sent"
  sending: false,
};

const app = document.querySelector<HTMLDivElement>("#app")!;

function draw(): void {
  render(app, view());
}

function textOf(event: Event): string {
  return (event.target as HTMLInputElement | HTMLSelectElement).value;
}

function findExpense(id: number) {
  return claim.expenses.find((e) => e.id === id);
}

function domId(key: string): string {
  return "f-" + key.replace(".", "-");
}

function totalCents(): number {
  return claim.expenses.reduce((sum, e) => sum + expenseCents(e), 0);
}

function needsReason(): boolean {
  return totalCents() > REASON_LIMIT;
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

// "12.5" -> 1250, "12.50" -> 1250. Only call this on text that has passed amountError.
function toCents(text: string): number {
  const [dollars, cents = ""] = text.split(".");
  return Number(dollars) * 100 + Number(cents.padEnd(2, "0"));
}

function amountError(e: Expense): string | null {
  const text = e.amount.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return AMOUNT_MESSAGE;
  const cents = toCents(text);
  if (!Number.isSafeInteger(cents) || cents <= 0) return AMOUNT_MESSAGE;
  if (e.kind === "Meals" && cents > MEALS_LIMIT) return "Meals are at most $40.00";
  return null;
}

function milesOf(e: Expense): number | null {
  const text = e.miles.trim();
  if (!/^\d+$/.test(text)) return null;
  const miles = Number(text);
  if (!Number.isSafeInteger(miles) || miles <= 0) return null;
  return Number.isSafeInteger(miles * MILE_CENTS) ? miles : null;
}

// What an expense counts in the total. A wrong or missing amount or miles counts as 0.
function expenseCents(e: Expense): number {
  if (e.kind === "Car") return (milesOf(e) ?? 0) * MILE_CENTS;
  return amountError(e) === null ? toCents(e.amount.trim()) : 0;
}

// The message a field has when it is wrong, or null when it is right.
function fieldError(key: string): string | null {
  if (key === "name") return claim.name.trim() ? null : "Please enter your name";
  if (key === "account") {
    return /^\d{8,12}$/.test(claim.account.trim()) ? null : "Please enter 8 to 12 digits";
  }
  if (key === "reason") {
    return !needsReason() || claim.reason.trim() ? null : "Please give a reason";
  }
  const [id, field] = key.split(".");
  const e = findExpense(Number(id));
  if (!e) return null;
  if (field === "for") return e.for.trim() ? null : "Please say what it was for";
  if (field === "amount") return amountError(e);
  if (field === "miles") return milesOf(e) === null ? "Please enter the miles" : null;
  return null;
}

// Whether a field is on the page now.
function rendered(key: string): boolean {
  if (key === "name" || key === "account") return true;
  if (key === "reason") return needsReason();
  const [id, field] = key.split(".");
  const e = findExpense(Number(id));
  if (!e || !FIELDS.includes(field)) return false;
  if (field === "amount") return e.kind !== "Car";
  if (field === "miles") return e.kind === "Car";
  return true;
}

// The message shown at a field: from the server first, then from our own check if it was left wrong.
function message(key: string): string | null {
  return ui.server.get(key) ?? (ui.shown.has(key) ? fieldError(key) : null);
}

// A field was changed: a server message goes, and so does our message once the field is right.
function changed(key: string): void {
  ui.server.delete(key);
  if (fieldError(key) === null) ui.shown.delete(key);
}

// A field was left: its message appears if it is wrong.
function leave(key: string): void {
  if (fieldError(key) === null) ui.shown.delete(key);
  else ui.shown.add(key);
  draw();
}

// All fields on the page that we check, in the order they are on the page.
function fieldKeys(): string[] {
  const keys = ["name", "account"];
  for (const e of claim.expenses) {
    keys.push(`${e.id}.for`, `${e.id}.${e.kind === "Car" ? "miles" : "amount"}`);
  }
  if (needsReason()) keys.push("reason");
  return keys;
}

function setField(id: number, field: "for" | "amount" | "miles", text: string): void {
  const e = findExpense(id);
  if (!e) return;
  e[field] = text;
  changed(`${id}.${field}`);
  draw();
}

function setKind(id: number, text: string): void {
  const e = findExpense(id);
  if (!e || !KINDS.includes(text)) return;
  e.kind = text as Kind;
  ui.server.delete(`${id}.kind`);
  ui.shown.delete(`${id}.amount`);
  ui.shown.delete(`${id}.miles`);
  draw();
}

function addExpense(): void {
  claim.expenses.push(newExpense());
  draw();
}

function removeExpense(id: number): void {
  const index = claim.expenses.findIndex((e) => e.id === id);
  if (index < 0 || claim.expenses.length < 2) return;
  claim.expenses.splice(index, 1);
  for (const field of FIELDS) {
    ui.shown.delete(`${id}.${field}`);
    ui.server.delete(`${id}.${field}`);
  }
  draw();
}

function payload(): unknown {
  const expenses = claim.expenses.map((e) =>
    e.kind === "Car"
      ? { kind: e.kind, for: e.for.trim(), miles: milesOf(e) ?? 0 }
      : { kind: e.kind, for: e.for.trim(), amount: toCents(e.amount.trim()) }
  );
  return {
    name: claim.name.trim(),
    account: claim.account.trim(),
    expenses,
    ...(needsReason() ? { reason: claim.reason.trim() } : {}),
  };
}

async function post(data: unknown): Promise<Reply> {
  try {
    const res = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(data),
    });
    let parsed: unknown = {};
    try {
      parsed = JSON.parse(await res.text());
    } catch {
      // Not JSON: there is no text from the server.
    }
    const body = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
    return { ok: res.ok, body };
  } catch {
    return { ok: false, body: {} };
  }
}

// Puts the server's messages at their fields. `sent` is the id of each expense in the list that was sent.
function placeErrors(body: Record<string, unknown>, sent: number[]): void {
  const notes: string[] = [];
  let placed = 0;
  const list = Array.isArray(body.errors) ? (body.errors as unknown[]) : [];
  for (const item of list) {
    if (typeof item !== "object" || item === null) continue;
    const { field, expense, text } = item as Record<string, unknown>;
    if (typeof text !== "string") continue;
    let key: string | null = null;
    if (typeof field === "string") {
      if (expense === undefined) key = field;
      else if (typeof expense === "number" && sent[expense] !== undefined) {
        key = `${sent[expense]}.${field}`;
      }
    }
    if (key !== null && rendered(key)) {
      ui.server.set(key, text);
      placed++;
    } else {
      notes.push(text);
    }
  }
  if (typeof body.error === "string") notes.push(body.error);
  if (notes.length === 0 && placed === 0) notes.push(DEFAULT_ERROR);
  ui.notes = notes;
}

async function send(): Promise<void> {
  if (ui.sending) return;
  ui.notice = "";
  ui.notes = [];

  const wrong = fieldKeys().filter((key) => fieldError(key) !== null);
  if (wrong.length > 0) {
    for (const key of wrong) ui.shown.add(key);
    draw();
    document.getElementById(domId(wrong[0]))?.focus();
    return;
  }

  const sent = claim.expenses.map((e) => e.id);
  ui.server.clear();
  ui.sending = true;
  draw();

  const reply = await post(payload());
  ui.sending = false;

  if (reply.ok) {
    const number = typeof reply.body.number === "string" ? reply.body.number : "";
    claim.reason = "";
    claim.expenses.splice(0, claim.expenses.length, newExpense());
    ui.shown.clear();
    ui.server.clear();
    ui.notes = [];
    ui.notice = number ? `Claim ${number} was sent` : "The claim was sent";
  } else {
    placeErrors(reply.body, sent);
  }
  draw();
}

function invalidFlag(key: string): string {
  return message(key) === null ? "false" : "true";
}

function note(key: string) {
  return html`<span class="error" id=${domId(key) + "-error"}>${message(key) ?? ""}</span>`;
}

function row(e: Expense) {
  const id = e.id;
  const busy = ui.sending;
  const k = (field: string) => `${id}.${field}`;
  const car = e.kind === "Car";
  return html`<li key=${id}>
      <label for=${domId(k("kind"))}>Kind</label>
      <select id=${domId(k("kind"))} .value=${e.kind} ?disabled=${busy} @change=${(ev: Event) => setKind(id, textOf(ev))}>
        <option>Train</option>
        <option>Meals</option>
        <option>Material</option>
        <option>Car</option>
      </select>
      <label for=${domId(k("for"))}>What for</label>
      <input id=${domId(k("for"))} .value=${e.for} ?disabled=${busy} aria-invalid=${invalidFlag(k("for"))} aria-describedby=${domId(k("for")) + "-error"} @input=${(ev: Event) => setField(id, "for", textOf(ev))} @blur=${() => leave(k("for"))} />
      ${note(k("for"))}
      ${car
        ? html`<label for=${domId(k("miles"))}>Miles</label>
          <input id=${domId(k("miles"))} inputmode="numeric" .value=${e.miles} ?disabled=${busy} aria-invalid=${invalidFlag(k("miles"))} aria-describedby=${domId(k("miles")) + "-error"} @input=${(ev: Event) => setField(id, "miles", textOf(ev))} @blur=${() => leave(k("miles"))} />
          ${note(k("miles"))}
          <span class="worth">${money(expenseCents(e))}</span>`
        : html`<label for=${domId(k("amount"))}>Amount</label>
          <input id=${domId(k("amount"))} inputmode="decimal" .value=${e.amount} ?disabled=${busy} aria-invalid=${invalidFlag(k("amount"))} aria-describedby=${domId(k("amount")) + "-error"} @input=${(ev: Event) => setField(id, "amount", textOf(ev))} @blur=${() => leave(k("amount"))} />
          ${note(k("amount"))}`}
      <button type="button" ?disabled=${busy || claim.expenses.length < 2} @click=${() => removeExpense(id)}>Remove</button>
    </li>`;
}

function view() {
  const busy = ui.sending;
  return html`<h1>Expense claim</h1>
    <form @submit=${(ev: Event) => {
      ev.preventDefault();
      void send();
    }}>
      <div class="field">
        <label for="f-name">Your name</label>
        <input id="f-name" .value=${claim.name} ?disabled=${busy} aria-invalid=${invalidFlag("name")} aria-describedby="f-name-error" @input=${(ev: Event) => {
          claim.name = textOf(ev);
          changed("name");
          draw();
        }} @blur=${() => leave("name")} />
        ${note("name")}
      </div>
      <div class="field">
        <label for="f-account">Account number</label>
        <input id="f-account" inputmode="numeric" .value=${claim.account} ?disabled=${busy} aria-invalid=${invalidFlag("account")} aria-describedby="f-account-error" @input=${(ev: Event) => {
          claim.account = textOf(ev);
          changed("account");
          draw();
        }} @blur=${() => leave("account")} />
        ${note("account")}
      </div>
      <ul aria-label="Expenses">${claim.expenses.map((e) => row(e))}</ul>
      <p><button type="button" ?disabled=${busy} @click=${addExpense}>Add an expense</button></p>
      <p>Total: ${money(totalCents())}</p>
      ${needsReason()
        ? html`<div class="field">
            <label for="f-reason">Reason</label>
            <input id="f-reason" .value=${claim.reason} ?disabled=${busy} aria-invalid=${invalidFlag("reason")} aria-describedby="f-reason-error" @input=${(ev: Event) => {
              claim.reason = textOf(ev);
              changed("reason");
              draw();
            }} @blur=${() => leave("reason")} />
            ${note("reason")}
          </div>`
        : null}
      <p><button type="submit" ?disabled=${busy}>Send</button></p>
      ${ui.notes.length > 0 ? html`<p class="error" role="alert">${ui.notes.join(" ")}</p>` : null}
      <p role="status">${ui.notice}</p>
    </form>`;
}

draw();
