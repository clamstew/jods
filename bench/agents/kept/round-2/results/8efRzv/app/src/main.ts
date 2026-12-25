import { computed, store } from "jods";

type Kind = "Train" | "Meals" | "Material" | "Car";

/** Where a message of one field comes from: the server, or a local check that is shown after leaving the field. */
type Slot = { shown: boolean; server: string };

type Expense = {
  id: number;
  kind: Kind;
  for: string;
  amount: string;
  miles: string;
  forSlot: Slot;
  amountSlot: Slot;
  milesSlot: Slot;
};

type State = {
  name: string;
  account: string;
  reason: string;
  nameSlot: Slot;
  accountSlot: Slot;
  reasonSlot: Slot;
  expenses: Expense[];
  nextId: number;
  sending: boolean;
  notice: string;
};

/** A field on the page: its box (hidden when not used), its input and its message. */
type Els = { box: HTMLElement; input: HTMLInputElement; msg: HTMLElement };

type Row = {
  li: HTMLLIElement;
  kind: HTMLSelectElement;
  for: Els;
  amount: Els;
  miles: Els;
  worth: HTMLElement;
  remove: HTMLButtonElement;
};

/** One field that can carry a message, in the order of the page. */
type Check = { els: Els; slot: Slot; visible: boolean; msg: string };

const MEALS_LIMIT = 4000; // cents
const MILE_CENTS = 60;
const REASON_ABOVE = 50000; // cents

function emptySlot(): Slot {
  return { shown: false, server: "" };
}

function newExpense(id: number): Expense {
  return {
    id,
    kind: "Train",
    for: "",
    amount: "",
    miles: "",
    forSlot: emptySlot(),
    amountSlot: emptySlot(),
    milesSlot: emptySlot(),
  };
}

const state = store<State>({
  name: "",
  account: "",
  reason: "",
  nameSlot: emptySlot(),
  accountSlot: emptySlot(),
  reasonSlot: emptySlot(),
  expenses: [] as Expense[],
  nextId: 1,
  sending: false,
  notice: "",
});

