import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type Kind = "Train" | "Meals" | "Material" | "Car";
type RowField = "kind" | "for" | "amount" | "miles";
type TopField = "name" | "account" | "reason";

type Row = {
  id: number;
  kind: Kind;
  for: string;
  amount: string;
  miles: string;
  touched: { for: boolean; amount: boolean; miles: boolean };
};

// A message from the server. row is the id of the expense, or null for the claim itself.
type Problem = { field: string; row: number | null; text: string };

type Expense = { kind: Kind; for: string; amount?: number; miles?: number };
type Claim = { name: string; account: string; expenses: Expense[]; reason?: string };

const MILE_CENTS = 60;
const MEALS_LIMIT = 4000;
const REASON_LIMIT = 50000;

let nextId = 1;
function newRow(): Row {
  return {
    id: nextId++,
    kind: "Train",
    for: "",
    amount: "",
    miles: "",
    touched: { for: false, amount: false, miles: false },
  };
}

const claim = store({
  name: "",
  account: "",
  reason: "",
  touched: { name: false, account: false, reason: false },
  rows: [newRow()],
  server: [] as Problem[],
  notes: [] as string[],
  done: "",
  focus: "",
  sending: false,
});

// ---- Rules ----

const isCar = (row: Row) => row.kind === "Car";
const numField = (row: Row): "amount" | "miles" => (isCar(row) ? "miles" : "amount");
const rowId = (row: Row, field: string) => `row-${row.id}-${field}`;

