import { computed, json, store } from "jods";

type Kind = "Train" | "Meals" | "Material" | "Car";
type ExpenseKey = "for" | "amount" | "miles";
type ClaimKey = "name" | "account" | "reason";

type Expense = {
  id: number;
  kind: Kind;
  for: string;
  amount: string;
  miles: string;
  shown: Record<string, boolean>; // the field was left while wrong, so its message shows
  server: Record<string, string>; // the text the server gave for this field
};

/** Where the messages of a field are kept: the claim, or one expense. */
type Owner = { shown: Record<string, boolean>; server: Record<string, string> };

type Slot = {
  wrap: HTMLElement;
  control: HTMLInputElement | HTMLSelectElement;
  msg: HTMLElement;
};

type Row = {
  id: number;
  li: HTMLLIElement;
  kind: Slot;
  what: Slot;
  amount: Slot;
  miles: Slot;
  worth: HTMLElement;
  remove: HTMLButtonElement;
};

const KINDS: Kind[] = ["Train", "Meals", "Material", "Car"];
const CENTS_PER_MILE = 60;
const MEALS_LIMIT = 4000; // $40.00
const REASON_ABOVE = 50000; // $500.00

let lastId = 0;
function newExpense(): Expense {
  lastId += 1;
  return { id: lastId, kind: "Train", for: "", amount: "", miles: "", shown: {}, server: {} };
}

// ---- Rules -----------------------------------------------------------------

/** The amount in cents, or null when it is not a right amount. */
function amountCents(text: string): number | null {
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents > 0 ? cents : null;
}

/** The number of miles, or null when it is not a right number. */
function milesCount(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,12}$/.test(t)) return null;
  const miles = Number(t);
  return miles > 0 ? miles : null;
}

