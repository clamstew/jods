import { computed, store } from "jods";
import { html, render } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type Expense = { id: number; kind: Kind; for: string; amount: string; miles: string };
type FieldError = { key: string; text: string };
type Reply = { number?: unknown; error?: unknown; errors?: unknown };
type ServerItem = { field?: unknown; expense?: unknown; text?: unknown };

const KINDS: Kind[] = ["Train", "Meals", "Material", "Car"];
const REASON_LIMIT = 50000; // $500.00 in cents
const MEALS_MAX = 4000; // $40.00 in cents
const MILE_CENTS = 60; // $0.60 per mile

let nextId = 1;
function newExpense(): Expense {
  return { id: nextId++, kind: "Train", for: "", amount: "", miles: "" };
}

// Keys name the fields: "name", "account", "reason", or "e<id>-<field>" for an expense.
// The same string is the id of the element, so focus can find it.
const form = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()] as Expense[],
  shownKeys: [] as string[], // local messages that are on screen
  serverErrors: [] as FieldError[], // messages from the server, per field
  general: "", // text shown near Send
  status: "", // e.g. "Claim E-17 was sent"
  sending: false,
});

// Amount in cents, or undefined when it is not right.
function parseAmount(text: string): number | undefined {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return undefined;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : undefined;
}

// Whole number of miles, or undefined when it is not right.
function parseMiles(text: string): number | undefined {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return undefined;
  const miles = Number(trimmed);
  return Number.isSafeInteger(miles * MILE_CENTS) && miles > 0 ? miles : undefined;
}

// What an expense is worth in cents. A wrong or missing amount counts as 0.
function worth(e: Expense): number {
  if (e.kind === "Car") {
    const miles = parseMiles(e.miles);
    return miles === undefined ? 0 : miles * MILE_CENTS;
  }
  const cents = parseAmount(e.amount);
  if (cents === undefined || (e.kind === "Meals" && cents > MEALS_MAX)) return 0;
  return cents;
}

const total = computed((): number => form.expenses.reduce((sum, e) => sum + worth(e), 0));

