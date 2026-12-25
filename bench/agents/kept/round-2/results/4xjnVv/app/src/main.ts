import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
// A message under a field. `server` messages come from the server and stay until the field changes.
type Msg = { text: string; server: boolean } | null;
type TopField = "name" | "account" | "reason";
type ExpenseField = "for" | "amount" | "miles";

type Expense = {
  id: number;
  kind: Kind;
  for: string;
  amount: string;
  miles: string;
  msg: Record<ExpenseField, Msg>;
};

const REASON_ABOVE_CENTS = 50000; // a reason is asked for when the total is more than $500
const MEALS_MAX_CENTS = 4000; // meals are at most $40.00
const MILE_CENTS = 60; // a mile is worth $0.60

// Ids keep a message with its own expense when others are added or removed.
let nextId = 1;

function newExpense(): Expense {
  return {
    id: nextId++,
    kind: "Train",
    for: "",
    amount: "",
    miles: "",
    msg: { for: null, amount: null, miles: null },
  };
}

const form = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()],
  msgs: { name: null as Msg, account: null as Msg, reason: null as Msg },
  sending: false,
  notice: "", // "Claim E-17 was sent"
  general: "", // server message without a field, or "could not be sent", shown near Send
  focusId: "", // id of the field to focus after the next render
  total: computed((): number => form.expenses.reduce((sum, e) => sum + valueCents(e), 0)),
  reasonShown: computed((): boolean => form.total > REASON_ABOVE_CENTS),
});

// ---- Parsing and rules ----

// "12", "12.5", "12.50" become cents. Anything else gives null.
function parseCents(text: string): number | null {
  const m = /^(\d*)(?:\.(\d{1,2}))?$/.exec(text);
  if (!m || (m[1] === "" && m[2] === undefined)) return null;
  return Number(m[1] || "0") * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}

function amountCents(e: Expense): number | null {
  const cents = parseCents(e.amount.trim());
  if (cents === null || cents <= 0) return null;
  if (e.kind === "Meals" && cents > MEALS_MAX_CENTS) return null;
  return cents;
}

function milesCount(e: Expense): number | null {
  const text = e.miles.trim();
  if (!/^\d+$/.test(text) || Number(text) <= 0) return null;
  return Number(text);
}

function carCents(e: Expense): number {
  return (milesCount(e) ?? 0) * MILE_CENTS;
}

// What an expense counts in the total: a wrong or missing amount or mileage counts as 0.
function valueCents(e: Expense): number {
  return e.kind === "Car" ? carCents(e) : (amountCents(e) ?? 0);
}

function topError(field: TopField): string | null {
  if (field === "name") return form.name.trim() ? null : "Please enter your name";
  if (field === "account") {
    return /^\d{8,12}$/.test(form.account.trim()) ? null : "Please enter 8 to 12 digits";
  }
  return form.reason.trim() ? null : "Please give a reason";
}

function expenseError(e: Expense, field: ExpenseField): string | null {
  if (field === "for") return e.for.trim() ? null : "Please say what it was for";
  if (field === "amount") {
    if (e.kind === "Car") return null;
    const cents = parseCents(e.amount.trim());
    if (cents === null || cents <= 0) return "Please enter an amount";
    return amountCents(e) === null ? "Meals are at most $40.00" : null;
  }
  if (e.kind !== "Car") return null;
  return milesCount(e) === null ? "Please enter the miles" : null;
}

function showsField(e: Expense, field: ExpenseField): boolean {
  if (field === "miles") return e.kind === "Car";
  if (field === "amount") return e.kind !== "Car";
  return true;
}

function isTop(f: string): f is TopField {
  return f === "name" || f === "account" || f === "reason";
}

function isExpenseField(f: string): f is ExpenseField {
  return f === "for" || f === "amount" || f === "miles";
}

