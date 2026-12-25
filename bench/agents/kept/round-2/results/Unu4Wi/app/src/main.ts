import { store } from "jods";
import { html, render, type HtmlResult } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
const KINDS: Kind[] = ["Train", "Meals", "Material", "Car"];

type Expense = { id: number; kind: Kind; for: string; amount: string; miles: string };

// All money is in cents, as BigInt, so that no rounding errors creep in.
const MEALS_LIMIT = 4000n; // $40.00
const CAR_RATE = 60n; // $0.60 a mile
const REASON_ABOVE = 50000n; // $500.00
const FALLBACK = "The claim could not be sent";

let nextId = 1;
function blankExpense(): Expense {
  return { id: nextId++, kind: "Train", for: "", amount: "", miles: "" };
}

// Keys of fields: "name", "account", "reason", or `${expense id}:${field}`.
const state = store({
  name: "",
  account: "",
  reason: "",
  expenses: [blankExpense()],
  shown: {} as Record<string, boolean>, // a message is shown once the field was left wrong
  serverErrors: {} as Record<string, string>, // messages from the server, per field
  generalErrors: [] as string[], // server messages that name no field
  done: "",
  sending: false,
});

function parseAmount(text: string): bigint | null {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const cents = BigInt(m[1]) * 100n + BigInt((m[2] ?? "").padEnd(2, "0"));
  return cents > 0n ? cents : null;
}

function parseMiles(text: string): bigint | null {
  const s = text.trim();
  if (!/^\d+$/.test(s)) return null;
  const miles = BigInt(s);
  return miles > 0n ? miles : null;
}

function money(cents: bigint): string {
  return `$${cents / 100n}.${(cents % 100n).toString().padStart(2, "0")}`;
}

function expenseCents(e: Expense): bigint {
  if (e.kind === "Car") {
    const miles = parseMiles(e.miles);
    return miles === null ? 0n : miles * CAR_RATE;
  }
  const cents = parseAmount(e.amount);
  if (cents === null) return 0n;
  if (e.kind === "Meals" && cents > MEALS_LIMIT) return 0n;
  return cents;
}

function totalCents(): bigint {
  return state.expenses.reduce((sum, e) => sum + expenseCents(e), 0n);
}

// The message of a field that is wrong right now, or null.
function messageFor(key: string): string | null {
  if (key === "name") return state.name.trim() !== "" ? null : "Please enter your name";
  if (key === "account") {
    return /^\d{8,12}$/.test(state.account.trim()) ? null : "Please enter 8 to 12 digits";
  }
  if (key === "reason") return state.reason.trim() !== "" ? null : "Please give a reason";
  const [id, field] = key.split(":");
  const e = state.expenses.find((x) => x.id === Number(id));
  if (!e) return null;
  if (field === "for") return e.for.trim() !== "" ? null : "Please say what it was for";
  if (field === "miles") return parseMiles(e.miles) !== null ? null : "Please enter the miles";
  if (field === "amount") {
    const cents = parseAmount(e.amount);
    if (cents === null) return "Please enter an amount";
    if (e.kind === "Meals" && cents > MEALS_LIMIT) return "Meals are at most $40.00";
  }
  return null;
}

// The fields on the screen, in the order they have on it.
function visibleKeys(): string[] {
  const keys = ["name", "account"];
  for (const e of state.expenses) {
    keys.push(`${e.id}:kind`, `${e.id}:for`, e.kind === "Car" ? `${e.id}:miles` : `${e.id}:amount`);
  }
  if (totalCents() > REASON_ABOVE) keys.push("reason");
  return keys;
}

function messageAt(key: string): string | null {
  return state.serverErrors[key] || (state.shown[key] ? messageFor(key) : null);
}

function fieldId(key: string): string {
  return "m-" + key.replace(/\W/g, "-");
}

function without(record: Record<string, string>, key: string): Record<string, string> {
  const copy = { ...record };
  delete copy[key];
  return copy;
}

// A write from a field. A message goes away once the field is right.
function changed(key: string, write: () => void) {
  write();
  if (state.serverErrors[key]) state.serverErrors = without(state.serverErrors, key);
  if (messageFor(key) === null) state.shown[key] = false;
  draw();
}

// Leaving a field shows its message if it is wrong.
function blurred(key: string) {
  state.shown[key] = messageFor(key) !== null;
  draw();
}

function addExpense() {
  state.expenses.push(blankExpense());
  draw();
}

function removeExpense(id: number) {
  const index = state.expenses.findIndex((e) => e.id === id);
  if (index >= 0 && state.expenses.length > 1) state.expenses.splice(index, 1);
  state.serverErrors = Object.fromEntries(
    Object.entries(state.serverErrors).filter(([key]) => !key.startsWith(`${id}:`))
  );
  draw();
}

function input(
  key: string,
  label: string,
  value: string,
  write: (v: string) => void,
  inputmode = "text"
): HtmlResult {
  const text = messageAt(key);
  return html`<div class="field">
    <label>${label} <input type="text" inputmode=${inputmode} .value=${value}
      aria-invalid=${text ? "true" : "false"} aria-describedby=${fieldId(key)}
      @input=${(ev: Event) => changed(key, () => write((ev.target as HTMLInputElement).value))}
      @blur=${() => blurred(key)} /></label>
    <p class="error" id=${fieldId(key)}>${text}</p>
  </div>`;
}

