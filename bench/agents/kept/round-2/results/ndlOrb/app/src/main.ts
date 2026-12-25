import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
const KINDS: Kind[] = ["Train", "Meals", "Material", "Car"];

const MILE_CENTS = 60; // a mile is worth $0.60
const MEALS_LIMIT = 4000; // $40.00
const REASON_LIMIT = 50000; // $500.00

const ACCOUNT = /^\d{8,12}$/;
const AMOUNT = /^(\d+(\.\d{0,2})?|\.\d{1,2})$/;
const MILES = /^\d+$/;

// `shown`: the message is shown (the field was wrong when left, or Send was pressed).
// `server`: the text the server gave for this field, until the field changes or Send is pressed again.
type Field = { value: string; shown: boolean; server: string };

function field(): Field {
  return { value: "", shown: false, server: "" };
}

type Expense = {
  id: number;
  kind: Kind;
  kindServer: string;
  for: Field;
  amount: Field;
  miles: Field;
};

let nextId = 1;
function newExpense(): Expense {
  return { id: nextId++, kind: "Train", kindServer: "", for: field(), amount: field(), miles: field() };
}

const form = store({
  name: field(),
  account: field(),
  reason: field(),
  expenses: [newExpense()] as Expense[],
  sending: false,
  status: "",
  general: "",
});

// Parses "12", "12.5", "12.50" into cents. Undefined if wrong or not more than 0.
function parseCents(text: string): number | undefined {
  const t = text.trim();
  if (!AMOUNT.test(t)) return undefined;
  const [whole, fraction = ""] = t.split(".");
  const cents = Number(whole || "0") * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : undefined;
}

function parseMiles(text: string): number | undefined {
  const t = text.trim();
  if (!MILES.test(t)) return undefined;
  const miles = Number(t);
  return Number.isSafeInteger(miles) && miles > 0 ? miles : undefined;
}

function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

// The error texts. Undefined means the field is right.
function nameError(): string | undefined {
  return form.name.value.trim() ? undefined : "Please enter your name";
}

function accountError(): string | undefined {
  return ACCOUNT.test(form.account.value.trim()) ? undefined : "Please enter 8 to 12 digits";
}

function reasonError(): string | undefined {
  return form.reason.value.trim() ? undefined : "Please give a reason";
}

function forError(x: Expense): string | undefined {
  return x.for.value.trim() ? undefined : "Please say what it was for";
}

function amountError(x: Expense): string | undefined {
  const cents = parseCents(x.amount.value);
  if (cents === undefined) return "Please enter an amount";
  if (x.kind === "Meals" && cents > MEALS_LIMIT) return "Meals are at most $40.00";
  return undefined;
}

function milesError(x: Expense): string | undefined {
  return parseMiles(x.miles.value) === undefined ? "Please enter the miles" : undefined;
}

// What an expense counts in the total. A wrong or missing amount or miles counts as 0.
function amountCents(x: Expense): number | undefined {
  return amountError(x) === undefined ? parseCents(x.amount.value) : undefined;
}

function expenseCents(x: Expense): number {
  if (x.kind === "Car") return (parseMiles(x.miles.value) ?? 0) * MILE_CENTS;
  return amountCents(x) ?? 0;
}

const total = computed((): number => form.expenses.reduce((sum, x) => sum + expenseCents(x), 0));

function needsReason(): boolean {
  return total() > REASON_LIMIT;
}

// The fields on the page now, in page order, with their current error.
type Check = { id: string; field: Field; error: string | undefined };

function visibleChecks(): Check[] {
  const checks: Check[] = [
    { id: "name", field: form.name, error: nameError() },
    { id: "account", field: form.account, error: accountError() },
  ];
  for (const x of form.expenses) {
    checks.push({ id: `e${x.id}-for`, field: x.for, error: forError(x) });
    if (x.kind === "Car") {
      checks.push({ id: `e${x.id}-miles`, field: x.miles, error: milesError(x) });
    } else {
      checks.push({ id: `e${x.id}-amount`, field: x.amount, error: amountError(x) });
    }
  }
  if (needsReason()) checks.push({ id: "reason", field: form.reason, error: reasonError() });
  return checks;
}

// A message is shown when it is wanted and the field is still wrong, else the server's text.
function message(f: Field, error: string | undefined): string {
  return (f.shown && error) || f.server;
}

// A message goes away as soon as its field is right.
function tidy(): void {
  for (const c of visibleChecks()) {
    if (c.error === undefined) c.field.shown = false;
  }
}

