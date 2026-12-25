import { computed, store } from "jods";

// ---------------------------------------------------------------- types & rules

type Kind = "Train" | "Meals" | "Material" | "Car";
const KINDS: Kind[] = ["Train", "Meals", "Material", "Car"];

type Row = {
  id: number;
  kind: Kind;
  for: string;
  amount: string; // as typed
  miles: string; // as typed
};

const MILE_CENTS = 60; // a mile is worth $0.60
const MEALS_LIMIT = 4000; // $40.00
const REASON_LIMIT = 50000; // more than $500.00

const FALLBACK = "The claim could not be sent";

/** Cents for a typed amount such as `12`, `12.5` or `12.50`; null if wrong. */
function parseCents(text: string): number | null {
  const m = /^(\d*)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m || (m[1] === "" && m[2] === undefined)) return null;
  const cents = Number(m[1] || "0") * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Whole miles above zero; null if wrong. */
function parseMiles(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function amountMessage(row: Row): string {
  const cents = parseCents(row.amount);
  if (cents === null || cents <= 0) return "Please enter an amount";
  if (row.kind === "Meals" && cents > MEALS_LIMIT) return "Meals are at most $40.00";
  return "";
}

/** Value of one expense in cents; a wrong amount or miles counts as 0. */
function rowCents(row: Row): number {
  if (row.kind === "Car") {
    const miles = parseMiles(row.miles);
    return miles === null ? 0 : miles * MILE_CENTS;
  }
  const cents = parseCents(row.amount);
  if (cents === null || cents <= 0) return 0;
  if (row.kind === "Meals" && cents > MEALS_LIMIT) return 0;
  return cents;
}

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

// ---------------------------------------------------------------- state

const state = store({
  name: "",
  account: "",
  reason: "",
  rows: [] as Row[],
  sending: false,
  total: computed((): number => state.rows.reduce((sum, row) => sum + rowCents(row), 0)),
});

// ---------------------------------------------------------------- page

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <h1>Expense claim</h1>
  <form id="claim" novalidate>
    <fieldset id="fields">
      <div class="field">
        <label for="name">Your name</label>
        <input id="name" type="text" autocomplete="name" />
        <p class="error" id="name-msg"></p>
      </div>
      <div class="field">
        <label for="account">Account number</label>
        <input id="account" type="text" inputmode="numeric" autocomplete="off" />
        <p class="error" id="account-msg"></p>
      </div>
      <h2>Expenses</h2>
      <ul id="expenses" aria-label="Expenses"></ul>
      <button type="button" id="add">Add an expense</button>
      <p id="total" aria-live="polite">Total: $0.00</p>
      <div class="field" id="reason-field" hidden>
        <label for="reason">Reason</label>
        <input id="reason" type="text" />
        <p class="error" id="reason-msg"></p>
      </div>
      <button type="submit" id="send">Send</button>
      <p class="error" id="general"></p>
    </fieldset>
    <p id="sent" role="status"></p>
  </form>
`;

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const form = byId<HTMLFormElement>("claim");
const fieldset = byId<HTMLFieldSetElement>("fields");
const nameInput = byId<HTMLInputElement>("name");
const accountInput = byId<HTMLInputElement>("account");
const reasonInput = byId<HTMLInputElement>("reason");
const reasonField = byId<HTMLDivElement>("reason-field");
const list = byId<HTMLUListElement>("expenses");
const addButton = byId<HTMLButtonElement>("add");
const totalEl = byId<HTMLParagraphElement>("total");
const generalEl = byId<HTMLParagraphElement>("general");
const sentEl = byId<HTMLParagraphElement>("sent");

// ---------------------------------------------------------------- fields and messages

type FieldRef = {
  input: HTMLInputElement;
  msg: HTMLElement;
  check: () => string; // "" when right
  active: () => boolean; // false when the field is not on the page
};

// Keys: "name", "account", "reason", or `${rowId}.for|amount|miles`.
const fields = new Map<string, FieldRef>();
const shown = new Map<string, string>(); // local messages, after leaving or Send
const remote = new Map<string, string>(); // messages from the server

function register(
  key: string,
  input: HTMLInputElement,
  msg: HTMLElement,
  check: () => string,
  active: () => boolean = () => true,
) {
  msg.id = `${input.id}-msg`;
  input.setAttribute("aria-describedby", msg.id);
  fields.set(key, { input, msg, check, active });
}

function paint(key: string) {
  const f = fields.get(key);
  if (!f) return;
  const text = shown.get(key) || remote.get(key) || "";
  f.msg.textContent = text;
  f.input.setAttribute("aria-invalid", String(text !== ""));
}

/** Typing: a server message goes away; a shown local message follows the value. */
function onInput(key: string) {
  const f = fields.get(key);
  if (!f) return;
  remote.delete(key);
  if (shown.get(key)) shown.set(key, f.check());
  paint(key);
}

/** Leaving a field: its message appears if it is wrong. */
function onBlur(key: string) {
  const f = fields.get(key);
  if (!f) return;
  shown.set(key, f.check());
  paint(key);
}

function rowById(id: number): Row | undefined {
  return state.rows.find((r) => r.id === id);
}

/** Fields on the page, in page order. */
function activeFields(): [string, FieldRef][] {
  const keys = ["name", "account"];
  for (const row of state.rows) {
    keys.push(`${row.id}.for`, `${row.id}.${row.kind === "Car" ? "miles" : "amount"}`);
  }
  keys.push("reason");
  const result: [string, FieldRef][] = [];
  for (const key of keys) {
    const f = fields.get(key);
    if (f && f.active()) result.push([key, f]);
  }
  return result;
}

function forget(match: (key: string) => boolean) {
  for (const map of [fields, shown, remote]) {
    for (const key of [...map.keys()]) if (match(key)) map.delete(key);
  }
}

// Top-level fields
register("name", nameInput, byId("name-msg"), () =>
  state.name.trim() ? "" : "Please enter your name",
);
register("account", accountInput, byId("account-msg"), () =>
  /^\d{8,12}$/.test(state.account.trim()) ? "" : "Please enter 8 to 12 digits",
);
register(
  "reason",
  reasonInput,
  byId("reason-msg"),
  () => (state.reason.trim() ? "" : "Please give a reason"),
  () => state.total > REASON_LIMIT,
);

nameInput.addEventListener("input", () => {
  state.name = nameInput.value;
  onInput("name");
});
nameInput.addEventListener("blur", () => onBlur("name"));

accountInput.addEventListener("input", () => {
  state.account = accountInput.value;
  onInput("account");
});
accountInput.addEventListener("blur", () => onBlur("account"));

reasonInput.addEventListener("input", () => {
  state.reason = reasonInput.value;
  onInput("reason");
});
reasonInput.addEventListener("blur", () => onBlur("reason"));

// ---------------------------------------------------------------- expenses

type RowDom = {
  li: HTMLLIElement;
  kind: HTMLSelectElement;
  slot: HTMLDivElement;
  worth: HTMLSpanElement | null;
  remove: HTMLButtonElement;
};

const rowDom = new Map<number, RowDom>();
let nextRowId = 1;
let nextDomId = 1;

/** A label, a control and a message place, with the label tied to the control. */
function labelled(text: string, control: HTMLInputElement | HTMLSelectElement) {
  control.id = `f${nextDomId++}`;
  const label = document.createElement("label");
  label.htmlFor = control.id;
  label.textContent = text;
  const msg = document.createElement("p");
  msg.className = "error";
  const wrap = document.createElement("div");
  wrap.className = "field";
  wrap.append(label, control, msg);
  return { wrap, msg };
}

function textInput(inputMode: string): HTMLInputElement {
  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = inputMode;
  input.autocomplete = "off";
  return input;
}

/** Connects one field to the row's data: typing writes it, leaving checks it. */
function wire(
  key: string,
  input: HTMLInputElement,
  msg: HTMLElement,
  check: () => string,
  write: (value: string) => void,
) {
  register(key, input, msg, check);
  input.addEventListener("input", () => {
    write(input.value);
    onInput(key);
  });
  input.addEventListener("blur", () => onBlur(key));
}

/** The amount, or the miles and their worth, depending on the kind. */
function renderSlot(id: number) {
  const row = rowById(id);
  const rd = rowDom.get(id);
  if (!row || !rd) return;

  fields.delete(`${id}.amount`);
  fields.delete(`${id}.miles`);
  rd.slot.replaceChildren();
  rd.worth = null;

  if (row.kind === "Car") {
    const input = textInput("numeric");
    input.value = row.miles;
    const f = labelled("Miles", input);
    const worth = document.createElement("span");
    worth.className = "worth";
    rd.worth = worth;
    rd.slot.append(f.wrap, worth);
    wire(
      `${id}.miles`,
      input,
      f.msg,
      () => (parseMiles(rowById(id)?.miles ?? "") === null ? "Please enter the miles" : ""),
      (value) => {
        const r = rowById(id);
        if (r) r.miles = value;
      },
    );
  } else {
    const input = textInput("decimal");
    input.value = row.amount;
    const f = labelled("Amount", input);
    rd.slot.append(f.wrap);
    wire(
      `${id}.amount`,
      input,
      f.msg,
      () => {
        const r = rowById(id);
        return r ? amountMessage(r) : "";
      },
      (value) => {
        const r = rowById(id);
        if (r) r.amount = value;
      },
    );
  }
}

function mountRow(id: number) {
  const row = rowById(id);
  if (!row) return;

  const li = document.createElement("li");
  li.className = "expense";

  const kind = document.createElement("select");
  for (const k of KINDS) kind.append(new Option(k, k));
  kind.value = row.kind;
  const kindField = labelled("Kind", kind);

  const forInput = textInput("text");
  forInput.value = row.for;
  const forField = labelled("What for", forInput);

  const slot = document.createElement("div");
  slot.className = "slot";

  const remove = document.createElement("button");
  remove.type = "button";
  remove.textContent = "Remove";

  li.append(kindField.wrap, forField.wrap, slot, remove);
  list.append(li);
  rowDom.set(id, { li, kind, slot, worth: null, remove });

  kind.addEventListener("change", () => {
    const r = rowById(id);
    if (!r) return;
    r.kind = kind.value as Kind;
    shown.delete(`${id}.amount`);
    remote.delete(`${id}.amount`);
    shown.delete(`${id}.miles`);
    remote.delete(`${id}.miles`);
    renderSlot(id);
  });

  wire(
    `${id}.for`,
    forInput,
    forField.msg,
    () => (rowById(id)?.for.trim() ? "" : "Please say what it was for"),
    (value) => {
      const r = rowById(id);
      if (r) r.for = value;
    },
  );

  remove.addEventListener("click", () => removeRow(id));

  renderSlot(id);
  renderSummary();
}

function addRow() {
  const id = nextRowId++;
  state.rows.push({ id, kind: "Train", for: "", amount: "", miles: "" });
  mountRow(id);
}

function removeRow(id: number) {
  if (state.rows.length <= 1) return;
  const index = state.rows.findIndex((r) => r.id === id);
  if (index < 0) return;
  state.rows.splice(index, 1);
  rowDom.get(id)?.li.remove();
  rowDom.delete(id);
  forget((key) => key.startsWith(`${id}.`));
  renderSummary();
}

addButton.addEventListener("click", addRow);

// ---------------------------------------------------------------- summary (runs after every change)

function renderSummary() {
  const total = state.total;
  totalEl.textContent = `Total: ${money(total)}`;

  const reasonOn = total > REASON_LIMIT;
  reasonField.hidden = !reasonOn;
  if (!reasonOn) {
    shown.delete("reason");
    remote.delete("reason");
    paint("reason");
  }

  for (const row of state.rows) {
    const rd = rowDom.get(row.id);
    if (!rd) continue;
    if (rd.worth) rd.worth.textContent = money(rowCents(row));
    rd.remove.disabled = state.rows.length <= 1;
  }

  fieldset.disabled = state.sending;
}

// ---------------------------------------------------------------- sending

function buildPayload() {
  const expenses = state.rows.map((row) =>
    row.kind === "Car"
      ? { kind: row.kind, for: row.for.trim(), miles: parseMiles(row.miles) ?? 0 }
      : { kind: row.kind, for: row.for.trim(), amount: parseCents(row.amount) ?? 0 },
  );
  const payload: Record<string, unknown> = {
    name: state.name.trim(),
    account: state.account.trim(),
    expenses,
  };
  if (state.total > REASON_LIMIT) payload.reason = state.reason.trim();
  return payload;
}

/** Maps a server error to the key of its field, using the rows as they were sent. */
function keyFor(field: unknown, expense: unknown, sentIds: number[]): string | null {
  if (typeof field !== "string") return null;
  if (typeof expense === "number") {
    const id = sentIds[expense];
    return id !== undefined && ["for", "amount", "miles"].includes(field) ? `${id}.${field}` : null;
  }
  return ["name", "account", "reason"].includes(field) ? field : null;
}

function showFailure(body: unknown, sentIds: number[]) {
  const data = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const errors = Array.isArray(data.errors) ? (data.errors as unknown[]) : [];
  const texts: string[] = [];
  let matched = 0;

  for (const item of errors) {
    const e = (typeof item === "object" && item !== null ? item : {}) as Record<string, unknown>;
    const text = typeof e.text === "string" && e.text ? e.text : FALLBACK;
    const key = keyFor(e.field, e.expense, sentIds);
    const f = key ? fields.get(key) : undefined;
    if (key && f && f.active()) {
      remote.set(key, text);
      paint(key);
      matched++;
    } else {
      texts.push(text);
    }
  }

  if (errors.length === 0 && typeof data.error === "string" && data.error) {
    texts.push(data.error);
  }
  if (texts.length === 0 && matched === 0) texts.push(FALLBACK);
  generalEl.textContent = texts.join(" ");
}

/** A new claim: name and account stay, everything else starts again. */
function startNewClaim() {
  state.rows.splice(0, state.rows.length);
  for (const rd of rowDom.values()) rd.li.remove();
  rowDom.clear();
  forget((key) => key.includes("."));
  shown.clear();
  remote.clear();
  state.reason = "";
  reasonInput.value = "";
  addRow();
  for (const key of ["name", "account", "reason"]) paint(key);
}

async function submitClaim(event: SubmitEvent) {
  event.preventDefault();
  if (state.sending) return;

  let first: FieldRef | null = null;
  for (const [key, f] of activeFields()) {
    const text = f.check();
    shown.set(key, text);
    paint(key);
    if (text && !first) first = f;
  }
  if (first) {
    first.input.focus();
    return;
  }

  // The claim goes out: messages from the server and the last attempt are cleared.
  remote.clear();
  generalEl.textContent = "";
  sentEl.textContent = "";
  for (const key of fields.keys()) paint(key);

  const sentIds = state.rows.map((r) => r.id);
  state.sending = true;
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(buildPayload()),
    });
    const body: unknown = await response.json().catch(() => null);
    const number = (body as { number?: unknown } | null)?.number;
    if (response.ok && typeof number === "string") {
      startNewClaim();
      sentEl.textContent = `Claim ${number} was sent`;
    } else {
      showFailure(body, sentIds);
    }
  } catch {
    showFailure(null, sentIds);
  } finally {
    state.sending = false;
  }
}

form.addEventListener("submit", (event) => {
  void submitClaim(event);
});

// ---------------------------------------------------------------- start

addRow();
state.subscribe(renderSummary);
renderSummary();