/** What an expense counts in the total. A wrong amount or miles counts as 0. */
function expenseCents(e: Expense): number {
  if (e.kind === "Car") return (milesCount(e.miles) ?? 0) * CENTS_PER_MILE;
  const cents = amountCents(e.amount);
  if (cents === null || (e.kind === "Meals" && cents > MEALS_LIMIT)) return 0;
  return cents;
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

/** The message for a claim field, or "" when it is right. */
function claimMessage(key: ClaimKey): string {
  if (key === "name") return claim.name.trim() ? "" : "Please enter your name";
  if (key === "account") return /^\d{8,12}$/.test(claim.account.trim()) ? "" : "Please enter 8 to 12 digits";
  return claim.reason.trim() ? "" : "Please give a reason";
}

/** The message for a field of one expense, or "" when it is right. */
function expenseMessage(e: Expense, key: ExpenseKey): string {
  if (key === "for") return e.for.trim() ? "" : "Please say what it was for";
  if (key === "miles") return milesCount(e.miles) === null ? "Please enter the miles" : "";
  const cents = amountCents(e.amount);
  if (cents === null) return "Please enter an amount";
  if (e.kind === "Meals" && cents > MEALS_LIMIT) return "Meals are at most $40.00";
  return "";
}

// ---- State (jods) ----------------------------------------------------------

function find(id: number): Expense | undefined {
  return claim.expenses.find((e) => e.id === id);
}

const claim = store({
  name: "",
  account: "",
  reason: "",
  expenses: [newExpense()] as Expense[],
  shown: {} as Record<string, boolean>,
  server: {} as Record<string, string>,
  total: computed((): number => claim.expenses.reduce((sum, e) => sum + expenseCents(e), 0)),
  sending: false,
  sent: "",
  general: "",
});

// ---- Elements --------------------------------------------------------------

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Node[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

let fieldNo = 0;
/** A labelled field with its message. The label is the name from the spec. */
function slot(text: string, control: HTMLInputElement | HTMLSelectElement, ...extra: HTMLElement[]): Slot {
  fieldNo += 1;
  const id = `field-${fieldNo}`;
  const msg = h("p", { id: `${id}-msg`, className: "msg", role: "alert" });
  control.id = id;
  control.setAttribute("aria-describedby", msg.id);
  const wrap = h("div", { className: "field" }, h("label", { htmlFor: id, textContent: text }), control, ...extra, msg);
  return { wrap, control, msg };
}

function show(s: Slot, text: string): void {
  if (s.msg.textContent !== text) s.msg.textContent = text;
  s.control.setAttribute("aria-invalid", String(text !== ""));
}

function setValue(control: HTMLInputElement | HTMLSelectElement, value: string): void {
  if (control.value !== value) control.value = value;
}

/**
 * Connects a text field to its owner. Typing writes the value and drops the
 * message once the field is right. Leaving the field shows the message if it is wrong.
 */
function wireText(
  input: HTMLInputElement,
  key: string,
  owner: () => Owner | undefined,
  write: (value: string) => void,
  message: () => string,
): void {
  input.addEventListener("input", () => {
    const o = owner();
    if (!o) return;
    write(input.value);
    o.server[key] = "";
    if (message() === "") o.shown[key] = false;
    render();
  });
  input.addEventListener("blur", () => {
    const o = owner();
    if (!o) return;
    o.shown[key] = message() !== "";
    render();
  });
}

function wireExpenseText(input: HTMLInputElement, id: number, key: ExpenseKey): void {
  wireText(
    input,
    key,
    () => find(id),
    (value) => {
      const e = find(id);
      if (e) e[key] = value;
    },
    () => {
      const e = find(id);
      return e ? expenseMessage(e, key) : "";
    },
  );
}

function createRow(id: number): Row {
  const kindSelect = h("select");
  for (const k of KINDS) kindSelect.append(h("option", { value: k, textContent: k }));
  kindSelect.addEventListener("change", () => {
    const e = find(id);
    if (e) {
      e.kind = kindSelect.value as Kind;
      e.server.kind = "";
    }
    render();
  });

  const whatInput = h("input", { type: "text" });
  const amountInput = h("input", { type: "text", inputMode: "decimal" });
  const milesInput = h("input", { type: "text", inputMode: "numeric" });
  wireExpenseText(whatInput, id, "for");
  wireExpenseText(amountInput, id, "amount");
  wireExpenseText(milesInput, id, "miles");

  const worth = h("span", { className: "worth" });
  const remove = h("button", { type: "button", textContent: "Remove" });
  remove.addEventListener("click", () => {
    claim.expenses = claim.expenses.filter((e) => e.id !== id);
    render();
  });

  const row: Row = {
    id,
    li: h("li", { className: "expense" }),
    kind: slot("Kind", kindSelect),
    what: slot("What for", whatInput),
    amount: slot("Amount", amountInput),
    miles: slot("Miles", milesInput, worth),
    worth,
    remove,
  };
  row.li.append(row.kind.wrap, row.what.wrap, row.amount.wrap, row.miles.wrap, remove);
  return row;
}

const rows = new Map<number, Row>();

function syncRow(row: Row, e: Expense): void {
  setValue(row.kind.control, e.kind);
  setValue(row.what.control, e.for);
  setValue(row.amount.control, e.amount);
  setValue(row.miles.control, e.miles);
  show(row.kind, e.server.kind || "");
  show(row.what, e.server.for || (e.shown.for ? expenseMessage(e, "for") : ""));
  show(row.amount, e.server.amount || (e.shown.amount ? expenseMessage(e, "amount") : ""));
  show(row.miles, e.server.miles || (e.shown.miles ? expenseMessage(e, "miles") : ""));
  const car = e.kind === "Car";
  row.amount.wrap.hidden = car;
  row.miles.wrap.hidden = !car;
  row.worth.textContent = car ? money(expenseCents(e)) : "";
  row.remove.disabled = claim.expenses.length === 1;
}

/** Adds, removes and updates the rows. Only ever appends or removes, so focus stays. */
function renderRows(): void {
  const alive = new Set(claim.expenses.map((e) => e.id));
  for (const [id, row] of rows) {
    if (!alive.has(id)) {
      row.li.remove();
      rows.delete(id);
    }
  }
  claim.expenses.forEach((e, index) => {
    let row = rows.get(e.id);
    if (!row) {
      row = createRow(e.id);
      rows.set(e.id, row);
    }
    if (expenseList.children[index] !== row.li) {
      expenseList.insertBefore(row.li, expenseList.children[index] ?? null);
    }
    syncRow(row, e);
  });
}

const nameInput = h("input", { type: "text" });
const nameSlot = slot("Your name", nameInput);
const accountInput = h("input", { type: "text", inputMode: "numeric" });
const accountSlot = slot("Account number", accountInput);
const expenseList = h("ul", { className: "expenses" });
expenseList.setAttribute("aria-label", "Expenses");
const addButton = h("button", { type: "button", textContent: "Add an expense" });
const totalP = h("p", { className: "total" });
const reasonInput = h("input", { type: "text" });
const reasonSlot = slot("Reason", reasonInput);
const generalP = h("p", { className: "msg", role: "alert" });
const sendButton = h("button", { type: "submit", textContent: "Send" });
const sentP = h("p", { className: "sent", role: "status" });
const form = h(
  "form",
  { noValidate: true },
  nameSlot.wrap,
  accountSlot.wrap,
  expenseList,
  addButton,
  totalP,
  reasonSlot.wrap,
  generalP,
  sendButton,
);

// ---- Rendering -------------------------------------------------------------

function render(): void {
  setValue(nameInput, claim.name);
  setValue(accountInput, claim.account);
  setValue(reasonInput, claim.reason);
  show(nameSlot, claim.server.name || (claim.shown.name ? claimMessage("name") : ""));
  show(accountSlot, claim.server.account || (claim.shown.account ? claimMessage("account") : ""));
  show(reasonSlot, claim.server.reason || (claim.shown.reason ? claimMessage("reason") : ""));
  reasonSlot.wrap.hidden = claim.total <= REASON_ABOVE;
  totalP.textContent = `Total: ${money(claim.total)}`;
  generalP.textContent = claim.general;
  sentP.textContent = claim.sent;
  sendButton.disabled = claim.sending;
  renderRows();
}

// ---- Sending ---------------------------------------------------------------

function join(old: string | undefined, text: string): string {
  return old ? `${old} ${text}` : text;
}

function reset(): void {
  claim.reason = "";
  claim.shown = {};
  claim.server = {};
  claim.expenses = [newExpense()];
}

/** Puts the server's texts at their fields. Texts that have no field go near Send. */
function refuse(data: unknown, ids: number[]): void {
  const info = (typeof data === "object" && data !== null ? data : {}) as { errors?: unknown; error?: unknown };
  const left: string[] = [];
  let placed = false;
  if (Array.isArray(info.errors)) {
    for (const item of info.errors as Array<{ field?: unknown; expense?: unknown; text?: unknown }>) {
      const text = typeof item?.text === "string" ? item.text : "";
      const field = typeof item?.field === "string" ? item.field : "";
      if (field === "name" || field === "account" || field === "reason") {
        claim.server[field] = join(claim.server[field], text);
        placed = true;
        continue;
      }
      const index = typeof item?.expense === "number" ? item.expense : -1;
      const e = index >= 0 && index < ids.length ? find(ids[index]) : undefined;
      if (e && ["kind", "for", "amount", "miles"].includes(field)) {
        e.server[field] = join(e.server[field], text);
        placed = true;
        continue;
      }
      if (text) left.push(text);
    }
  }
  if (!placed && left.length === 0) {
    left.push(typeof info.error === "string" && info.error ? info.error : "The claim could not be sent");
  }
  claim.general = left.join(" ");
}

async function send(): Promise<void> {
  if (claim.sending) return;
  claim.sent = "";
  claim.general = "";

  // Every wrong field shows its message; the first one gets the focus.
  const wrongFirst: HTMLElement[] = [];
  const check = (owner: Owner, key: string, text: string, control: HTMLElement): void => {
    owner.shown[key] = text !== "";
    if (text !== "") wrongFirst.push(control);
  };
  check(claim, "name", claimMessage("name"), nameInput);
  check(claim, "account", claimMessage("account"), accountInput);
  for (const e of claim.expenses) {
    const row = rows.get(e.id);
    if (!row) continue;
    check(e, "for", expenseMessage(e, "for"), row.what.control);
    if (e.kind === "Car") check(e, "miles", expenseMessage(e, "miles"), row.miles.control);
    else check(e, "amount", expenseMessage(e, "amount"), row.amount.control);
  }
  if (claim.total > REASON_ABOVE) check(claim, "reason", claimMessage("reason"), reasonInput);
  render();
  if (wrongFirst.length > 0) {
    wrongFirst[0].focus();
    return;
  }

  // A snapshot of the claim, as plain data, and the ids of its expenses in order.
  const snapshot = json(claim);
  const ids = snapshot.expenses.map((e) => e.id);
  const payload: Record<string, unknown> = {
    name: snapshot.name.trim(),
    account: snapshot.account.trim(),
    expenses: snapshot.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: milesCount(e.miles) }
        : { kind: e.kind, for: e.for.trim(), amount: amountCents(e.amount) },
    ),
  };
  if (claim.total > REASON_ABOVE) payload.reason = snapshot.reason.trim();

  claim.server = {};
  for (const e of claim.expenses) e.server = {};
  claim.sending = true;
  render();
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data: unknown = await response.json().catch(() => null);
    if (response.ok) {
      const number = (data as { number?: unknown } | null)?.number;
      claim.sent = number === undefined || number === null ? "The claim was sent" : `Claim ${String(number)} was sent`;
      reset();
    } else {
      refuse(data, ids);
    }
  } catch {
    claim.general = "The claim could not be sent";
  } finally {
    claim.sending = false;
    render();
  }
}

// ---- Wiring ----------------------------------------------------------------

wireText(nameInput, "name", () => claim, (value) => { claim.name = value; }, () => claimMessage("name"));
wireText(accountInput, "account", () => claim, (value) => { claim.account = value; }, () => claimMessage("account"));
wireText(reasonInput, "reason", () => claim, (value) => { claim.reason = value; }, () => claimMessage("reason"));

addButton.addEventListener("click", () => {
  claim.expenses.push(newExpense());
  render();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void send();
});

document.querySelector<HTMLDivElement>("#app")!.replaceChildren(h("h1", { textContent: "Expense claim" }), form, sentP);

claim.subscribe(() => render(), { skipInitialCall: true });
render();
