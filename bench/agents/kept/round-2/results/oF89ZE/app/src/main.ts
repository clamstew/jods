import { store } from "jods";
import { html, render } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type Expense = { id: number; kind: Kind; for: string; amount: string; miles: string };
type Body = { number?: unknown; error?: unknown; errors?: unknown };
type ErrorItem = { field?: unknown; expense?: unknown; text?: unknown };

const KINDS: Kind[] = ["Train", "Meals", "Material", "Car"];
const CANNOT_SEND = "The claim could not be sent";
const REASON_ABOVE_CENTS = 50000; // more than $500.00
const MEALS_LIMIT_CENTS = 4000; // $40.00
const CAR_CENTS_PER_MILE = 60; // $0.60
const AMOUNT_TEXT = /^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/;
const ACCOUNT_TEXT = /^\d{8,12}$/;
const WHOLE_TEXT = /^\d+$/;

// Field names the server may use, mapped to our field names.
const TOP_FIELDS = new Map([
  ["name", "name"],
  ["your name", "name"],
  ["account", "account"],
  ["account number", "account"],
  ["reason", "reason"],
]);
const EXPENSE_FIELDS = new Map([
  ["kind", "kind"],
  ["for", "for"],
  ["what for", "for"],
  ["amount", "amount"],
  ["miles", "miles"],
]);

let nextId = 1;
function newExpense(): Expense {
  return { id: nextId++, kind: "Train", for: "", amount: "", miles: "" };
}

const form = store({
  name: "",
  account: "",
  expenses: [newExpense()],
  reason: "",
  // Fields whose message is shown because they were wrong when left or when Send was pressed.
  shown: {} as Record<string, boolean>,
  // Messages the server gave, by field key. They stay until the field changes or a new try.
  serverFields: {} as Record<string, string | undefined>,
  // Server messages that belong to no field on the page.
  general: [] as string[],
  sending: false,
  notice: "",
});

// ---- Helpers ----

const keyOf = (id: number, field: string) => `${id}.${field}`;
const fid = (k: string) => `f-${k}`;
const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const fieldValue = (event: Event) =>
  (event.target as HTMLInputElement | HTMLSelectElement).value;