function typed(f: Field, text: string): void {
  f.value = text;
  f.server = "";
  tidy();
}

// Someone left a field: show its message if it is wrong.
function left(id: string): void {
  const c = visibleChecks().find((check) => check.id === id);
  if (c) c.field.shown = c.error !== undefined;
}

function addExpense(): void {
  form.expenses.push(newExpense());
}

function removeExpense(id: number): void {
  if (form.expenses.length > 1) form.expenses = form.expenses.filter((x) => x.id !== id);
  tidy();
}

type Payload = {
  name: string;
  account: string;
  expenses: { kind: Kind; for: string; amount?: number; miles?: number }[];
  reason?: string;
};

function buildPayload(): Payload {
  const payload: Payload = {
    name: form.name.value.trim(),
    account: form.account.value.trim(),
    expenses: form.expenses.map((x) =>
      x.kind === "Car"
        ? { kind: x.kind, for: x.for.value.trim(), miles: parseMiles(x.miles.value) ?? 0 }
        : { kind: x.kind, for: x.for.value.trim(), amount: amountCents(x) ?? 0 }
    ),
  };
  if (needsReason()) payload.reason = form.reason.value.trim();
  return payload;
}

type ServerError = { field?: unknown; expense?: unknown; text?: unknown };
type Body = { number?: unknown; errors?: unknown; error?: unknown };

// Puts a server message at its field. Returns the text if it has no field on the page.
// `snapshot` holds the expense ids as they were sent, so the message stays with its own expense.
function placeServerError(err: ServerError, snapshot: number[]): string | undefined {
  const text = typeof err.text === "string" && err.text ? err.text : "The claim could not be sent";
  if (err.field === "name") {
    form.name.server = text;
    return undefined;
  }
  if (err.field === "account") {
    form.account.server = text;
    return undefined;
  }
  if (err.field === "reason" && needsReason()) {
    form.reason.server = text;
    return undefined;
  }
  const id = typeof err.expense === "number" ? snapshot[err.expense] : undefined;
  const x = form.expenses.find((item) => item.id === id);
  if (x) {
    if (err.field === "kind") {
      x.kindServer = text;
      return undefined;
    }
    if (err.field === "for") {
      x.for.server = text;
      return undefined;
    }
    if (err.field === "amount" && x.kind !== "Car") {
      x.amount.server = text;
      return undefined;
    }
    if (err.field === "miles" && x.kind === "Car") {
      x.miles.server = text;
      return undefined;
    }
  }
  return text;
}

function resetAfterSent(number: string): void {
  form.status = `Claim ${number} was sent`;
  form.general = "";
  form.name.shown = false;
  form.name.server = "";
  form.account.shown = false;
  form.account.server = "";
  form.reason.value = "";
  form.reason.shown = false;
  form.reason.server = "";
  form.expenses = [newExpense()];
}

async function send(): Promise<void> {
  if (form.sending) return;
  form.status = "";
  form.general = "";

  const checks = visibleChecks();
  for (const c of checks) c.field.shown = c.error !== undefined;
  const firstWrong = checks.find((c) => c.error !== undefined);
  if (firstWrong) {
    const id = firstWrong.id;
    setTimeout(() => document.getElementById(id)?.focus(), 0);
    return;
  }

  // Old server messages go; the answer to this try sets new ones.
  form.name.server = "";
  form.account.server = "";
  form.reason.server = "";
  for (const x of form.expenses) {
    x.kindServer = "";
    x.for.server = "";
    x.amount.server = "";
    x.miles.server = "";
  }

  const snapshot = form.expenses.map((x) => x.id);
  const payload = buildPayload();
  form.sending = true;
  try {
    const res = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await res.json().catch(() => ({}))) as Body;
    if (res.ok && typeof body.number === "string") {
      resetAfterSent(body.number);
    } else {
      const errors = Array.isArray(body.errors) ? (body.errors as ServerError[]) : [];
      const loose = errors
        .map((err) => placeServerError(err, snapshot))
        .filter((text): text is string => text !== undefined);
      if (errors.length === 0) {
        loose.push(typeof body.error === "string" && body.error ? body.error : "The claim could not be sent");
      }
      form.general = loose.join(" ");
    }
  } catch {
    form.general = "The claim could not be sent";
  } finally {
    form.sending = false;
  }
}