const money = (cents: number) =>
  `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;

function findExpense(id: number): Expense | undefined {
  return form.expenses.find((e) => e.id === id);
}

// The fields that have an element on the page, in the order they appear.
function visibleKeys(): string[] {
  const keys = ["name", "account"];
  for (const e of form.expenses) {
    keys.push(`e${e.id}-for`, e.kind === "Car" ? `e${e.id}-miles` : `e${e.id}-amount`);
  }
  if (total() > REASON_LIMIT) keys.push("reason");
  return keys;
}

// The local message for a field, or undefined when it is right (or not on the page).
function problem(key: string): string | undefined {
  if (key === "name") return form.name.trim() ? undefined : "Please enter your name";
  if (key === "account") {
    return /^\d{8,12}$/.test(form.account.trim()) ? undefined : "Please enter 8 to 12 digits";
  }
  if (key === "reason") {
    return total() <= REASON_LIMIT || form.reason.trim() ? undefined : "Please give a reason";
  }
  const match = /^e(\d+)-(for|amount|miles)$/.exec(key);
  if (!match) return undefined;
  const e = findExpense(Number(match[1]));
  if (!e) return undefined;
  if (match[2] === "for") return e.for.trim() ? undefined : "Please say what it was for";
  if (match[2] === "miles") {
    if (e.kind !== "Car") return undefined;
    return parseMiles(e.miles) === undefined ? "Please enter the miles" : undefined;
  }
  if (e.kind === "Car") return undefined;
  const cents = parseAmount(e.amount);
  if (cents === undefined) return "Please enter an amount";
  if (e.kind === "Meals" && cents > MEALS_MAX) return "Meals are at most $40.00";
  return undefined;
}

// The text shown at a field: the server's text first, then the local one if it is shown.
function message(key: string): string | undefined {
  const server = form.serverErrors.find((x) => x.key === key);
  if (server) return server.text;
  return form.shownKeys.includes(key) ? problem(key) : undefined;
}

// Drop shown messages for fields that are right now (or no longer on the page).
function tidy(): void {
  form.shownKeys = form.shownKeys.filter((key) => problem(key) !== undefined);
}

// A field was typed in: its server message goes, and its local message goes once it is right.
function changed(key: string, update: () => void): void {
  update();
  form.serverErrors = form.serverErrors.filter((x) => x.key !== key);
  tidy();
}

// A field was left: show its local message if it is wrong.
function leave(key: string): void {
  if (problem(key) !== undefined && !form.shownKeys.includes(key)) {
    form.shownKeys = [...form.shownKeys, key];
  }
}

function addExpense(): void {
  form.expenses.push(newExpense());
}

function removeExpense(id: number): void {
  if (form.expenses.length < 2) return;
  const index = form.expenses.findIndex((e) => e.id === id);
  if (index >= 0) form.expenses.splice(index, 1);
  form.serverErrors = form.serverErrors.filter((x) => !x.key.startsWith(`e${id}-`));
  tidy();
}

// Which field a server error belongs to. "" when it names no field on this page.
function keyFor(item: ServerItem, snapshot: number[]): string {
  const field = item.field;
  if (field === "name" || field === "account" || field === "reason") return field;
  if (
    typeof item.expense === "number" &&
    (field === "kind" || field === "for" || field === "amount" || field === "miles")
  ) {
    const id = snapshot[item.expense];
    if (id !== undefined) return `e${id}-${field}`;
  }
  return "";
}

function reset(number: string | undefined): void {
  // Name and account stay; everything else is as in a new claim.
  form.status = number ? `Claim ${number} was sent` : "Claim was sent";
  form.expenses = [newExpense()];
  form.reason = "";
  form.shownKeys = [];
  form.serverErrors = [];
  form.general = "";
}

function refuse(data: Reply | null, snapshot: number[]): void {
  const list = data?.errors;
  const items: ServerItem[] = Array.isArray(list) ? list : [];
  const named: FieldError[] = [];
  const loose: string[] = [];
  for (const item of items) {
    const text = item?.text;
    if (typeof text !== "string") continue;
    const key = keyFor(item, snapshot);
    if (key) named.push({ key, text });
    else loose.push(text);
  }
  form.serverErrors = named;
  if (loose.length > 0) {
    form.general = loose.join(" ");
  } else if (items.length === 0) {
    form.general = typeof data?.error === "string" ? data.error : "The claim could not be sent";
  } else {
    form.general = "";
  }
}

async function send(): Promise<void> {
  if (form.sending) return;
  form.general = "";
  form.status = "";

  const bad = visibleKeys().filter((key) => problem(key) !== undefined);
  if (bad.length > 0) {
    form.shownKeys = [...new Set([...form.shownKeys, ...bad])];
    queueMicrotask(() => document.getElementById(bad[0])?.focus());
    return;
  }

  // The claim as the server takes it: texts trimmed, amounts in cents.
  const sum = total();
  const snapshot = form.expenses.map((e) => e.id);
  const body = {
    name: form.name.trim(),
    account: form.account.trim(),
    expenses: form.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: parseMiles(e.miles) ?? 0 }
        : { kind: e.kind, for: e.for.trim(), amount: parseAmount(e.amount) ?? 0 },
    ),
    ...(sum > REASON_LIMIT ? { reason: form.reason.trim() } : {}),
  };

  form.serverErrors = [];
  form.sending = true;
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => null)) as Reply | null;
    if (response.ok) {
      reset(typeof data?.number === "string" ? data.number : undefined);
    } else {
      refuse(data, snapshot);
    }
  } catch {
    form.general = "The claim could not be sent";
  } finally {
    form.sending = false;
  }
}

const value = (event: Event) => (event.target as HTMLInputElement).value;

function warn(key: string) {
  const text = message(key);
  return text ? html`<span class="error">${text}</span>` : null;
}

function row(e: Expense) {
  const k = (field: string) => `e${e.id}-${field}`;
  const car = e.kind === "Car";
  return html`<li key=${e.id}>
    <label for=${k("kind")}>Kind</label>
    <select
      id=${k("kind")}
      @change=${(event: Event) =>
        changed(k("kind"), () => (e.kind = (event.target as HTMLSelectElement).value as Kind))}
    >
      ${KINDS.map(
        (kind) => html`<option value=${kind} ?selected=${kind === e.kind}>${kind}</option>`,
      )}
    </select>
    <label for=${k("for")}>What for</label>
    <input
      id=${k("for")}
      .value=${e.for}
      @input=${(event: Event) => changed(k("for"), () => (e.for = value(event)))}
      @blur=${() => leave(k("for"))}
    />
    ${warn(k("for"))}
    ${car
      ? html`<label for=${k("miles")}>Miles</label>
          <input
            id=${k("miles")}
            inputmode="numeric"
            .value=${e.miles}
            @input=${(event: Event) => changed(k("miles"), () => (e.miles = value(event)))}
            @blur=${() => leave(k("miles"))}
          />
          ${warn(k("miles"))}
          <span class="worth">${money(worth(e))}</span>`
      : html`<label for=${k("amount")}>Amount</label>
          <input
            id=${k("amount")}
            inputmode="decimal"
            .value=${e.amount}
            @input=${(event: Event) => changed(k("amount"), () => (e.amount = value(event)))}
            @blur=${() => leave(k("amount"))}
          />
          ${warn(k("amount"))}`}
    <button type="button" ?disabled=${form.expenses.length < 2} @click=${() => removeExpense(e.id)}>
      Remove
    </button>
  </li>`;
}

function view() {
  const sum = total();
  const placed = visibleKeys();
  const general = [
    ...form.serverErrors.filter((x) => !placed.includes(x.key)).map((x) => x.text),
    form.general,
  ]
    .filter(Boolean)
    .join(" ");

  return html`<h1>Expense claim</h1>
    <form
      @submit=${(event: Event) => {
        event.preventDefault();
        void send();
      }}
    >
      <fieldset ?disabled=${form.sending}>
        <p>
          <label for="name">Your name</label>
          <input
            id="name"
            .value=${form.name}
            @input=${(event: Event) => changed("name", () => (form.name = value(event)))}
            @blur=${() => leave("name")}
          />
          ${warn("name")}
        </p>
        <p>
          <label for="account">Account number</label>
          <input
            id="account"
            inputmode="numeric"
            .value=${form.account}
            @input=${(event: Event) => changed("account", () => (form.account = value(event)))}
            @blur=${() => leave("account")}
          />
          ${warn("account")}
        </p>

        <ul aria-label="Expenses">
          ${form.expenses.map((e) => row(e))}
        </ul>
        <p><button type="button" @click=${() => addExpense()}>Add an expense</button></p>
        <p class="total">Total: ${money(sum)}</p>

        ${sum > REASON_LIMIT
          ? html`<p>
              <label for="reason">Reason</label>
              <input
                id="reason"
                .value=${form.reason}
                @input=${(event: Event) => changed("reason", () => (form.reason = value(event)))}
                @blur=${() => leave("reason")}
              />
              ${warn("reason")}
            </p>`
          : null}

        <p><button type="submit" ?disabled=${form.sending}>Send</button></p>
        ${general ? html`<p class="error">${general}</p>` : null}
        <p role="status">${form.status}</p>
      </fieldset>
    </form>`;
}

const app = document.querySelector<HTMLDivElement>("#app")!;
form.subscribe(() => render(app, view()));