/** Cents, or null when the text is not a valid amount above $0.00. */
function parseAmount(text: string): number | null {
  const t = text.trim();
  if (!AMOUNT_TEXT.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

/** Whole miles above 0, or null. */
function parseMiles(text: string): number | null {
  const t = text.trim();
  if (!WHOLE_TEXT.test(t)) return null;
  const miles = Number(t);
  return miles > 0 && Number.isSafeInteger(miles * CAR_CENTS_PER_MILE) ? miles : null;
}

/** What an expense counts in the total. A wrong or missing amount counts as 0. */
function expenseCents(e: Expense): number {
  if (e.kind === "Car") {
    const miles = parseMiles(e.miles);
    return miles === null ? 0 : miles * CAR_CENTS_PER_MILE;
  }
  const cents = parseAmount(e.amount);
  if (cents === null) return 0;
  if (e.kind === "Meals" && cents > MEALS_LIMIT_CENTS) return 0;
  return cents;
}

function totalCents(): number {
  return form.expenses.reduce((sum, e) => sum + expenseCents(e), 0);
}

/** The fields on the page now, in page order. */
function visibleKeys(): string[] {
  const keys = ["name", "account"];
  for (const e of form.expenses) {
    keys.push(keyOf(e.id, "kind"), keyOf(e.id, "for"));
    keys.push(keyOf(e.id, e.kind === "Car" ? "miles" : "amount"));
  }
  if (totalCents() > REASON_ABOVE_CENTS) keys.push("reason");
  return keys;
}

/** The message for a field that is wrong, or undefined when it is right. */
function clientError(k: string): string | undefined {
  if (k === "name") return form.name.trim() ? undefined : "Please enter your name";
  if (k === "account") {
    return ACCOUNT_TEXT.test(form.account.trim()) ? undefined : "Please enter 8 to 12 digits";
  }
  if (k === "reason") return form.reason.trim() ? undefined : "Please give a reason";

  const [id, field] = k.split(".");
  const e = form.expenses.find((x) => String(x.id) === id);
  if (!e) return undefined;
  if (field === "for") return e.for.trim() ? undefined : "Please say what it was for";
  if (field === "miles") {
    if (e.kind !== "Car") return undefined;
    return parseMiles(e.miles) === null ? "Please enter the miles" : undefined;
  }
  if (field === "amount") {
    if (e.kind === "Car") return undefined;
    const cents = parseAmount(e.amount);
    if (cents === null) return "Please enter an amount";
    if (e.kind === "Meals" && cents > MEALS_LIMIT_CENTS) return "Meals are at most $40.00";
    return undefined;
  }
  return undefined;
}

function payloadOf(e: Expense) {
  const base = { kind: e.kind, for: e.for.trim() };
  if (e.kind === "Car") return { ...base, miles: parseMiles(e.miles) ?? 0 };
  return { ...base, amount: parseAmount(e.amount) ?? 0 };
}

// ---- Changes to the state. Each one replaces a top-level key. ----

function setShown(k: string, on: boolean) {
  if (Boolean(form.shown[k]) === on) return;
  const next = { ...form.shown };
  if (on) next[k] = true;
  else delete next[k];
  form.shown = next;
}

function clearServer(k: string) {
  if (!Object.hasOwn(form.serverFields, k)) return;
  const next = { ...form.serverFields };
  delete next[k];
  form.serverFields = next;
}

/** After a change: the message goes away once the field is right. */
function afterEdit(k: string) {
  clearServer(k);
  if (!clientError(k)) setShown(k, false);
}

/** When someone leaves a field: it shows its message if it is wrong. */
function leave(k: string) {
  setShown(k, Boolean(clientError(k)));
}

function patchExpense(id: number, patch: Partial<Expense>) {
  form.expenses = form.expenses.map((e) => ({ ...e, ...(e.id === id ? patch : {}) }));
}

function changeKind(id: number, kind: Kind) {
  patchExpense(id, { kind });
  setShown(keyOf(id, "amount"), false);
  setShown(keyOf(id, "miles"), false);
  clearServer(keyOf(id, "kind"));
}

function addExpense() {
  form.expenses = [...form.expenses.map((e) => ({ ...e })), newExpense()];
}

function withoutExpense<V>(record: Record<string, V>, id: number): Record<string, V> {
  const next: Record<string, V> = {};
  for (const [k, v] of Object.entries(record)) {
    if (!k.startsWith(`${id}.`)) next[k] = v;
  }
  return next;
}

function removeExpense(id: number) {
  if (form.expenses.length < 2) return;
  form.expenses = form.expenses.filter((e) => e.id !== id).map((e) => ({ ...e }));
  form.serverFields = withoutExpense(form.serverFields, id);
  form.shown = withoutExpense(form.shown, id);
}

// ---- Sending ----

const SKIP = "skip";

/** The field key for a server error, undefined when it shows near Send, or SKIP when its expense is gone. */
function resolve(err: ErrorItem, ids: number[], visible: string[]): string | undefined | typeof SKIP {
  const name = String(err.field ?? "").trim().toLowerCase();
  const top = TOP_FIELDS.get(name);
  if (top) return visible.includes(top) ? top : undefined;

  const inner = EXPENSE_FIELDS.get(name);
  const index = err.expense;
  if (!inner || typeof index !== "number" || !Number.isInteger(index)) return undefined;
  const id = ids[index];
  if (id === undefined) return undefined;
  if (!form.expenses.some((e) => e.id === id)) return SKIP;
  const k = keyOf(id, inner);
  return visible.includes(k) ? k : undefined;
}

function showSent(body: Body | null) {
  const number = typeof body?.number === "string" ? body.number : "";
  form.notice = number ? `Claim ${number} was sent` : "The claim was sent";
  form.expenses = [newExpense()];
  form.reason = "";
  form.shown = {};
  form.serverFields = {};
  form.general = [];
}

function showRefusal(body: Body | null, ids: number[]) {
  const visible = visibleKeys();
  const fields: Record<string, string> = {};
  const general: string[] = [];
  const listed = body?.errors;
  const errors: unknown[] = Array.isArray(listed) ? listed : [];

  for (const item of errors) {
    const err = (item ?? {}) as ErrorItem;
    const text = typeof err.text === "string" ? err.text : "";
    if (!text) continue;
    const k = resolve(err, ids, visible);
    if (k === SKIP) continue;
    if (k) fields[k] = fields[k] ? `${fields[k]} ${text}` : text;
    else general.push(text);
  }

  if (Object.keys(fields).length === 0 && general.length === 0) {
    const text = body?.error;
    general.push(typeof text === "string" && text ? text : CANNOT_SEND);
  }
  form.serverFields = fields;
  form.general = general;
}

async function send(event: Event) {
  event.preventDefault();
  if (form.sending) return;
  form.notice = "";

  const wrong = visibleKeys().filter((k) => clientError(k));
  if (wrong.length > 0) {
    const marks = { ...form.shown };
    for (const k of wrong) marks[k] = true;
    form.shown = marks;
    draw();
    document.getElementById(fid(wrong[0]))?.focus();
    return;
  }

  const ids = form.expenses.map((e) => e.id);
  const claim = {
    name: form.name.trim(),
    account: form.account.trim(),
    expenses: form.expenses.map(payloadOf),
    ...(totalCents() > REASON_ABOVE_CENTS ? { reason: form.reason.trim() } : {}),
  };

  form.sending = true; // set before the first await, so a second press does nothing
  form.serverFields = {};
  form.general = [];
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(claim),
    });
    const body = (await response.json().catch(() => null)) as Body | null;
    if (response.ok) showSent(body);
    else showRefusal(body, ids);
  } catch {
    form.general = [CANNOT_SEND];
  } finally {
    form.sending = false;
  }
}