function fid(id: number, field: ExpenseField | "kind"): string {
  return `e${id}-${field}`;
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

// ---- Messages ----

function msgFor(error: string | null): Msg {
  return error ? { text: error, server: false } : null;
}

// Leaving a field: a wrong field gets its message, a right one none. A server message stays.
function onLeave(current: Msg, error: string | null): Msg {
  if (current?.server) return { text: current.text, server: true };
  return msgFor(error);
}

// Typing: no new message appears. A message already there is updated or goes away.
// A server message goes away as soon as the field changes.
function onType(current: Msg, error: string | null): Msg {
  if (!current || current.server) return null;
  return msgFor(error);
}

// Kind changed: a message of a field that is shown again is updated. A server message stays.
function recheck(current: Msg, error: string | null): Msg {
  if (!current) return null;
  if (current.server) return { text: current.text, server: true };
  return msgFor(error);
}

// The reason is only shown above the limit, so its message goes with it.
function tidy() {
  if (!form.reasonShown) form.msgs.reason = null;
}

// ---- Actions ----

function typeTop(field: TopField, value: string) {
  form[field] = value;
  form.msgs[field] = onType(form.msgs[field], topError(field));
}

function leaveTop(field: TopField) {
  if (field === "reason" && !form.reasonShown) return;
  form.msgs[field] = onLeave(form.msgs[field], topError(field));
}

function typeExpense(e: Expense, field: ExpenseField, value: string) {
  e[field] = value;
  e.msg[field] = onType(e.msg[field], expenseError(e, field));
  tidy();
}

function leaveExpense(e: Expense, field: ExpenseField) {
  e.msg[field] = onLeave(e.msg[field], expenseError(e, field));
}

function setKind(e: Expense, kind: Kind) {
  e.kind = kind;
  e.msg.amount = recheck(e.msg.amount, expenseError(e, "amount"));
  e.msg.miles = recheck(e.msg.miles, expenseError(e, "miles"));
  tidy();
}

function addExpense() {
  form.expenses.push(newExpense());
}

function removeExpense(id: number) {
  if (form.expenses.length < 2) return;
  form.expenses = form.expenses.filter((e) => e.id !== id);
  tidy();
}

// Pressing Send: every wrong field gets its message. Returns the wrong fields in page order.
function checkAll(): string[] {
  const wrong: string[] = [];
  for (const field of ["name", "account"] as const) {
    const error = topError(field);
    form.msgs[field] = onLeave(form.msgs[field], error);
    if (error) wrong.push(field);
  }
  for (const e of form.expenses) {
    const fields: ExpenseField[] = e.kind === "Car" ? ["for", "miles"] : ["for", "amount"];
    for (const field of fields) {
      const error = expenseError(e, field);
      e.msg[field] = onLeave(e.msg[field], error);
      if (error) wrong.push(fid(e.id, field));
    }
  }
  if (form.reasonShown) {
    const error = topError("reason");
    form.msgs.reason = onLeave(form.msgs.reason, error);
    if (error) wrong.push("reason");
  } else {
    form.msgs.reason = null;
  }
  return wrong;
}

function clearServerMessages() {
  for (const field of ["name", "account", "reason"] as const) {
    if (form.msgs[field]?.server) form.msgs[field] = null;
  }
  for (const e of form.expenses) {
    for (const field of ["for", "amount", "miles"] as const) {
      if (e.msg[field]?.server) e.msg[field] = null;
    }
  }
}

function resetForm() {
  form.expenses = [newExpense()];
  form.reason = "";
  form.msgs.name = null;
  form.msgs.account = null;
  form.msgs.reason = null;
}

function payload() {
  return {
    name: form.name.trim(),
    account: form.account.trim(),
    expenses: form.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: milesCount(e) ?? 0 }
        : { kind: e.kind, for: e.for.trim(), amount: amountCents(e) ?? 0 }
    ),
    ...(form.reasonShown ? { reason: form.reason.trim() } : {}),
  };
}

// Puts the server's texts on their fields. Those it cannot place go near Send.
function showServerErrors(data: any, ids: number[]) {
  const errors: any[] = Array.isArray(data?.errors) ? data.errors : [];
  const rest: string[] = [];
  if (errors.length === 0) {
    rest.push(typeof data?.error === "string" && data.error ? data.error : "The claim could not be sent");
  }
  for (const err of errors) {
    const text = typeof err?.text === "string" && err.text ? err.text : "The claim could not be sent";
    const field: string = typeof err?.field === "string" ? err.field : "";
    const index: unknown = err?.expense;
    const msg: Msg = { text, server: true };
    const e = typeof index === "number" ? form.expenses.find((x) => x.id === ids[index]) : undefined;
    if (index === undefined && isTop(field)) {
      if (field !== "reason" || form.reasonShown) form.msgs[field] = msg;
      else rest.push(text);
    } else if (e && isExpenseField(field) && showsField(e, field)) {
      e.msg[field] = msg;
    } else {
      rest.push(text);
    }
  }
  form.general = rest.join(" ");
}

async function send() {
  if (form.sending) return;
  form.notice = "";
  const wrong = checkAll();
  if (wrong.length > 0) {
    form.focusId = wrong[0];
    return;
  }
  const ids = form.expenses.map((e) => e.id);
  const body = JSON.stringify(payload());
  clearServerMessages();
  form.general = "";
  form.sending = true;
  try {
    const res = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
    const data = await res.json().catch(() => null);
    if (res.ok) {
      resetForm();
      form.notice = data?.number ? `Claim ${data.number} was sent` : "The claim was sent";
    } else {
      showServerErrors(data, ids);
    }
  } catch {
    form.general = "The claim could not be sent";
  } finally {
    form.sending = false;
  }
}