// Dollars as cents: "12", "12.5", "12.50" are fine, "12." and "-1" are not. Null when not a valid amount.
function centsOf(text: string): number | null {
  const match = /^(\d*)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match || (match[1] === "" && !match[2])) return null;
  const cents = Number(match[1] || "0") * 100 + Number((match[2] || "0").padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

// Whole miles above 0. Null when not valid.
function milesOf(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const miles = Number(t);
  return miles > 0 && Number.isSafeInteger(miles * MILE_CENTS) ? miles : null;
}

function amountError(e: Expense): string {
  const cents = centsOf(e.amount);
  if (cents === null || cents === 0) return "Please enter an amount";
  if (e.kind === "Meals" && cents > MEALS_LIMIT) return "Meals are at most $40.00";
  return "";
}

function milesError(e: Expense): string {
  return milesOf(e.miles) === null ? "Please enter the miles" : "";
}

/** What an expense counts in the total. A wrong or missing amount or miles counts as 0. */
function expenseCents(e: Expense): number {
  if (e.kind === "Car") {
    const miles = milesOf(e.miles);
    return miles === null ? 0 : miles * MILE_CENTS;
  }
  if (amountError(e) !== "") return 0;
  return centsOf(e.amount) ?? 0;
}

const total = computed((): number => state.expenses.reduce((sum, e) => sum + expenseCents(e), 0));

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

function staticEls(name: string): Els {
  return { box: $(`${name}-box`), input: $<HTMLInputElement>(name), msg: $(`${name}-msg`) };
}

const form = $<HTMLFormElement>("claim");
const fieldset = $<HTMLFieldSetElement>("fields");
const listEl = $<HTMLUListElement>("expenses");
const notice = $("notice");
const nameEls = staticEls("name");
const accountEls = staticEls("account");
const reasonEls = staticEls("reason");
const rows = new Map<number, Row>();

function expenseOf(id: number): Expense {
  return state.expenses.find((e) => e.id === id)!;
}

/** Every field that can carry a message, in page order, with what it should show now. */
function checks(): Check[] {
  const list: Check[] = [
    {
      els: nameEls,
      slot: state.nameSlot,
      visible: true,
      msg: state.name.trim() ? "" : "Please enter your name",
    },
    {
      els: accountEls,
      slot: state.accountSlot,
      visible: true,
      msg: /^\d{8,12}$/.test(state.account.trim()) ? "" : "Please enter 8 to 12 digits",
    },
  ];
  for (const e of state.expenses) {
    const row = rows.get(e.id)!;
    const car = e.kind === "Car";
    list.push({
      els: row.for,
      slot: e.forSlot,
      visible: true,
      msg: e.for.trim() ? "" : "Please say what it was for",
    });
    list.push({ els: row.amount, slot: e.amountSlot, visible: !car, msg: car ? "" : amountError(e) });
    list.push({ els: row.miles, slot: e.milesSlot, visible: car, msg: car ? milesError(e) : "" });
  }
  const reasonVisible = total() > REASON_ABOVE;
  list.push({
    els: reasonEls,
    slot: state.reasonSlot,
    visible: reasonVisible,
    msg: reasonVisible && !state.reason.trim() ? "Please give a reason" : "",
  });
  return list;
}

function refresh(): void {
  for (const c of checks()) {
    // A field that is right has no message, and the next wrong value waits until the field is left again.
    if (c.msg === "") c.slot.shown = false;
    const text = c.visible ? c.slot.server || (c.slot.shown ? c.msg : "") : "";
    c.els.box.hidden = !c.visible;
    c.els.msg.textContent = text;
    c.els.input.setAttribute("aria-invalid", String(text !== ""));
  }
  for (const e of state.expenses) {
    const row = rows.get(e.id)!;
    row.worth.hidden = e.kind !== "Car";
    row.worth.textContent = e.kind === "Car" ? money(expenseCents(e)) : "";
    row.remove.disabled = state.expenses.length === 1 || state.sending;
  }
  $("total").textContent = `Total: ${money(total())}`;
  fieldset.disabled = state.sending;
  notice.textContent = state.notice;
}

/** Text fields: the value is written while typing, the server's message goes away, and the local message shows after leaving. */
function wireText(els: Els, slot: () => Slot, write: (value: string) => void): void {
  els.input.addEventListener("input", () => {
    write(els.input.value);
    slot().server = "";
    refresh();
  });
  els.input.addEventListener("blur", () => {
    slot().shown = true;
    refresh();
  });
}

function buildRow(e: Expense): void {
  const id = e.id;
  const li = document.createElement("li");
  li.innerHTML = `
    <div class="field">
      <label for="kind-${id}">Kind</label>
      <select id="kind-${id}">
        <option>Train</option><option>Meals</option><option>Material</option><option>Car</option>
      </select>
    </div>
    <div class="field" id="for-box-${id}">
      <label for="for-${id}">What for</label>
      <input id="for-${id}" type="text" aria-describedby="for-msg-${id}" />
      <span id="for-msg-${id}" class="msg"></span>
    </div>
    <div class="field" id="amount-box-${id}">
      <label for="amount-${id}">Amount</label>
      <input id="amount-${id}" type="text" inputmode="decimal" aria-describedby="amount-msg-${id}" />
      <span id="amount-msg-${id}" class="msg"></span>
    </div>
    <div class="field" id="miles-box-${id}">
      <label for="miles-${id}">Miles</label>
      <input id="miles-${id}" type="text" inputmode="numeric" aria-describedby="miles-msg-${id}" />
      <span id="miles-msg-${id}" class="msg"></span>
      <span id="worth-${id}" class="worth"></span>
    </div>
    <button type="button" id="remove-${id}">Remove</button>
  `;
  const q = <T extends Element>(selector: string): T => li.querySelector<T>(selector)!;
  const els = (name: "for" | "amount" | "miles"): Els => ({
    box: q<HTMLElement>(`#${name}-box-${id}`),
    input: q<HTMLInputElement>(`#${name}-${id}`),
    msg: q<HTMLElement>(`#${name}-msg-${id}`),
  });
  const row: Row = {
    li,
    kind: q<HTMLSelectElement>(`#kind-${id}`),
    for: els("for"),
    amount: els("amount"),
    miles: els("miles"),
    worth: q<HTMLElement>(`#worth-${id}`),
    remove: q<HTMLButtonElement>(`#remove-${id}`),
  };
  row.kind.value = e.kind;
  row.for.input.value = e.for;
  row.amount.input.value = e.amount;
  row.miles.input.value = e.miles;
  rows.set(id, row);
  listEl.append(li);

  row.kind.addEventListener("change", () => {
    expenseOf(id).kind = row.kind.value as Kind;
    refresh();
  });
  wireText(row.for, () => expenseOf(id).forSlot, (value) => {
    expenseOf(id).for = value;
  });
  wireText(row.amount, () => expenseOf(id).amountSlot, (value) => {
    expenseOf(id).amount = value;
  });
  wireText(row.miles, () => expenseOf(id).milesSlot, (value) => {
    expenseOf(id).miles = value;
  });
  row.remove.addEventListener("click", () => removeExpense(id));
}

function addExpense(): void {
  const e = newExpense(state.nextId);
  state.nextId += 1;
  state.expenses.push(e);
  buildRow(e);
  refresh();
}

function removeExpense(id: number): void {
  if (state.expenses.length === 1) return;
  state.expenses = state.expenses.filter((e) => e.id !== id);
  rows.get(id)?.li.remove();
  rows.delete(id);
  refresh();
}

/** After a sent claim: name and account stay, the rest is as in a new claim. */
function resetForm(): void {
  for (const row of rows.values()) row.li.remove();
  rows.clear();
  const fresh = newExpense(state.nextId);
  state.nextId += 1;
  state.expenses = [fresh];
  buildRow(fresh);
  state.reason = "";
  reasonEls.input.value = "";
  state.nameSlot = emptySlot();
  state.accountSlot = emptySlot();
  state.reasonSlot = emptySlot();
}

/** Puts a server message at its field. Returns false when it names no such field, so it is shown near Send. */
function placeError(error: any, sentIds: number[]): boolean {
  const text = typeof error?.text === "string" ? error.text : "";
  if (text === "") return false;
  const field = error?.field;
  if (field === "name") {
    state.nameSlot.server = text;
    return true;
  }
  if (field === "account") {
    state.accountSlot.server = text;
    return true;
  }
  if (field === "reason") {
    if (total() <= REASON_ABOVE) return false;
    state.reasonSlot.server = text;
    return true;
  }
  if (field === "for" || field === "amount" || field === "miles") {
    const index = error.expense;
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= sentIds.length) return false;
    const e = state.expenses.find((x) => x.id === sentIds[index]);
    if (!e) return false;
    if (field === "for") {
      e.forSlot.server = text;
      return true;
    }
    if (field === "amount" && e.kind !== "Car") {
      e.amountSlot.server = text;
      return true;
    }
    if (field === "miles" && e.kind === "Car") {
      e.milesSlot.server = text;
      return true;
    }
  }
  return false;
}

