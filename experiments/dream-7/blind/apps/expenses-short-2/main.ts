import { bind, html, mount, store } from "jods/web";

type Expense = { id: number; kind: string; for: string; amount: string; miles: string };
type Problem = { key: string; text: string };
type Refusal = { field?: unknown; expense?: unknown; text?: unknown };
type Body = { number?: unknown; error?: unknown; errors?: unknown };

const MEAL_LIMIT = 4000; // cents
const REASON_ABOVE = 50000; // cents
const MILE_CENTS = 60;
const EXPENSE_FIELDS = ["kind", "for", "amount", "miles"];
const CLAIM_FIELDS = ["name", "account", "reason"];

let lastId = 0;
function newExpense(): Expense {
  lastId += 1;
  return { id: lastId, kind: "Train", for: "", amount: "", miles: "" };
}

// What the helper types. Kept in the page only, so it is not saved.
const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()],
});

// What the page shows about the claim: messages, and what the server said.
// Keys are "name", "account", "reason", or "<expense id>:<field>".
const ui = store({
  sending: false,
  notice: "",
  shown: {} as Record<string, boolean>, // client messages that may be shown
  serverErrors: {} as Record<string, string>,
  sendErrors: [] as string[], // messages shown near Send
});

function amountCents(text: string): number | null {
  const t = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 ? cents : null;
}

function miles(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

// What one expense is worth in cents. A wrong or missing amount counts as 0.
function worth(e: Expense): number {
  if (e.kind === "Car") {
    const m = miles(e.miles);
    return m === null ? 0 : m * MILE_CENTS;
  }
  const c = amountCents(e.amount);
  return c === null || (e.kind === "Meals" && c > MEAL_LIMIT) ? 0 : c;
}

function total(): number {
  return claim.expenses.reduce((sum, e) => sum + worth(e), 0);
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

// Every field that is wrong now, in the order they are on the page.
function problems(): Problem[] {
  const list: Problem[] = [];
  if (!claim.name.trim()) list.push({ key: "name", text: "Please enter your name" });
  if (!/^\d{8,12}$/.test(claim.account.trim())) {
    list.push({ key: "account", text: "Please enter 8 to 12 digits" });
  }
  for (const e of claim.expenses) {
    if (!e.for.trim()) list.push({ key: `${e.id}:for`, text: "Please say what it was for" });
    if (e.kind === "Car") {
      if (miles(e.miles) === null) list.push({ key: `${e.id}:miles`, text: "Please enter the miles" });
    } else {
      const c = amountCents(e.amount);
      if (c === null) {
        list.push({ key: `${e.id}:amount`, text: "Please enter an amount" });
      } else if (e.kind === "Meals" && c > MEAL_LIMIT) {
        list.push({ key: `${e.id}:amount`, text: "Meals are at most $40.00" });
      }
    }
  }
  if (total() > REASON_ABOVE && !claim.reason.trim()) {
    list.push({ key: "reason", text: "Please give a reason" });
  }
  return list;
}

function problemMap(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const p of problems()) map[p.key] = p.text;
  return map;
}

// A message stays only while its field is wrong.
function tidy() {
  const bad = problemMap();
  for (const key of Object.keys(ui.shown)) {
    if (!(key in bad)) delete ui.shown[key];
  }
}

function onBlur(key: string) {
  if (key in problemMap()) ui.shown[key] = true;
}

function onInput(key: string) {
  delete ui.serverErrors[key];
  tidy();
}

function messageFor(key: string, bad: Record<string, string>): string | undefined {
  return ui.serverErrors[key] ?? (ui.shown[key] ? bad[key] : undefined);
}

function fieldId(key: string): string {
  return "f-" + key.replace(":", "-");
}

function errorLine(key: string, bad: Record<string, string>) {
  const text = messageFor(key, bad);
  return text ? html`<p class="error">${text}</p>` : null;
}

function addExpense() {
  claim.expenses.push(newExpense());
}

function removeExpense(id: number) {
  if (claim.expenses.length < 2) return;
  const index = claim.expenses.findIndex((e) => e.id === id);
  if (index >= 0) claim.expenses.splice(index, 1);
  for (const key of Object.keys(ui.serverErrors)) {
    if (key.startsWith(`${id}:`)) delete ui.serverErrors[key];
  }
  tidy();
}

function focusLater(id: string) {
  setTimeout(() => document.getElementById(id)?.focus(), 0);
}

function textOf(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}

// Where a refusal from the server belongs. `ids` is the expense order when it was sent.
function targetKey(r: Refusal, ids: number[]): string | null {
  const field = typeof r.field === "string" ? r.field : "";
  if (typeof r.expense === "number") {
    const id = ids[r.expense];
    return id !== undefined && EXPENSE_FIELDS.includes(field) ? `${id}:${field}` : null;
  }
  return CLAIM_FIELDS.includes(field) ? field : null;
}

function payload(): Record<string, unknown> {
  const body: Record<string, unknown> = {
    name: claim.name.trim(),
    account: claim.account.trim(),
    expenses: claim.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: miles(e.miles) }
        : { kind: e.kind, for: e.for.trim(), amount: amountCents(e.amount) }
    ),
  };
  if (total() > REASON_ABOVE) body.reason = claim.reason.trim();
  return body;
}