// ---- Page ----

class ClaimForm extends JodsElement {
  onrender() {
    const id = form.focusId;
    if (!id) return;
    form.focusId = "";
    (document.getElementById(id) as HTMLElement | null)?.focus();
  }

  render() {
    return html`
      <h1>Expense claim</h1>
      <form @submit=${send}>
        <div class="field">
          <label for="name">Your name</label>
          <input id="name" .value=${form.name} ?disabled=${form.sending}
            aria-invalid=${form.msgs.name ? "true" : "false"}
            @input=${(ev) => typeTop("name", ev.target.value)}
            @blur=${() => leaveTop("name")} />
          <span class="error">${form.msgs.name?.text ?? ""}</span>
        </div>

        <div class="field">
          <label for="account">Account number</label>
          <input id="account" inputmode="numeric" .value=${form.account} ?disabled=${form.sending}
            aria-invalid=${form.msgs.account ? "true" : "false"}
            @input=${(ev) => typeTop("account", ev.target.value)}
            @blur=${() => leaveTop("account")} />
          <span class="error">${form.msgs.account?.text ?? ""}</span>
        </div>

        <ul aria-label="Expenses">
          ${form.expenses.map(
            (e) => html`<li key=${e.id} class="expense">
              <div class="field">
                <label for=${fid(e.id, "kind")}>Kind</label>
                <select id=${fid(e.id, "kind")} .value=${e.kind} ?disabled=${form.sending}
                  @change=${(ev) => setKind(e, ev.target.value)}>
                  <option value="Train">Train</option>
                  <option value="Meals">Meals</option>
                  <option value="Material">Material</option>
                  <option value="Car">Car</option>
                </select>
              </div>

              <div class="field">
                <label for=${fid(e.id, "for")}>What for</label>
                <input id=${fid(e.id, "for")} .value=${e.for} ?disabled=${form.sending}
                  aria-invalid=${e.msg.for ? "true" : "false"}
                  @input=${(ev) => typeExpense(e, "for", ev.target.value)}
                  @blur=${() => leaveExpense(e, "for")} />
                <span class="error">${e.msg.for?.text ?? ""}</span>
              </div>

              ${e.kind === "Car"
                ? html`<div class="field">
                    <label for=${fid(e.id, "miles")}>Miles</label>
                    <input id=${fid(e.id, "miles")} inputmode="numeric" .value=${e.miles} ?disabled=${form.sending}
                      aria-invalid=${e.msg.miles ? "true" : "false"}
                      @input=${(ev) => typeExpense(e, "miles", ev.target.value)}
                      @blur=${() => leaveExpense(e, "miles")} />
                    <span class="worth">${money(carCents(e))}</span>
                    <span class="error">${e.msg.miles?.text ?? ""}</span>
                  </div>`
                : html`<div class="field">
                    <label for=${fid(e.id, "amount")}>Amount</label>
                    <input id=${fid(e.id, "amount")} inputmode="decimal" .value=${e.amount} ?disabled=${form.sending}
                      aria-invalid=${e.msg.amount ? "true" : "false"}
                      @input=${(ev) => typeExpense(e, "amount", ev.target.value)}
                      @blur=${() => leaveExpense(e, "amount")} />
                    <span class="error">${e.msg.amount?.text ?? ""}</span>
                  </div>`}

              <button type="button" ?disabled=${form.expenses.length < 2 || form.sending}
                @click=${() => removeExpense(e.id)}>Remove</button>
            </li>`
          )}
        </ul>

        <button type="button" ?disabled=${form.sending} @click=${addExpense}>Add an expense</button>

        <p class="total">Total: ${money(form.total)}</p>

        ${form.reasonShown
          ? html`<div class="field">
              <label for="reason">Reason</label>
              <input id="reason" .value=${form.reason} ?disabled=${form.sending}
                aria-invalid=${form.msgs.reason ? "true" : "false"}
                @input=${(ev) => typeTop("reason", ev.target.value)}
                @blur=${() => leaveTop("reason")} />
              <span class="error">${form.msgs.reason?.text ?? ""}</span>
            </div>`
          : null}

        <div>
          <button type="submit" ?disabled=${form.sending}>Send</button>
        </div>
        <p class="notice">${form.notice}</p>
        <p class="error">${form.general}</p>
      </form>
    `;
  }
}
ClaimForm.define("claim-form");

document.querySelector("#app")!.innerHTML = "<claim-form></claim-form>";
