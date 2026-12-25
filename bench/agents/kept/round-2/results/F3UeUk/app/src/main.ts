import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const KINDS = ["Train", "Meals", "Material", "Car"] as const;
type Kind = (typeof KINDS)[number];

type Expense = { id: number; kind: Kind; for: string; amount: string; miles: string };

const MILE_CENTS = 60; // a mile is worth $0.60
const MEALS_LIMIT_CENTS = 4000; // meals are at most $40.00
const REASON_LIMIT_CENTS = 50000; // above $500.00 a reason is needed
const CANNOT_SEND = "The claim could not be sent";

const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [] as Expense[],
  nextId: 1,
  // Fields that the user has left, or that Send has checked. Their messages show when wrong.
  shown: {} as Record<string, boolean>,
  // Texts from the server, by field key. Empty means none.
  serverErrors: {} as Record<string, string>,
  // Text near Send, for errors that name no field.
  general: "",
  // "Claim E-17 was sent"
  done: "",
  sending: false,
  // Counts the presses of Send, so that the page renders again after each one.
  tries: 0,
});

// Set when focus should move to a field after the next render.
let pendingFocus = "";

function emptyExpense(): Expense {
  return { id: claim.nextId++, kind: "Train", for: "", amount: "", miles: "" };
}

function addExpense(): void {
  claim.expenses.push(emptyExpense());
}

function removeExpense(id: number): void {
  claim.expenses = claim.expenses.filter((e) => e.id !== id);
}

