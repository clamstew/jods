import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type Expense = { id: number; kind: Kind; for: string; amount: string; miles: string };

const KINDS: Kind[] = ["Train", "Meals", "Material", "Car"];
const MILE_CENTS = 60; // $0.60 a mile
const MEALS_LIMIT = 4000; // $40.00
const REASON_OVER = 50000; // a reason is needed above $500.00
const EXPENSE_FIELDS = ["kind", "for", "amount", "miles"];

// The claim as it is typed. Not saved, no undo: a page reload starts a new claim.
const form = store({
  name: "",
  account: "",
  reason: "",
  expenses: [{ id: 1, kind: "Train", for: "", amount: "", miles: "" }] as Expense[],
  nextId: 2,
  // Message per field, by key: "name", "account", "reason", or "<expense id>:<field>".
  messages: {} as Record<string, string>,
  // Messages the server gave without a field, shown near Send.
  sendMessage: "",
  notice: "",
  sending: false,
  total: computed((): number => form.expenses.reduce((sum, e) => sum + valueCents(e), 0)),
});

// Digits with at most two after the point, as cents. Null if it is not an amount.
function parseCents(text: string): number | null {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}

// A whole number of miles above 0, or null.
function parseMiles(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

// What an expense counts in the total. A wrong or missing amount counts as 0.
function valueCents(e: Expense): number {
  if (e.kind === "Car") return (parseMiles(e.miles) ?? 0) * MILE_CENTS;
  const c = parseCents(e.amount);
  if (c === null || c <= 0) return 0;
  if (e.kind === "Meals" && c > MEALS_LIMIT) return 0;
  return c;
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

function keyOf(id: number, field: string): string {
  return `${id}:${field}`;
}

function domId(key: string): string {
  return "f-" + key.replace(":", "-");
}

// The message for one field, or null if it is right. Fields that are not shown count as right.
function problemOf(key: string): string | null {
  if (key === "name") return form.name.trim() ? null : "Please enter your name";
  if (key === "account") return /^\d{8,12}$/.test(form.account.trim()) ? null : "Please enter 8 to 12 digits";
  if (key === "reason") return form.total > REASON_OVER && !form.reason.trim() ? "Please give a reason" : null;
  const [idText, field] = key.split(":");
  const e = form.expenses.find(x => x.id === Number(idText));
  if (!e) return null;
  if (field === "for") return e.for.trim() ? null : "Please say what it was for";
  if (field === "miles") return e.kind === "Car" && parseMiles(e.miles) === null ? "Please enter the miles" : null;
  if (field === "amount") {
    if (e.kind === "Car") return null;
    const c = parseCents(e.amount);
    if (c === null || c <= 0) return "Please enter an amount";
    if (e.kind === "Meals" && c > MEALS_LIMIT) return "Meals are at most $40.00";
  }
  return null;
}

// The keys of the fields that are shown, in the order they are on the page.
function fieldKeys(): string[] {
  const keys = ["name", "account"];
  for (const e of form.expenses) {
    keys.push(keyOf(e.id, "for"), keyOf(e.id, e.kind === "Car" ? "miles" : "amount"));
  }
  if (form.total > REASON_OVER) keys.push("reason");
  return keys;
}

// A field got a message only when it is left wrong. A shown message follows the field until it is right.
function leave(key: string) {
  const text = problemOf(key);
  if (text) form.messages[key] = text;
}

function changed(key: string) {
  if (key in form.messages) {
    const text = problemOf(key);
    if (text) form.messages[key] = text;
    else delete form.messages[key];
  }
}

function clearMessages() {
  for (const key of Object.keys(form.messages)) delete form.messages[key];
}

function newExpense(): Expense {
  return { id: form.nextId++, kind: "Train", for: "", amount: "", miles: "" };
}

function addExpense() {
  form.expenses.push(newExpense());
}

function removeExpense(id: number) {
  if (form.expenses.length === 1) return;
  form.expenses = form.expenses.filter(x => x.id !== id);
  for (const key of Object.keys(form.messages)) {
    if (key.startsWith(`${id}:`)) delete form.messages[key];
  }
}

function focusKey(key: string) {
  document.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus();
}

// Where a message from the server goes, or null if it has no field on the page.
function keyFor(err: any, ids: number[]): string | null {
  const field = typeof err?.field === "string" ? err.field : "";
  if (field === "name" || field === "account") return field;
  if (field === "reason") return form.total > REASON_OVER ? "reason" : null;
  const index = err?.expense;
  if (typeof index !== "number" || ids[index] === undefined) return null;
  const e = form.expenses.find(x => x.id === ids[index]);
  if (!e) return null;
  if (field === "miles") return e.kind === "Car" ? keyOf(e.id, "miles") : null;
  if (field === "amount") return e.kind !== "Car" ? keyOf(e.id, "amount") : null;
  if (field === "for") return keyOf(e.id, "for");
  return null;
}

function sent(number: string) {
  form.notice = number ? `Claim ${number} was sent` : "The claim was sent";
  form.expenses = [newExpense()];
  form.reason = "";
  clearMessages();
}

function refused(ids: number[], data: any) {
  const general: string[] = [];
  let placed = false;
  const errors: any[] = Array.isArray(data?.errors) ? data.errors : [];
  for (const err of errors) {
    const text = typeof err?.text === "string" && err.text ? err.text : "The claim could not be sent";
    const key = keyFor(err, ids);
    if (key) {
      form.messages[key] = text;
      placed = true;
    } else {
      general.push(text);
    }
  }
  if (typeof data?.error === "string" && data.error) general.push(data.error);
  if (!placed && general.length === 0) general.push("The claim could not be sent");
  form.sendMessage = general.join(" ");
}

async function send() {
  if (form.sending) return;
  form.notice = "";
  form.sendMessage = "";
  clearMessages();

  let first: string | null = null;
  for (const key of fieldKeys()) {
    const text = problemOf(key);
    if (text) {
      form.messages[key] = text;
      first ??= key;
    }
  }
  if (first) {
    focusKey(first);
    return;
  }

  const ids = form.expenses.map(x => x.id);
  const body = {
    name: form.name.trim(),
    account: form.account.trim(),
    expenses: form.expenses.map(x =>
      x.kind === "Car"
        ? { kind: x.kind, for: x.for.trim(), miles: parseMiles(x.miles) ?? 0 }
        : { kind: x.kind, for: x.for.trim(), amount: parseCents(x.amount) ?? 0 }
    ),
    ...(form.total > REASON_OVER ? { reason: form.reason.trim() } : {}),
  };

  form.sending = true;
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data: any = await response.json().catch(() => null);
    if (response.ok) {
      sent(typeof data?.number === "string" ? data.number : "");
    } else {
      refused(ids, data);
    }
  } catch {
    form.sendMessage = "The claim could not be sent";
  } finally {
    form.sending = false;
  }
}

const msg = (key: string) =>
  form.messages[key] ? html`<span class="error" role="alert">${form.messages[key]}</span>` : null;

class ClaimForm extends JodsElement {
  render() {
    return html`
      <h1>Expense claim</h1>
      <form @submit=${send}>
        <p>
          <label for=${domId("name")}>Your name</label>
          <input id=${domId("name")} data-key="name" .value=${form.name}
            @input=${e => { form.name = e.target.value; changed("name"); }}
            @blur=${() => leave("name")} />
          ${msg("name")}
        </p>
        <p>
          <label for=${domId("account")}>Account number</label>
          <input id=${domId("account")} data-key="account" inputmode="numeric" .value=${form.account}
            @input=${e => { form.account = e.target.value; changed("account"); }}
            @blur=${() => leave("account")} />
          ${msg("account")}
        </p>

        <ul aria-label="Expenses">
          ${form.expenses.map(x => {
            const forKey = keyOf(x.id, "for");
            const amountKey = keyOf(x.id, "amount");
            const milesKey = keyOf(x.id, "miles");
            return html`<li key=${x.id}>
              <label for=${domId(keyOf(x.id, "kind"))}>Kind</label>
              <select id=${domId(keyOf(x.id, "kind"))} data-key=${keyOf(x.id, "kind")}
                @change=${e => {
                  x.kind = e.target.value;
                  changed(amountKey);
                  changed(milesKey);
                }}>
                ${KINDS.map(k => html`<option value=${k} ?selected=${x.kind === k}>${k}</option>`)}
              </select>

              <label for=${domId(forKey)}>What for</label>
              <input id=${domId(forKey)} data-key=${forKey} .value=${x.for}
                @input=${e => { x.for = e.target.value; changed(forKey); }}
                @blur=${() => leave(forKey)} />
              ${msg(forKey)}

              ${x.kind === "Car"
                ? html`<label for=${domId(milesKey)}>Miles</label>
                    <input id=${domId(milesKey)} data-key=${milesKey} inputmode="numeric" .value=${x.miles}
                      @input=${e => { x.miles = e.target.value; changed(milesKey); }}
                      @blur=${() => leave(milesKey)} />
                    <span class="worth">${money(valueCents(x))}</span>
                    ${msg(milesKey)}`
                : html`<label for=${domId(amountKey)}>Amount</label>
                    <input id=${domId(amountKey)} data-key=${amountKey} inputmode="decimal" .value=${x.amount}
                      @input=${e => { x.amount = e.target.value; changed(amountKey); }}
                      @blur=${() => leave(amountKey)} />
                    ${msg(amountKey)}`}

              <button type="button" ?disabled=${form.expenses.length === 1}
                @click=${() => removeExpense(x.id)}>Remove</button>
            </li>`;
          })}
        </ul>
        <button type="button" @click=${addExpense}>Add an expense</button>

        <p>Total: ${money(form.total)}</p>

        ${form.total > REASON_OVER
          ? html`<p>
              <label for=${domId("reason")}>Reason</label>
              <input id=${domId("reason")} data-key="reason" .value=${form.reason}
                @input=${e => { form.reason = e.target.value; changed("reason"); }}
                @blur=${() => leave("reason")} />
              ${msg("reason")}
            </p>`
          : null}

        <p>
          <button ?disabled=${form.sending}>Send</button>
          ${form.sendMessage ? html`<span class="error" role="alert">${form.sendMessage}</span>` : null}
        </p>
        <p role="status">${form.notice}</p>
      </form>
    `;
  }
}
ClaimForm.define("claim-form");

document.querySelector("#app")!.append(document.createElement("claim-form"));
