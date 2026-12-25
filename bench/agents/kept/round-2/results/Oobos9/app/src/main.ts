import { computed, store } from "jods";

type Kind = "Train" | "Meals" | "Material" | "Car";
type FieldKey = "what" | "amount" | "miles";
type ServerItem = { field?: string; expense?: number; text?: string };
type Reply = { number?: string; error?: string; errors?: ServerItem[] };

const KINDS: Kind[] = ["Train", "Meals", "Material", "Car"];
const MILE_CENTS = 60;
const MEALS_LIMIT_CENTS = 4000;
const REASON_ABOVE_CENTS = 50000;
const DEFAULT_ERROR = "The claim could not be sent";

type Expense = {
  id: number;
  kind: Kind;
  what: string;
  amount: string;
  miles: string;
  shown: { what: boolean; amount: boolean; miles: boolean };
  serverErr: { kind: string; what: string; amount: string; miles: string };
};

let nextId = 1;
function newExpense(): Expense {
  return {
    id: nextId++,
    kind: "Train",
    what: "",
    amount: "",
    miles: "",
    shown: { what: false, amount: false, miles: false },
    serverErr: { kind: "", what: "", amount: "", miles: "" },
  };
}

// The claim. Its total and the reason rule are computed from the expenses.
const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()] as Expense[],
  shown: { name: false, account: false, reason: false },
  serverErr: { name: "", account: "", reason: "" },
  notice: "",
  sending: false,
  total: computed((): number => claim.expenses.reduce((sum, e) => sum + worthCents(e), 0)),
  reasonNeeded: computed((): boolean => claim.total > REASON_ABOVE_CENTS),
});

// ---- Rules and values -------------------------------------------------