// Dollars as cents, or null if the text is not a valid amount.
function parseCents(text: string): number | null {
  const t = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [dollars, cents = ""] = t.split(".");
  const value = Number(dollars) * 100 + Number((cents + "00").slice(0, 2));
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

// Whole miles, or null if the text is not a valid number of miles.
function parseMiles(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const miles = Number(t);
  return miles > 0 && Number.isSafeInteger(miles * MILE_CENTS) ? miles : null;
}

function amountProblem(row: Row): string | null {
  const cents = parseCents(row.amount);
  if (cents === null) return "Please enter an amount";
  if (row.kind === "Meals" && cents > MEALS_LIMIT) return "Meals are at most $40.00";
  return null;
}

function localProblem(row: Row, field: RowField): string | null {
  if (field === "kind") return null;
  if (field === "for") return row.for.trim() ? null : "Please say what it was for";
  if (field === "amount") return isCar(row) ? null : amountProblem(row);
  return isCar(row) && parseMiles(row.miles) === null ? "Please enter the miles" : null;
}

// What an expense counts for, in cents. A wrong or missing amount counts as 0.
function rowCents(row: Row): number {
  if (isCar(row)) return (parseMiles(row.miles) ?? 0) * MILE_CENTS;
  return amountProblem(row) ? 0 : (parseCents(row.amount) ?? 0);
}

const total = computed((): number => claim.rows.reduce((sum, row) => sum + rowCents(row), 0));
const reasonShown = () => total() > REASON_LIMIT;

function topProblem(field: TopField): string | null {
  if (field === "name") return claim.name.trim() ? null : "Please enter your name";
  if (field === "account") {
    return /^\d{8,12}$/.test(claim.account.trim()) ? null : "Please enter 8 to 12 digits";
  }
  return reasonShown() && !claim.reason.trim() ? "Please give a reason" : null;
}

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

// ---- Messages ----

// A field shows its own problem once it has been left or Send was pressed; the server's message stays until changed.
function topMessage(field: TopField): string | null {
  const local = topProblem(field);
  if (local && claim.touched[field]) return local;
  return claim.server.find((p) => p.row === null && p.field === field)?.text ?? null;
}

function rowMessage(row: Row, field: RowField): string | null {
  const local = localProblem(row, field);
  if (local && field !== "kind" && row.touched[field]) return local;
  return claim.server.find((p) => p.row === row.id && p.field === field)?.text ?? null;
}

function fieldsOf(row: Row): string[] {
  return ["kind", "for", numField(row)];
}

// Is this server message shown at a field on the page?
function shown(p: Problem): boolean {
  if (p.row === null) {
    return p.field === "name" || p.field === "account" || (p.field === "reason" && reasonShown());
  }
  const row = claim.rows.find((r) => r.id === p.row);
  return row !== undefined && fieldsOf(row).includes(p.field);
}

// Messages that are not at a field: from the server without a field, or for a field not on the page.
function generalNotes(): string[] {
  return [...claim.notes, ...claim.server.filter((p) => !shown(p)).map((p) => p.text)];
}

// Every wrong field in page order, with its element id.
function wrongFields(): { id: string; text: string }[] {
  const list: { id: string; text: string }[] = [];
  const add = (id: string, text: string | null) => {
    if (text) list.push({ id, text });
  };
  add("name", topProblem("name"));
  add("account", topProblem("account"));
  for (const row of claim.rows) {
    add(rowId(row, "for"), localProblem(row, "for"));
    add(rowId(row, numField(row)), localProblem(row, numField(row)));
  }
  add("reason", topProblem("reason"));
  return list;
}

// A field changed: its server message goes away.
function changed(field: string, row: number | null): void {
  if (claim.server.some((p) => p.field === field && p.row === row)) {
    claim.server = claim.server.filter((p) => p.field !== field || p.row !== row);
  }
}

// ---- Actions ----

function addRow(): void {
  claim.rows.push(newRow());
}

function removeRow(id: number): void {
  claim.rows = claim.rows.filter((r) => r.id !== id);
  claim.server = claim.server.filter((p) => p.row !== id);
}

function send(): void {
  claim.done = "";
  claim.notes = [];
  claim.touched.name = true;
  claim.touched.account = true;
  claim.touched.reason = true;
  for (const row of claim.rows) {
    row.touched.for = true;
    row.touched.amount = true;
    row.touched.miles = true;
  }
  const wrong = wrongFields();
  if (wrong.length) {
    claim.focus = wrong[0].id;
    return;
  }
  void submit();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function submit(): Promise<void> {
  // Snapshot of the claim. The form is disabled while sending, so it cannot change.
  const ids: number[] = [];
  const expenses: Expense[] = [];
  for (const row of claim.rows) {
    ids.push(row.id);
    expenses.push(
      isCar(row)
        ? { kind: row.kind, for: row.for.trim(), miles: parseMiles(row.miles) ?? 0 }
        : { kind: row.kind, for: row.for.trim(), amount: parseCents(row.amount) ?? 0 }
    );
  }
  const body: Claim = { name: claim.name.trim(), account: claim.account.trim(), expenses };
  if (reasonShown()) body.reason = claim.reason.trim();

  claim.server = [];
  claim.sending = true;
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data: unknown = await response.json().catch(() => null);
    if (response.ok && isRecord(data) && typeof data.number === "string") {
      reset(data.number);
    } else {
      refuse(data, ids);
    }
  } catch {
    claim.notes = ["The claim could not be sent"];
  } finally {
    claim.sending = false;
  }
}

function reset(number: string): void {
  claim.done = `Claim ${number} was sent`;
  claim.rows = [newRow()];
  claim.reason = "";
  claim.touched.reason = false;
  claim.server = [];
  claim.notes = [];
}

function refuse(data: unknown, ids: number[]): void {
  const record = isRecord(data) ? data : {};
  const errors = Array.isArray(record.errors) ? record.errors : [];
  for (const item of errors) {
    if (!isRecord(item) || typeof item.field !== "string" || typeof item.text !== "string") continue;
    if (typeof item.expense === "number") {
      const id: number | undefined = ids[item.expense];
      claim.server.push({ field: item.field, row: id ?? null, text: item.text });
    } else {
      claim.server.push({ field: item.field, row: null, text: item.text });
    }
  }
  if (typeof record.error === "string") claim.notes.push(record.error);
  if (claim.server.length === 0 && claim.notes.length === 0) {
    claim.notes.push("The claim could not be sent");
  }
}

// ---- Page ----

class ClaimForm extends JodsElement {
  onrender() {
    if (!claim.focus) return;
    const target = document.getElementById(claim.focus);
    claim.focus = "";
    target?.focus();
  }

  render() {
    return html`
      <form @submit=${(e) => { e.preventDefault(); send(); }}>
        <fieldset ?disabled=${claim.sending}>
          <h1>Expense claim</h1>

          <div>
            <label for="name">Your name</label>
            <input id="name" .value=${claim.name}
              @input=${(e) => { claim.name = e.target.value; changed("name", null); }}
              @blur=${() => (claim.touched.name = true)} />
            <p class="msg">${topMessage("name") ?? ""}</p>
          </div>

          <div>
            <label for="account">Account number</label>
            <input id="account" inputmode="numeric" .value=${claim.account}
              @input=${(e) => { claim.account = e.target.value; changed("account", null); }}
              @blur=${() => (claim.touched.account = true)} />
            <p class="msg">${topMessage("account") ?? ""}</p>
          </div>

          <ul aria-label="Expenses">
            ${claim.rows.map((row) => html`
              <li key=${row.id}>
                <label for=${rowId(row, "kind")}>Kind</label>
                <select id=${rowId(row, "kind")} .value=${row.kind}
                  @change=${(e) => { row.kind = e.target.value; changed("kind", row.id); }}>
                  <option>Train</option>
                  <option>Meals</option>
                  <option>Material</option>
                  <option>Car</option>
                </select>
                <p class="msg">${rowMessage(row, "kind") ?? ""}</p>

                <label for=${rowId(row, "for")}>What for</label>
                <input id=${rowId(row, "for")} .value=${row.for}
                  @input=${(e) => { row.for = e.target.value; changed("for", row.id); }}
                  @blur=${() => (row.touched.for = true)} />
                <p class="msg">${rowMessage(row, "for") ?? ""}</p>

                ${isCar(row) ? html`
                  <label for=${rowId(row, "miles")}>Miles</label>
                  <input id=${rowId(row, "miles")} inputmode="numeric" .value=${row.miles}
                    @input=${(e) => { row.miles = e.target.value; changed("miles", row.id); }}
                    @blur=${() => (row.touched.miles = true)} />
                  <span>${money(rowCents(row))}</span>
                  <p class="msg">${rowMessage(row, "miles") ?? ""}</p>
                ` : html`
                  <label for=${rowId(row, "amount")}>Amount</label>
                  <input id=${rowId(row, "amount")} inputmode="decimal" .value=${row.amount}
                    @input=${(e) => { row.amount = e.target.value; changed("amount", row.id); }}
                    @blur=${() => (row.touched.amount = true)} />
                  <p class="msg">${rowMessage(row, "amount") ?? ""}</p>
                `}

                <button type="button" ?disabled=${claim.rows.length === 1}
                  @click=${() => removeRow(row.id)}>Remove</button>
              </li>
            `)}
          </ul>

          <button type="button" @click=${addRow}>Add an expense</button>
          <p>Total: ${money(total())}</p>

          ${reasonShown() ? html`
            <div>
              <label for="reason">Reason</label>
              <input id="reason" .value=${claim.reason}
                @input=${(e) => { claim.reason = e.target.value; changed("reason", null); }}
                @blur=${() => (claim.touched.reason = true)} />
              <p class="msg">${topMessage("reason") ?? ""}</p>
            </div>
          ` : null}

          <div role="alert">
            ${generalNotes().map((text) => html`<p class="msg">${text}</p>`)}
          </div>
          <p role="status">${claim.done}</p>
          <button ?disabled=${claim.sending}>Send</button>
        </fieldset>
      </form>
    `;
  }
}
ClaimForm.define("claim-form");

document.querySelector("#app")!.innerHTML = "<claim-form></claim-form>";