function carMiles(e: Expense): HtmlResult {
  const miles = parseMiles(e.miles);
  const worth = miles === null ? 0n : miles * CAR_RATE;
  return html`${input(`${e.id}:miles`, "Miles", e.miles, (v) => (e.miles = v), "numeric")}
    <span class="worth">${money(worth)}</span>`;
}

function view(general: string[]): HtmlResult {
  const total = totalCents();
  return html`
    <h1>Expense claim</h1>
    <form @submit=${(ev: Event) => {
      ev.preventDefault();
      void send();
    }}>
      <fieldset ?disabled=${state.sending}>
        ${input("name", "Your name", state.name, (v) => (state.name = v))}
        ${input("account", "Account number", state.account, (v) => (state.account = v), "numeric")}
        <ul aria-label="Expenses">
          ${state.expenses.map(
            (e) => html`<li key=${e.id}>
              <label>Kind <select @change=${(ev: Event) =>
                changed(`${e.id}:kind`, () => (e.kind = (ev.target as HTMLSelectElement).value as Kind))}>
                ${KINDS.map((k) => html`<option ?selected=${k === e.kind}>${k}</option>`)}
              </select></label>
              ${input(`${e.id}:for`, "What for", e.for, (v) => (e.for = v))}
              ${e.kind === "Car"
                ? carMiles(e)
                : input(`${e.id}:amount`, "Amount", e.amount, (v) => (e.amount = v), "decimal")}
              <button type="button" ?disabled=${state.expenses.length <= 1}
                @click=${() => removeExpense(e.id)}>Remove</button>
            </li>`
          )}
        </ul>
        <button type="button" @click=${addExpense}>Add an expense</button>
        <p class="total">Total: ${money(total)}</p>
        ${total > REASON_ABOVE ? input("reason", "Reason", state.reason, (v) => (state.reason = v)) : null}
        ${general.map((text) => html`<p class="error">${text}</p>`)}
        <button ?disabled=${state.sending}>Send</button>
        ${state.done ? html`<p role="status">${state.done}</p>` : null}
      </fieldset>
    </form>`;
}

function draw() {
  const visible = visibleKeys();
  const general = [...state.generalErrors];
  for (const [key, text] of Object.entries(state.serverErrors)) {
    if (!visible.includes(key)) general.push(text); // its field is not on the screen
  }
  render(document.querySelector<HTMLElement>("#app")!, view(general));
}

// Maps a field from the server to a key of this page.
function serverKey(field: unknown, expense: unknown): string | null {
  if (field === "name" || field === "account" || field === "reason") return field;
  if ((field === "kind" || field === "for" || field === "amount" || field === "miles") &&
    typeof expense === "number") {
    const e = state.expenses[expense];
    return e ? `${e.id}:${field}` : null;
  }
  return null;
}

function applyRefusal(data: unknown) {
  const body = (data ?? {}) as { errors?: unknown; error?: unknown };
  const serverErrors: Record<string, string> = {};
  const general: string[] = [];
  if (Array.isArray(body.errors)) {
    for (const raw of body.errors) {
      const item = raw as { field?: unknown; expense?: unknown; text?: unknown } | null;
      if (!item || typeof item.text !== "string") continue;
      const key = serverKey(item.field, item.expense);
      if (key === null) {
        general.push(item.text);
      } else {
        serverErrors[key] = serverErrors[key] ? `${serverErrors[key]} ${item.text}` : item.text;
      }
    }
  }
  if (general.length === 0 && Object.keys(serverErrors).length === 0) {
    general.push(typeof body.error === "string" && body.error !== "" ? body.error : FALLBACK);
  }
  state.serverErrors = serverErrors;
  state.generalErrors = general;
}

async function send() {
  if (state.sending) return;
  state.done = "";

  const wrong = visibleKeys().filter((key) => messageFor(key) !== null);
  if (wrong.length > 0) {
    for (const key of wrong) state.shown[key] = true;
    draw();
    document.querySelector<HTMLElement>(`[aria-describedby="${fieldId(wrong[0])}"]`)?.focus();
    return;
  }

  const reasonShown = totalCents() > REASON_ABOVE;
  const payload = {
    name: state.name.trim(),
    account: state.account.trim(),
    expenses: state.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: Number(parseMiles(e.miles)) }
        : { kind: e.kind, for: e.for.trim(), amount: Number(parseAmount(e.amount)) }
    ),
    ...(reasonShown ? { reason: state.reason.trim() } : {}),
  };

  state.serverErrors = {};
  state.generalErrors = [];
  state.sending = true;
  draw();

  try {
    const res = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data: unknown = await res.json().catch(() => null);
    if (res.ok) {
      const number = (data as { number?: unknown } | null)?.number;
      state.done = typeof number === "string" ? `Claim ${number} was sent` : "The claim was sent";
      state.reason = "";
      state.expenses.splice(0, state.expenses.length, blankExpense());
      state.shown = {};
    } else {
      applyRefusal(data);
    }
  } catch {
    state.generalErrors = [FALLBACK];
  } finally {
    state.sending = false;
    draw();
  }
}

draw();