// "12", "12.5", "12.50" -> cents. Anything else, or not more than 0, is null.
function amountCents(text: string): number | null {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

// A whole number of miles, more than 0. Otherwise null.
function milesOf(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n > 0 && Number.isSafeInteger(n * MILE_CENTS) ? n : null;
}

// What an expense counts for in the total. A wrong or missing value counts as 0.
function worthCents(e: Expense): number {
  if (e.kind === "Car") {
    const m = milesOf(e.miles);
    return m === null ? 0 : m * MILE_CENTS;
  }
  const c = amountCents(e.amount) ?? 0;
  return expenseProblem(e, "amount") === "" ? c : 0;
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

function fieldsOf(e: Expense): FieldKey[] {
  const list: FieldKey[] = e.kind === "Car" ? ["what", "miles"] : ["what", "amount"];
  return list;
}

// The message for a wrong field, or "" if it is right.
function expenseProblem(e: Expense, field: FieldKey): string {
  if (field === "what") return e.what.trim() === "" ? "Please say what it was for" : "";
  if (field === "amount") {
    const c = amountCents(e.amount);
    if (c === null) return "Please enter an amount";
    if (e.kind === "Meals" && c > MEALS_LIMIT_CENTS) return "Meals are at most $40.00";
    return "";
  }
  return milesOf(e.miles) === null ? "Please enter the miles" : "";
}

function nameProblem(): string {
  return claim.name.trim() === "" ? "Please enter your name" : "";
}

function accountProblem(): string {
  return /^\d{8,12}$/.test(claim.account.trim()) ? "" : "Please enter 8 to 12 digits";
}

function reasonProblem(): string {
  return claim.reasonNeeded && claim.reason.trim() === "" ? "Please give a reason" : "";
}

function findExpense(id: number) {
  return claim.expenses.find((e) => e.id === id);
}

// ---- Page -------------------------------------------------------------

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Expense claim</h1>
  <form id="claim-form" novalidate>
    <div class="field">
      <label for="name">Your name</label>
      <input id="name" type="text" autocomplete="name" aria-describedby="name-error" />
      <p class="error" id="name-error"></p>
    </div>
    <div class="field">
      <label for="account">Account number</label>
      <input id="account" type="text" inputmode="numeric" aria-describedby="account-error" />
      <p class="error" id="account-error"></p>
    </div>
    <ul id="expenses" aria-label="Expenses"></ul>
    <p><button type="button" id="add">Add an expense</button></p>
    <p id="total">Total: $0.00</p>
    <div class="field" id="reason-field" hidden>
      <label for="reason">Reason</label>
      <input id="reason" type="text" aria-describedby="reason-error" />
      <p class="error" id="reason-error"></p>
    </div>
    <p><button type="submit" id="send">Send</button> <span id="notice" role="status"></span></p>
  </form>
`;

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = byId<HTMLFormElement>("claim-form");
const nameInput = byId<HTMLInputElement>("name");
const nameErr = byId<HTMLElement>("name-error");
const accountInput = byId<HTMLInputElement>("account");
const accountErr = byId<HTMLElement>("account-error");
const list = byId<HTMLUListElement>("expenses");
const addButton = byId<HTMLButtonElement>("add");
const totalEl = byId<HTMLElement>("total");
const reasonField = byId<HTMLElement>("reason-field");
const reasonInput = byId<HTMLInputElement>("reason");
const reasonErr = byId<HTMLElement>("reason-error");
const sendButton = byId<HTMLButtonElement>("send");
const noticeEl = byId<HTMLElement>("notice");

type Row = {
  id: number;
  li: HTMLLIElement;
  kind: HTMLSelectElement;
  inputs: Record<FieldKey, HTMLInputElement>;
  errors: Record<FieldKey, HTMLElement>;
  amountWrap: HTMLElement;
  milesWrap: HTMLElement;
  worth: HTMLElement;
  remove: HTMLButtonElement;
};

// One row per expense. Built again only when an expense is added, removed or replaced,
// so typing never takes the focus away from a field.
function buildRow(id: number): Row {
  const p = `e${id}`;
  const li = document.createElement("li");
  li.innerHTML = `
    <div class="field">
      <label for="${p}-kind">Kind</label>
      <select id="${p}-kind">${KINDS.map((k) => `<option>${k}</option>`).join("")}</select>
    </div>
    <div class="field">
      <label for="${p}-what">What for</label>
      <input id="${p}-what" type="text" aria-describedby="${p}-what-error" />
      <p class="error" id="${p}-what-error"></p>
    </div>
    <div class="field" id="${p}-amount-wrap">
      <label for="${p}-amount">Amount</label>
      <input id="${p}-amount" type="text" inputmode="decimal" aria-describedby="${p}-amount-error" />
      <p class="error" id="${p}-amount-error"></p>
    </div>
    <div class="field" id="${p}-miles-wrap">
      <label for="${p}-miles">Miles</label>
      <input id="${p}-miles" type="text" inputmode="numeric" aria-describedby="${p}-miles-error" />
      <span class="worth" id="${p}-worth"></span>
      <p class="error" id="${p}-miles-error"></p>
    </div>
    <button type="button" id="${p}-remove">Remove</button>
  `;
  const q = <T extends HTMLElement>(suffix: string) => li.querySelector(`#${p}-${suffix}`) as T;
  const row: Row = {
    id,
    li,
    kind: q<HTMLSelectElement>("kind"),
    inputs: {
      what: q<HTMLInputElement>("what"),
      amount: q<HTMLInputElement>("amount"),
      miles: q<HTMLInputElement>("miles"),
    },
    errors: {
      what: q<HTMLElement>("what-error"),
      amount: q<HTMLElement>("amount-error"),
      miles: q<HTMLElement>("miles-error"),
    },
    amountWrap: q<HTMLElement>("amount-wrap"),
    milesWrap: q<HTMLElement>("miles-wrap"),
    worth: q<HTMLElement>("worth"),
    remove: q<HTMLButtonElement>("remove"),
  };

  row.kind.addEventListener("change", () => {
    const e = findExpense(id);
    if (!e) return;
    e.kind = row.kind.value as Kind;
    e.serverErr.kind = "";
    e.shown.amount = false;
    e.shown.miles = false;
    update();
  });

  for (const field of ["what", "amount", "miles"] as const) {
    const input = row.inputs[field];
    input.addEventListener("input", () => {
      const e = findExpense(id);
      if (!e) return;
      e[field] = input.value;
      e.serverErr[field] = "";
      if (expenseProblem(e, field) === "") e.shown[field] = false;
      update();
    });
    input.addEventListener("blur", () => {
      const e = findExpense(id);
      if (!e) return;
      e.shown[field] = expenseProblem(e, field) !== "";
      update();
    });
  }

  row.remove.addEventListener("click", () => {
    const i = claim.expenses.findIndex((e) => e.id === id);
    if (i >= 0 && claim.expenses.length > 1) claim.expenses.splice(i, 1);
    update();
  });

  return row;
}

let rows: Row[] = [];

function syncRows(): void {
  const same =
    rows.length === claim.expenses.length && claim.expenses.every((e, i) => e.id === rows[i].id);
  if (same) return;
  rows = claim.expenses.map((e) => buildRow(e.id));
  list.replaceChildren(...rows.map((r) => r.li));
}

// Shows the message of a field: the client message if it was shown and the field is wrong,
// otherwise the server's message for the field.
function showField(
  input: HTMLInputElement,
  err: HTMLElement,
  value: string,
  shown: boolean,
  problem: string,
  server: string
): void {
  if (input.value !== value) input.value = value;
  const message = shown && problem !== "" ? problem : server;
  err.textContent = message;
  input.setAttribute("aria-invalid", message === "" ? "false" : "true");
}

function refresh(): void {
  showField(nameInput, nameErr, claim.name, claim.shown.name, nameProblem(), claim.serverErr.name);
  showField(
    accountInput,
    accountErr,
    claim.account,
    claim.shown.account,
    accountProblem(),
    claim.serverErr.account
  );
  reasonField.hidden = !claim.reasonNeeded;
  showField(
    reasonInput,
    reasonErr,
    claim.reason,
    claim.shown.reason,
    reasonProblem(),
    claim.serverErr.reason
  );

  claim.expenses.forEach((e, i) => {
    const row = rows[i];
    const car = e.kind === "Car";
    if (row.kind.value !== e.kind) row.kind.value = e.kind;
    row.amountWrap.hidden = car;
    row.milesWrap.hidden = !car;
    showField(row.inputs.what, row.errors.what, e.what, e.shown.what, expenseProblem(e, "what"), e.serverErr.what);
    showField(
      row.inputs.amount,
      row.errors.amount,
      e.amount,
      e.shown.amount,
      car ? "" : expenseProblem(e, "amount"),
      car ? "" : e.serverErr.amount
    );
    showField(
      row.inputs.miles,
      row.errors.miles,
      e.miles,
      e.shown.miles,
      car ? expenseProblem(e, "miles") : "",
      car ? e.serverErr.miles : ""
    );
    row.worth.textContent = car ? money(worthCents(e)) : "";
    row.remove.disabled = claim.expenses.length === 1;
  });

  totalEl.textContent = `Total: ${money(claim.total)}`;
  sendButton.disabled = claim.sending;
  noticeEl.textContent = claim.notice;
}

function update(): void {
  syncRows();
  refresh();
}

// ---- Top-level fields and buttons -------------------------------------

function bindText(input: HTMLInputElement, key: "name" | "account" | "reason", problem: () => string) {
  input.addEventListener("input", () => {
    claim[key] = input.value;
    claim.serverErr[key] = "";
    if (problem() === "") claim.shown[key] = false;
    update();
  });
  input.addEventListener("blur", () => {
    claim.shown[key] = problem() !== "";
    update();
  });
}

bindText(nameInput, "name", nameProblem);
bindText(accountInput, "account", accountProblem);
bindText(reasonInput, "reason", reasonProblem);

addButton.addEventListener("click", () => {
  claim.expenses.push(newExpense());
  update();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void send();
});

// ---- Sending ----------------------------------------------------------

// Shows the message of every wrong field and returns those fields in page order.
function markWrong(): HTMLElement[] {
  const wrong: HTMLElement[] = [];
  if (nameProblem() !== "") {
    claim.shown.name = true;
    wrong.push(nameInput);
  }
  if (accountProblem() !== "") {
    claim.shown.account = true;
    wrong.push(accountInput);
  }
  claim.expenses.forEach((e, i) => {
    for (const field of fieldsOf(e)) {
      if (expenseProblem(e, field) !== "") {
        e.shown[field] = true;
        wrong.push(rows[i].inputs[field]);
      }
    }
  });
  if (reasonProblem() !== "") {
    claim.shown.reason = true;
    wrong.push(reasonInput);
  }
  return wrong;
}

function clearServerErrors(): void {
  claim.serverErr.name = "";
  claim.serverErr.account = "";
  claim.serverErr.reason = "";
  claim.expenses.forEach((e) => {
    e.serverErr.kind = "";
    e.serverErr.what = "";
    e.serverErr.amount = "";
    e.serverErr.miles = "";
  });
}

// Puts a server message at its field. Returns false if the field is not on the page now,
// so the text is shown near Send instead.
function placeServerError(item: ServerItem, ids: number[], text: string): boolean {
  switch (item.field) {
    case "name":
      claim.serverErr.name = text;
      return true;
    case "account":
      claim.serverErr.account = text;
      return true;
    case "reason":
      if (!claim.reasonNeeded) return false;
      claim.serverErr.reason = text;
      return true;
  }
  const key = item.field === "for" ? "what" : item.field;
  const id = typeof item.expense === "number" ? ids[item.expense] : undefined;
  const e = id === undefined ? undefined : findExpense(id);
  if (!e) return false;
  if (key === "amount" && e.kind === "Car") return false;
  if (key === "miles" && e.kind !== "Car") return false;
  if (key === "kind" || key === "what" || key === "amount" || key === "miles") {
    e.serverErr[key] = text;
    return true;
  }
  return false;
}

function showServerReply(reply: Reply, ids: number[]): void {
  const items = Array.isArray(reply.errors) ? reply.errors : [];
  const unplaced: string[] = [];
  for (const item of items) {
    const text = typeof item?.text === "string" && item.text.trim() !== "" ? item.text : DEFAULT_ERROR;
    if (!placeServerError(item, ids, text)) unplaced.push(text);
  }
  if (items.length === 0) {
    unplaced.push(typeof reply.error === "string" && reply.error.trim() !== "" ? reply.error : DEFAULT_ERROR);
  }
  claim.notice = unplaced.join(" ");
}

function showSent(reply: Reply): void {
  claim.notice =
    typeof reply.number === "string" && reply.number !== ""
      ? `Claim ${reply.number} was sent`
      : "The claim was sent";
  claim.reason = "";
  claim.shown.name = false;
  claim.shown.account = false;
  claim.shown.reason = false;
  claim.expenses.splice(0, claim.expenses.length, newExpense());
}

async function send(): Promise<void> {
  if (claim.sending) return;

  const wrong = markWrong();
  update();
  if (wrong.length > 0) {
    wrong[0].focus();
    return;
  }

  claim.notice = "";
  clearServerErrors();
  const ids = claim.expenses.map((e) => e.id);
  const body = {
    name: claim.name.trim(),
    account: claim.account.trim(),
    expenses: claim.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.what.trim(), miles: milesOf(e.miles) ?? 0 }
        : { kind: e.kind, for: e.what.trim(), amount: amountCents(e.amount) ?? 0 }
    ),
    ...(claim.reasonNeeded ? { reason: claim.reason.trim() } : {}),
  };

  claim.sending = true;
  update();

  let ok = false;
  let reply: Reply = {};
  try {
    const res = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    ok = res.ok;
    reply = ((await res.json().catch(() => null)) as Reply | null) ?? {};
  } catch {
    ok = false;
  }

  if (ok) showSent(reply);
  else showServerReply(reply, ids);
  claim.sending = false;
  update();
}

update();