// ---- Page ----

function fieldMessage(k: string) {
  const text = Object.hasOwn(form.serverFields, k)
    ? form.serverFields[k]
    : form.shown[k]
      ? clientError(k)
      : undefined;
  return text ? html`<span class="error">${text}</span>` : null;
}

function view() {
  const total = totalCents();
  const visible = visibleKeys();
  const loose = [
    ...Object.entries(form.serverFields)
      .filter(([k]) => !visible.includes(k))
      .map(([, text]) => text ?? ""),
    ...form.general,
  ];

  return html`
    <h1>Expense claim</h1>
    <form @submit=${send} novalidate>
      <p>
        <label for="f-name">Your name</label>
        <input id="f-name" .value=${form.name}
          @input=${(ev: Event) => { form.name = fieldValue(ev); afterEdit("name"); }}
          @blur=${() => leave("name")} />
        ${fieldMessage("name")}
      </p>
      <p>
        <label for="f-account">Account number</label>
        <input id="f-account" inputmode="numeric" .value=${form.account}
          @input=${(ev: Event) => { form.account = fieldValue(ev); afterEdit("account"); }}
          @blur=${() => leave("account")} />
        ${fieldMessage("account")}
      </p>

      <ul aria-label="Expenses">
        ${form.expenses.map((e) => html`<li key=${e.id}>
          <label for=${fid(keyOf(e.id, "kind"))}>Kind</label>
          <select id=${fid(keyOf(e.id, "kind"))}
            @change=${(ev: Event) => changeKind(e.id, fieldValue(ev) as Kind)}>
            ${KINDS.map((k) => html`<option value=${k} ?selected=${e.kind === k}>${k}</option>`)}
          </select>
          ${fieldMessage(keyOf(e.id, "kind"))}

          <label for=${fid(keyOf(e.id, "for"))}>What for</label>
          <input id=${fid(keyOf(e.id, "for"))} .value=${e.for}
            @input=${(ev: Event) => { patchExpense(e.id, { for: fieldValue(ev) }); afterEdit(keyOf(e.id, "for")); }}
            @blur=${() => leave(keyOf(e.id, "for"))} />
          ${fieldMessage(keyOf(e.id, "for"))}

          ${e.kind === "Car"
            ? html`<label for=${fid(keyOf(e.id, "miles"))}>Miles</label>
                <input id=${fid(keyOf(e.id, "miles"))} inputmode="numeric" .value=${e.miles}
                  @input=${(ev: Event) => { patchExpense(e.id, { miles: fieldValue(ev) }); afterEdit(keyOf(e.id, "miles")); }}
                  @blur=${() => leave(keyOf(e.id, "miles"))} />
                <span>${money(expenseCents(e))}</span>
                ${fieldMessage(keyOf(e.id, "miles"))}`
            : html`<label for=${fid(keyOf(e.id, "amount"))}>Amount</label>
                <input id=${fid(keyOf(e.id, "amount"))} inputmode="decimal" .value=${e.amount}
                  @input=${(ev: Event) => { patchExpense(e.id, { amount: fieldValue(ev) }); afterEdit(keyOf(e.id, "amount")); }}
                  @blur=${() => leave(keyOf(e.id, "amount"))} />
                ${fieldMessage(keyOf(e.id, "amount"))}`}

          <button type="button" ?disabled=${form.expenses.length < 2}
            @click=${() => removeExpense(e.id)}>Remove</button>
        </li>`)}
      </ul>
      <p><button type="button" @click=${() => addExpense()}>Add an expense</button></p>

      <p>Total: ${money(total)}</p>

      ${total > REASON_ABOVE_CENTS
        ? html`<p>
            <label for="f-reason">Reason</label>
            <input id="f-reason" .value=${form.reason}
              @input=${(ev: Event) => { form.reason = fieldValue(ev); afterEdit("reason"); }}
              @blur=${() => leave("reason")} />
            ${fieldMessage("reason")}
          </p>`
        : null}

      <p><button type="submit" ?disabled=${form.sending}>Send</button></p>
      ${loose.map((text) => html`<p class="error">${text}</p>`)}
      ${form.notice ? html`<p role="status">${form.notice}</p>` : null}
    </form>
  `;
}

const app = document.querySelector<HTMLElement>("#app")!;

function draw() {
  render(app, view());
}

form.subscribe(() => draw());