async function send(): Promise<void> {
  if (ui.sending) return;

  const bad = problems();
  if (bad.length > 0) {
    for (const p of bad) ui.shown[p.key] = true;
    focusLater(fieldId(bad[0].key));
    return;
  }

  ui.notice = "";
  ui.serverErrors = {};
  ui.sendErrors = [];
  const ids = claim.expenses.map((e) => e.id);
  ui.sending = true;
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload()),
    });
    const data = (await response.json().catch(() => null)) as Body | null;

    if (response.ok) {
      const number = textOf(data?.number);
      ui.notice = number ? `Claim ${number} was sent` : "The claim was sent";
      claim.reason = "";
      claim.expenses = [newExpense()];
      ui.shown = {};
      ui.serverErrors = {};
      ui.sendErrors = [];
    } else {
      const refusals = Array.isArray(data?.errors) ? (data?.errors as Refusal[]) : [];
      for (const r of refusals) {
        const text = textOf(r?.text) ?? "The claim could not be sent";
        const key = targetKey(r, ids);
        if (key) ui.serverErrors[key] = text;
        else ui.sendErrors.push(text);
      }
      if (refusals.length === 0) {
        ui.sendErrors.push(textOf(data?.error) ?? "The claim could not be sent");
      }
    }
  } catch {
    ui.sendErrors.push("The claim could not be sent");
  } finally {
    ui.sending = false;
  }
}

mount("#app", () => {
  const bad = problemMap();
  const cents = total();
  const showReason = cents > REASON_ABOVE;

  // Fields on the page now. A server message for any other field is shown near Send.
  const visible = new Set<string>(["name", "account"]);
  if (showReason) visible.add("reason");
  for (const e of claim.expenses) {
    visible.add(`${e.id}:kind`);
    visible.add(`${e.id}:for`);
    visible.add(`${e.id}:${e.kind === "Car" ? "miles" : "amount"}`);
  }
  const loose = [
    ...ui.sendErrors,
    ...Object.entries(ui.serverErrors)
      .filter(([key]) => !visible.has(key))
      .map(([, text]) => text),
  ];

  const rows = claim.expenses.map(
    (e) => html`
      <li key=${e.id}>
        <div>
          <label for=${fieldId(`${e.id}:kind`)}>Kind</label>
          <select
            id=${fieldId(`${e.id}:kind`)}
            value=${bind(e, "kind")}
            @change=${() => onInput(`${e.id}:kind`)}
          >
            <option>Train</option>
            <option>Meals</option>
            <option>Material</option>
            <option>Car</option>
          </select>
        </div>
        <div>
          <label for=${fieldId(`${e.id}:for`)}>What for</label>
          <input
            id=${fieldId(`${e.id}:for`)}
            value=${bind(e, "for")}
            @input=${() => onInput(`${e.id}:for`)}
            @blur=${() => onBlur(`${e.id}:for`)}
          />
          ${errorLine(`${e.id}:for`, bad)}
        </div>
        ${e.kind === "Car"
          ? html`
              <div>
                <label for=${fieldId(`${e.id}:miles`)}>Miles</label>
                <input
                  id=${fieldId(`${e.id}:miles`)}
                  inputmode="numeric"
                  value=${bind(e, "miles")}
                  @input=${() => onInput(`${e.id}:miles`)}
                  @blur=${() => onBlur(`${e.id}:miles`)}
                />
                <span class="worth">${money(worth(e))}</span>
                ${errorLine(`${e.id}:miles`, bad)}
              </div>
            `
          : html`
              <div>
                <label for=${fieldId(`${e.id}:amount`)}>Amount</label>
                <input
                  id=${fieldId(`${e.id}:amount`)}
                  inputmode="decimal"
                  value=${bind(e, "amount")}
                  @input=${() => onInput(`${e.id}:amount`)}
                  @blur=${() => onBlur(`${e.id}:amount`)}
                />
                ${errorLine(`${e.id}:amount`, bad)}
              </div>
            `}
        <button
          type="button"
          ?disabled=${claim.expenses.length < 2}
          @click=${() => removeExpense(e.id)}
        >Remove</button>
      </li>
    `
  );

  return html`
    <h1>Expense claim</h1>
    <form @submit=${send}>
      <fieldset ?disabled=${ui.sending}>
        <div>
          <label for=${fieldId("name")}>Your name</label>
          <input
            id=${fieldId("name")}
            value=${bind(claim, "name")}
            @input=${() => onInput("name")}
            @blur=${() => onBlur("name")}
          />
          ${errorLine("name", bad)}
        </div>
        <div>
          <label for=${fieldId("account")}>Account number</label>
          <input
            id=${fieldId("account")}
            inputmode="numeric"
            value=${bind(claim, "account")}
            @input=${() => onInput("account")}
            @blur=${() => onBlur("account")}
          />
          ${errorLine("account", bad)}
        </div>

        <ul aria-label="Expenses">${rows}</ul>
        <button type="button" @click=${addExpense}>Add an expense</button>

        <p class="total">Total: ${money(cents)}</p>

        ${showReason
          ? html`
              <div>
                <label for=${fieldId("reason")}>Reason</label>
                <input
                  id=${fieldId("reason")}
                  value=${bind(claim, "reason")}
                  @input=${() => onInput("reason")}
                  @blur=${() => onBlur("reason")}
                />
                ${errorLine("reason", bad)}
              </div>
            `
          : null}

        <button>Send</button>
      </fieldset>
      <p role="status">${ui.notice}</p>
      ${loose.map((text) => html`<p class="error">${text}</p>`)}
    </form>
  `;
});