// Cents for an amount that is more than 0 and has at most two digits after the point.
function parseCents(text: string): number | null {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

// Miles: a whole number that is more than 0.
function parseMiles(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const miles = Number(t);
  return Number.isSafeInteger(miles) && miles > 0 ? miles : null;
}

// What an expense counts for in the total. A wrong or missing value counts as 0.
function worth(e: Expense): number {
  if (e.kind === "Car") {
    const miles = parseMiles(e.miles);
    return miles === null ? 0 : miles * MILE_CENTS;
  }
  const cents = parseCents(e.amount);
  if (cents === null) return 0;
  if (e.kind === "Meals" && cents > MEALS_LIMIT_CENTS) return 0;
  return cents;
}

function total(): number {
  return claim.expenses.reduce((sum, e) => sum + worth(e), 0);
}

function needsReason(): boolean {
  return total() > REASON_LIMIT_CENTS;
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

// The fields that are on the page now, in the order of the page.
function fieldKeys(): string[] {
  const keys = ["name", "account"];
  for (const e of claim.expenses) {
    keys.push(`e${e.id}-kind`, `e${e.id}-for`, e.kind === "Car" ? `e${e.id}-miles` : `e${e.id}-amount`);
  }
  if (needsReason()) keys.push("reason");
  return keys;
}

// The message of a field if it is wrong, or "" if it is right or does not apply.
function problem(key: string): string {
  if (key === "name") return claim.name.trim() ? "" : "Please enter your name";
  if (key === "account") return /^\d{8,12}$/.test(claim.account.trim()) ? "" : "Please enter 8 to 12 digits";
  if (key === "reason") return needsReason() && !claim.reason.trim() ? "Please give a reason" : "";
  const m = /^e(\d+)-(kind|for|amount|miles)$/.exec(key);
  if (!m) return "";
  const e = claim.expenses.find((x) => x.id === Number(m[1]));
  if (!e) return "";
  switch (m[2]) {
    case "for":
      return e.for.trim() ? "" : "Please say what it was for";
    case "amount": {
      if (e.kind === "Car") return "";
      const cents = parseCents(e.amount);
      if (cents === null) return "Please enter an amount";
      if (e.kind === "Meals" && cents > MEALS_LIMIT_CENTS) return "Meals are at most $40.00";
      return "";
    }
    case "miles":
      if (e.kind !== "Car") return "";
      return parseMiles(e.miles) === null ? "Please enter the miles" : "";
    default:
      return "";
  }
}

// The text shown at a field: the server's text until the field changes, else the local message once the field was left.
function message(key: string): string {
  return claim.serverErrors[key] || (claim.shown[key] ? problem(key) : "");
}

function markShown(key: string): void {
  claim.shown[key] = true;
}

function changed(key: string): void {
  claim.serverErrors[key] = "";
}

function resetClaim(): void {
  claim.reason = "";
  claim.expenses = [emptyExpense()];
  claim.shown = {};
  claim.serverErrors = {};
  claim.general = "";
}

type ApiError = { field: string; expense?: number; text: string };

function readBody(body: unknown): { number?: string; error?: string; errors: ApiError[] } {
  const result: { number?: string; error?: string; errors: ApiError[] } = { errors: [] };
  if (typeof body !== "object" || body === null) return result;
  const b = body as Record<string, unknown>;
  if (typeof b.number === "string") result.number = b.number;
  if (typeof b.error === "string") result.error = b.error;
  if (Array.isArray(b.errors)) {
    for (const item of b.errors) {
      if (typeof item !== "object" || item === null) continue;
      const e = item as Record<string, unknown>;
      if (typeof e.field !== "string" || typeof e.text !== "string") continue;
      const expense = typeof e.expense === "number" ? e.expense : undefined;
      result.errors.push({ field: e.field, expense, text: e.text });
    }
  }
  return result;
}

async function sendClaim(): Promise<void> {
  // The expenses by id, so that server messages stay with their expense.
  const ids = claim.expenses.map((e) => e.id);
  const expenses = claim.expenses.map((e) =>
    e.kind === "Car"
      ? { kind: e.kind, for: e.for.trim(), miles: parseMiles(e.miles) ?? 0 }
      : { kind: e.kind, for: e.for.trim(), amount: parseCents(e.amount) ?? 0 }
  );
  const payload: { name: string; account: string; expenses: unknown[]; reason?: string } = {
    name: claim.name.trim(),
    account: claim.account.trim(),
    expenses,
  };
  if (needsReason()) payload.reason = claim.reason.trim();

  claim.sending = true;
  let response: Response;
  try {
    response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    claim.general = CANNOT_SEND;
    claim.sending = false;
    return;
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  const data = readBody(body);

  if (response.ok) {
    const number = data.number ? `Claim ${data.number} was sent` : "Claim was sent";
    resetClaim();
    claim.done = number;
    claim.sending = false;
    return;
  }

  // Map the server's fields to the fields on the page. Those that are not on the page are shown near Send.
  const onPage = new Set(fieldKeys());
  const serverErrors: Record<string, string> = {};
  const general: string[] = [];
  for (const err of data.errors) {
    const key = err.expense === undefined ? err.field : ids[err.expense] === undefined ? "" : `e${ids[err.expense]}-${err.field}`;
    if (key && onPage.has(key)) {
      serverErrors[key] = serverErrors[key] ? `${serverErrors[key]} ${err.text}` : err.text;
    } else {
      general.push(err.text);
    }
  }
  if (data.errors.length === 0) general.push(data.error ?? CANNOT_SEND);

  claim.serverErrors = serverErrors;
  claim.general = general.join(" ");
  pendingFocus = fieldKeys().find((key) => serverErrors[key]) ?? "";
  claim.sending = false;
}

function onSubmit(event: Event): void {
  event.preventDefault();
  if (claim.sending) return;
  claim.done = "";
  claim.general = "";
  claim.serverErrors = {};
  const keys = fieldKeys();
  for (const key of keys) markShown(key);
  const wrong = keys.filter((key) => problem(key) !== "");
  if (wrong.length > 0) {
    pendingFocus = wrong[0];
    claim.tries++;
    return;
  }
  claim.tries++;
  void sendClaim();
}

// A label and a field, with the message below it. The label is not inside the message, so the name stays "Your name".
function field(key: string, label: string, control: ReturnType<typeof html>) {
  return html`<div class="field">
    <label for=${key}>${label}</label>
    ${control}
    <span class="msg">${message(key)}</span>
  </div>`;
}

class ClaimForm extends JodsElement {
  render() {
    const sum = total();
    return html`
      <h1>Expense claim</h1>
      <form data-attempt=${claim.tries} @submit=${onSubmit}>
        <fieldset ?disabled=${claim.sending}>
          ${field(
            "name",
            "Your name",
            html`<input id="name" data-key="name" .value=${claim.name}
              @input=${(e: Event & { target: HTMLInputElement }) => { claim.name = e.target.value; changed("name"); }}
              @blur=${() => markShown("name")} />`
          )}
          ${field(
            "account",
            "Account number",
            html`<input id="account" data-key="account" inputmode="numeric" .value=${claim.account}
              @input=${(e: Event & { target: HTMLInputElement }) => { claim.account = e.target.value; changed("account"); }}
              @blur=${() => markShown("account")} />`
          )}

          <ul aria-label="Expenses">
            ${claim.expenses.map((exp) => {
              const kindKey = `e${exp.id}-kind`;
              const forKey = `e${exp.id}-for`;
              const amountKey = `e${exp.id}-amount`;
              const milesKey = `e${exp.id}-miles`;
              return html`<li key=${exp.id}>
                <div class="field">
                  <label for=${kindKey}>Kind</label>
                  <select id=${kindKey} data-key=${kindKey}
                    @change=${(e: Event & { target: HTMLSelectElement }) => { exp.kind = e.target.value as Kind; changed(kindKey); }}>
                    ${KINDS.map((k) => html`<option value=${k} ?selected=${exp.kind === k}>${k}</option>`)}
                  </select>
                </div>
                ${field(
                  forKey,
                  "What for",
                  html`<input id=${forKey} data-key=${forKey} .value=${exp.for}
                    @input=${(e: Event & { target: HTMLInputElement }) => { exp.for = e.target.value; changed(forKey); }}
                    @blur=${() => markShown(forKey)} />`
                )}
                ${exp.kind === "Car"
                  ? field(
                      milesKey,
                      "Miles",
                      html`<input id=${milesKey} data-key=${milesKey} inputmode="numeric" .value=${exp.miles}
                        @input=${(e: Event & { target: HTMLInputElement }) => { exp.miles = e.target.value; changed(milesKey); }}
                        @blur=${() => markShown(milesKey)} />
                        <span class="worth">${money(worth(exp))}</span>`
                    )
                  : field(
                      amountKey,
                      "Amount",
                      html`<input id=${amountKey} data-key=${amountKey} inputmode="decimal" .value=${exp.amount}
                        @input=${(e: Event & { target: HTMLInputElement }) => { exp.amount = e.target.value; changed(amountKey); }}
                        @blur=${() => markShown(amountKey)} />`
                    )}
                <button type="button" ?disabled=${claim.expenses.length < 2} @click=${() => removeExpense(exp.id)}>Remove</button>
              </li>`;
            })}
          </ul>
          <button type="button" @click=${() => addExpense()}>Add an expense</button>

          <p class="total">Total: ${money(sum)}</p>

          ${sum > REASON_LIMIT_CENTS
            ? field(
                "reason",
                "Reason",
                html`<input id="reason" data-key="reason" .value=${claim.reason}
                  @input=${(e: Event & { target: HTMLInputElement }) => { claim.reason = e.target.value; changed("reason"); }}
                  @blur=${() => markShown("reason")} />`
              )
            : null}
        </fieldset>

        <p class="msg general">${claim.general}</p>
        <button type="submit" ?disabled=${claim.sending}>Send</button>
      </form>
      <p role="status">${claim.done}</p>
    `;
  }

  onrender() {
    if (!pendingFocus || claim.sending) return;
    const el = this.querySelector<HTMLElement>(`[data-key="${pendingFocus}"]`);
    pendingFocus = "";
    el?.focus();
  }
}

addExpense();
ClaimForm.define("expense-claim");
document.querySelector("#app")!.append(document.createElement("expense-claim"));
