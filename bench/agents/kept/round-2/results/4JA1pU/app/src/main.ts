import { computed, store } from "jods";
import { html, render } from "jods/html";

type Expense = { id: number; kind: string; for: string; amount: string; miles: string };
type Problem = { id: string; message: string };

const KINDS = ["Train", "Meals", "Material", "Car"];
const MILE_CENTS = 60;
const MEALS_LIMIT_CENTS = 4000;
const REASON_LIMIT_CENTS = 50000;
const EXPENSE_FIELDS = ["kind", "for", "amount", "miles"];

let nextId = 1;
const newExpense = (): Expense => ({ id: nextId++, kind: "Train", for: "", amount: "", miles: "" });

// Amount in cents: digits, optionally with one or two digits after the point.
function amountCents(text: string): number | null {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

// Whole number of miles.
function milesValue(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isSafeInteger(n) ? n : null;
}

// What an expense counts for in the total. A wrong or missing amount or miles counts as 0.
function worthCents(x: Expense): number {
  if (x.kind === "Car") {
    const miles = milesValue(x.miles);
    return miles !== null && miles > 0 ? miles * MILE_CENTS : 0;
  }
  const cents = amountCents(x.amount);
  if (cents === null || cents <= 0) return 0;
  if (x.kind === "Meals" && cents > MEALS_LIMIT_CENTS) return 0;
  return cents;
}

const money = (cents: number) => `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;

const state = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()] as Expense[],
  total: computed((): number => state.expenses.reduce((sum, x) => sum + worthCents(x), 0)),
  touched: {} as Record<string, boolean>, // fields the person has left
  submitted: false, // Send was pressed: all wrong fields show
  sending: false,
  notice: "", // "Claim E-17 was sent"
  sendErrors: [] as string[], // server texts that name no field
  serverErrors: {} as Record<string, string>, // keyed by element id
});

// Every wrong field that is on the page now, in page order. The id is also the element's id.
function problems(): Problem[] {
  const list: Problem[] = [];
  if (!state.name.trim()) list.push({ id: "name", message: "Please enter your name" });
  if (!/^\d{8,12}$/.test(state.account.trim())) {
    list.push({ id: "account", message: "Please enter 8 to 12 digits" });
  }
  for (const x of state.expenses) {
    if (!x.for.trim()) list.push({ id: `for-${x.id}`, message: "Please say what it was for" });
    if (x.kind === "Car") {
      const miles = milesValue(x.miles);
      if (miles === null || miles <= 0) list.push({ id: `miles-${x.id}`, message: "Please enter the miles" });
    } else {
      const cents = amountCents(x.amount);
      if (cents === null || cents <= 0) {
        list.push({ id: `amount-${x.id}`, message: "Please enter an amount" });
      } else if (x.kind === "Meals" && cents > MEALS_LIMIT_CENTS) {
        list.push({ id: `amount-${x.id}`, message: "Meals are at most $40.00" });
      }
    }
  }
  if (state.total > REASON_LIMIT_CENTS && !state.reason.trim()) {
    list.push({ id: "reason", message: "Please give a reason" });
  }
  return list;
}

// The client-side messages that show now: only for fields left, or all after Send.
function shownMessages(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of problems()) {
    if (state.submitted || state.touched[p.id]) out[p.id] = p.message;
  }
  return out;
}

// Ids of the fields that are on the page now.
function visibleIds(): string[] {
  const ids = ["name", "account"];
  for (const x of state.expenses) {
    ids.push(`kind-${x.id}`, `for-${x.id}`, x.kind === "Car" ? `miles-${x.id}` : `amount-${x.id}`);
  }
  if (state.total > REASON_LIMIT_CENTS) ids.push("reason");
  return ids;
}

function claimBody() {
  const body: Record<string, unknown> = {
    name: state.name.trim(),
    account: state.account.trim(),
    expenses: state.expenses.map((x) =>
      x.kind === "Car"
        ? { kind: x.kind, for: x.for.trim(), miles: milesValue(x.miles) }
        : { kind: x.kind, for: x.for.trim(), amount: amountCents(x.amount) }
    ),
  };
  if (state.total > REASON_LIMIT_CENTS) body.reason = state.reason.trim();
  return body;
}

// Turns one error from the server into the id of its field, or undefined if it has none here.
// `ids` are the expense ids at the time of sending, so `expense` still points to the right one.
function errorId(err: any, ids: number[]): string | undefined {
  if (err.field === "name" || err.field === "account" || err.field === "reason") return err.field;
  if (!EXPENSE_FIELDS.includes(err.field)) return undefined;
  const i = err.expense;
  if (!Number.isInteger(i) || i < 0 || i >= ids.length) return undefined;
  return `${err.field}-${ids[i]}`;
}

function draw() {
  render(document.querySelector("#app")!, view());
}

function touch(id: string) {
  if (!state.touched[id]) {
    state.touched[id] = true;
    draw();
  }
}

// A change in a field: a server message on that field stays until the field changes.
function edit(id: string, change: () => void) {
  change();
  if (state.serverErrors[id] !== undefined) {
    const next = { ...state.serverErrors };
    delete next[id];
    state.serverErrors = next;
  }
  draw();
}

function addExpense() {
  state.expenses.push(newExpense());
  draw();
}

function removeExpense(id: number) {
  const i = state.expenses.findIndex((x) => x.id === id);
  if (i >= 0 && state.expenses.length > 1) state.expenses.splice(i, 1);
  draw();
}

async function send(): Promise<void> {
  if (state.sending) return;
  state.submitted = true;
  state.notice = "";
  state.sendErrors = [];
  state.serverErrors = {};

  const first = problems()[0];
  if (first) {
    draw();
    document.getElementById(first.id)?.focus();
    return;
  }

  const ids = state.expenses.map((x) => x.id);
  const visible = new Set(visibleIds());
  state.sending = true;
  draw();

  let ok = false;
  let data: any = {};
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(claimBody()),
    });
    ok = response.ok;
    data = (await response.json().catch(() => null)) ?? {};
  } catch {
    // Network failure: ok stays false, so the generic text is shown.
  }
  state.sending = false;

  if (ok) {
    const number = typeof data.number === "string" ? data.number : "";
    state.notice = number ? `Claim ${number} was sent` : "The claim was sent";
    state.expenses = [newExpense()];
    state.reason = "";
    state.touched = {};
    state.submitted = false;
  } else {
    const named = (Array.isArray(data.errors) ? data.errors : []).filter(
      (err: any) => err && typeof err.field === "string" && typeof err.text === "string"
    );
    if (named.length === 0) {
      state.sendErrors = [
        typeof data.error === "string" && data.error ? data.error : "The claim could not be sent",
      ];
    } else {
      const server: Record<string, string> = {};
      const near: string[] = [];
      for (const err of named) {
        const id = errorId(err, ids);
        if (id !== undefined && visible.has(id)) server[id] = err.text;
        else near.push(err.text);
      }
      state.serverErrors = server;
      state.sendErrors = near;
    }
  }
  draw();
}

function view() {
  const shown = shownMessages();
  const msg = (id: string) => shown[id] ?? state.serverErrors[id];
  const errorLine = (id: string) => html`<span class="error" id=${"err-" + id}>${msg(id)}</span>`;

  const expenseView = (x: Expense) => {
    const kindId = `kind-${x.id}`;
    const forId = `for-${x.id}`;
    const amountId = `amount-${x.id}`;
    const milesId = `miles-${x.id}`;
    return html`<li key=${x.id}>
      <div class="field">
        <label for=${kindId}>Kind</label>
        <select id=${kindId} @change=${(ev: any) => edit(kindId, () => (x.kind = ev.target.value))}>
          ${KINDS.map((k) => html`<option ?selected=${k === x.kind}>${k}</option>`)}
        </select>
      </div>
      <div class="field">
        <label for=${forId}>What for</label>
        <input id=${forId} .value=${x.for} aria-describedby=${"err-" + forId}
          @input=${(ev: any) => edit(forId, () => (x.for = ev.target.value))}
          @blur=${() => touch(forId)} />
        ${errorLine(forId)}
      </div>
      ${x.kind === "Car"
        ? html`<div class="field">
            <label for=${milesId}>Miles</label>
            <input id=${milesId} inputmode="numeric" .value=${x.miles} aria-describedby=${"err-" + milesId}
              @input=${(ev: any) => edit(milesId, () => (x.miles = ev.target.value))}
              @blur=${() => touch(milesId)} />
            <span class="worth">${money(worthCents(x))}</span>
            ${errorLine(milesId)}
          </div>`
        : html`<div class="field">
            <label for=${amountId}>Amount</label>
            <input id=${amountId} inputmode="decimal" .value=${x.amount} aria-describedby=${"err-" + amountId}
              @input=${(ev: any) => edit(amountId, () => (x.amount = ev.target.value))}
              @blur=${() => touch(amountId)} />
            ${errorLine(amountId)}
          </div>`}
      <button type="button" ?disabled=${state.expenses.length === 1} @click=${() => removeExpense(x.id)}>Remove</button>
    </li>`;
  };

  return html`<form @submit=${() => send()}>
    <fieldset ?disabled=${state.sending}>
      <div class="field">
        <label for="name">Your name</label>
        <input id="name" .value=${state.name} aria-describedby="err-name"
          @input=${(ev: any) => edit("name", () => (state.name = ev.target.value))}
          @blur=${() => touch("name")} />
        ${errorLine("name")}
      </div>
      <div class="field">
        <label for="account">Account number</label>
        <input id="account" inputmode="numeric" .value=${state.account} aria-describedby="err-account"
          @input=${(ev: any) => edit("account", () => (state.account = ev.target.value))}
          @blur=${() => touch("account")} />
        ${errorLine("account")}
      </div>
      <ul aria-label="Expenses">${state.expenses.map(expenseView)}</ul>
      <p><button type="button" @click=${addExpense}>Add an expense</button></p>
      ${state.total > REASON_LIMIT_CENTS
        ? html`<div class="field">
            <label for="reason">Reason</label>
            <input id="reason" .value=${state.reason} aria-describedby="err-reason"
              @input=${(ev: any) => edit("reason", () => (state.reason = ev.target.value))}
              @blur=${() => touch("reason")} />
            ${errorLine("reason")}
          </div>`
        : null}
      <p class="total">Total: ${money(state.total)}</p>
      <p><button type="submit" ?disabled=${state.sending}>Send</button></p>
      ${state.sendErrors.map((text) => html`<p class="error">${text}</p>`)}
      ${state.notice ? html`<p role="status">${state.notice}</p>` : null}
    </fieldset>
  </form>`;
}

draw();