class ClaimForm extends JodsElement {
  render() {
    const nameMsg = message(form.name, nameError());
    const accountMsg = message(form.account, accountError());
    const reasonMsg = message(form.reason, reasonError());
    const sum = total();

    return html`
      <form @submit=${send}>
        <p>
          <label for="name">Your name</label>
          <input
            id="name"
            .value=${form.name.value}
            aria-invalid=${nameMsg ? "true" : "false"}
            aria-describedby="name-msg"
            @input=${(event) => typed(form.name, event.target.value)}
            @blur=${() => left("name")}
          />
          <span id="name-msg" class="error">${nameMsg}</span>
        </p>

        <p>
          <label for="account">Account number</label>
          <input
            id="account"
            inputmode="numeric"
            .value=${form.account.value}
            aria-invalid=${accountMsg ? "true" : "false"}
            aria-describedby="account-msg"
            @input=${(event) => typed(form.account, event.target.value)}
            @blur=${() => left("account")}
          />
          <span id="account-msg" class="error">${accountMsg}</span>
        </p>

        <ul aria-label="Expenses">
          ${form.expenses.map((x) => {
            const id = `e${x.id}`;
            const forMsg = message(x.for, forError(x));
            const amountMsg = message(x.amount, amountError(x));
            const milesMsg = message(x.miles, milesError(x));
            return html`<li key=${x.id}>
              <p>
                <label for=${`${id}-kind`}>Kind</label>
                <select
                  id=${`${id}-kind`}
                  @change=${(event) => {
                    x.kind = event.target.value;
                    x.kindServer = "";
                    tidy();
                  }}
                >
                  ${KINDS.map((k) => html`<option .selected=${k === x.kind}>${k}</option>`)}
                </select>
                <span class="error">${x.kindServer}</span>
              </p>

              <p>
                <label for=${`${id}-for`}>What for</label>
                <input
                  id=${`${id}-for`}
                  .value=${x.for.value}
                  aria-invalid=${forMsg ? "true" : "false"}
                  aria-describedby=${`${id}-for-msg`}
                  @input=${(event) => typed(x.for, event.target.value)}
                  @blur=${() => left(`${id}-for`)}
                />
                <span id=${`${id}-for-msg`} class="error">${forMsg}</span>
              </p>

              ${x.kind === "Car"
                ? html`<p>
                    <label for=${`${id}-miles`}>Miles</label>
                    <input
                      id=${`${id}-miles`}
                      inputmode="numeric"
                      .value=${x.miles.value}
                      aria-invalid=${milesMsg ? "true" : "false"}
                      aria-describedby=${`${id}-miles-msg`}
                      @input=${(event) => typed(x.miles, event.target.value)}
                      @blur=${() => left(`${id}-miles`)}
                    />
                    <span class="worth">${money(expenseCents(x))}</span>
                    <span id=${`${id}-miles-msg`} class="error">${milesMsg}</span>
                  </p>`
                : html`<p>
                    <label for=${`${id}-amount`}>Amount</label>
                    <input
                      id=${`${id}-amount`}
                      inputmode="decimal"
                      .value=${x.amount.value}
                      aria-invalid=${amountMsg ? "true" : "false"}
                      aria-describedby=${`${id}-amount-msg`}
                      @input=${(event) => typed(x.amount, event.target.value)}
                      @blur=${() => left(`${id}-amount`)}
                    />
                    <span id=${`${id}-amount-msg`} class="error">${amountMsg}</span>
                  </p>`}

              <p>
                <button type="button" ?disabled=${form.expenses.length === 1} @click=${() => removeExpense(x.id)}>
                  Remove
                </button>
              </p>
            </li>`;
          })}
        </ul>

        <p><button type="button" @click=${addExpense}>Add an expense</button></p>

        <p>Total: ${money(sum)}</p>

        ${sum > REASON_LIMIT
          ? html`<p>
              <label for="reason">Reason</label>
              <input
                id="reason"
                .value=${form.reason.value}
                aria-invalid=${reasonMsg ? "true" : "false"}
                aria-describedby="reason-msg"
                @input=${(event) => typed(form.reason, event.target.value)}
                @blur=${() => left("reason")}
              />
              <span id="reason-msg" class="error">${reasonMsg}</span>
            </p>`
          : null}

        <p><button ?disabled=${form.sending}>Send</button></p>
        <p class="error" role="alert">${form.general}</p>
        <p role="status">${form.status}</p>
      </form>
    `;
  }
}

ClaimForm.define("claim-form");
document.querySelector("#app")!.innerHTML = "<claim-form></claim-form>";