function showRefusal(data: any, sentIds: number[]): void {
  const errors: any[] = Array.isArray(data?.errors) ? data.errors : [];
  const loose: string[] = [];
  let placed = 0;
  for (const error of errors) {
    if (placeError(error, sentIds)) placed += 1;
    else if (typeof error?.text === "string" && error.text !== "") loose.push(error.text);
  }
  if (loose.length > 0) {
    state.notice = loose.join(" ");
  } else if (placed === 0) {
    state.notice = typeof data?.error === "string" && data.error !== "" ? data.error : "The claim could not be sent";
  } else {
    state.notice = "";
  }
}

async function send(): Promise<void> {
  if (state.sending) return;

  const list = checks();
  for (const c of list) {
    if (c.msg !== "") c.slot.shown = true;
  }
  const wrong = list.find((c) => c.msg !== "");
  if (wrong) {
    refresh();
    wrong.els.input.focus();
    return;
  }

  const body = {
    name: state.name.trim(),
    account: state.account.trim(),
    expenses: state.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.for.trim(), miles: milesOf(e.miles) }
        : { kind: e.kind, for: e.for.trim(), amount: centsOf(e.amount) }
    ),
    ...(total() > REASON_ABOVE ? { reason: state.reason.trim() } : {}),
  };
  const sentIds = state.expenses.map((e) => e.id);

  // A new try clears the messages of the last one.
  for (const e of state.expenses) {
    e.forSlot.server = "";
    e.amountSlot.server = "";
    e.milesSlot.server = "";
  }
  state.nameSlot.server = "";
  state.accountSlot.server = "";
  state.reasonSlot.server = "";
  state.sending = true;
  state.notice = "";
  refresh();

  let res: Response | undefined;
  let data: any = undefined;
  try {
    res = await fetch("/api/claims", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    data = await res.json().catch(() => undefined);
  } catch {
    res = undefined;
  }

  state.sending = false;
  if (!res) {
    state.notice = "The claim could not be sent";
  } else if (res.ok) {
    const number = data?.number;
    resetForm();
    state.notice = number != null ? `Claim ${number} was sent` : "The claim was sent";
  } else {
    showRefusal(data, sentIds);
  }
  refresh();
}

wireText(nameEls, () => state.nameSlot, (value) => {
  state.name = value;
});
wireText(accountEls, () => state.accountSlot, (value) => {
  state.account = value;
});
wireText(reasonEls, () => state.reasonSlot, (value) => {
  state.reason = value;
});
$<HTMLButtonElement>("add").addEventListener("click", addExpense);
form.addEventListener("submit", (event) => {
  event.preventDefault();
  void send();
});

const first = newExpense(state.nextId);
state.nextId += 1;
state.expenses.push(first);
buildRow(first);
refresh();
