import { store } from "jods";

// ---------------------------------------------------------------------------
// The rules
// ---------------------------------------------------------------------------

const REASON_ABOVE = 50_000; // cents: a reason is needed above $500
const MEALS_MAX = 4_000; // cents: $40.00
const MILE_CENTS = 60; // a mile is worth $0.60

const KINDS = ["Train", "Meals", "Material", "Car"] as const;
type Kind = (typeof KINDS)[number];

const EXPENSE_KEYS = ["kind", "for", "amount", "miles"] as const;
type ExpenseKey = (typeof EXPENSE_KEYS)[number];
function isExpenseKey(value: unknown): value is ExpenseKey {
  return (EXPENSE_KEYS as readonly unknown[]).includes(value);
}

type Expense = {
  id: number;
  kind: Kind;
  what: string;
  amount: string;
  miles: string;
  // Client messages that are showing, because the field was left wrong.
  shown: { for?: boolean; amount?: boolean; miles?: boolean };
  // Messages from the server, until the field is changed or the claim is sent again.
  errors: Partial<Record<ExpenseKey, string>>;
};

type State = {
  name: string;
  account: string;
  reason: string;
  nameShown: boolean;
  accountShown: boolean;
  reasonShown: boolean;
  nameError: string;
  accountError: string;
  reasonError: string;
  expenses: Expense[];
  sending: boolean;
  result: string;
  sendError: string;
};

type ExpenseProblems = Record<"for" | "amount" | "miles", string>;
type Problems = {
  name: string;
  account: string;
  reason: string;
  expenses: Record<number, ExpenseProblems>;
};

// Amount in dollars as cents, or null when it is wrong, missing or not above 0.
function amountCents(text: string): number | null {
  const m = /^(\d*)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m || (m[1] === "" && m[2] === undefined)) return null;
  const cents = Number(m[1] || "0") * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

// Whole miles above 0, or null.
function milesValue(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const miles = Number(t);
  return miles > 0 && Number.isSafeInteger(miles * MILE_CENTS) ? miles : null;
}

// The value of one expense in cents. Wrong or missing counts as 0.
function expenseCents(e: Expense): number {
  if (e.kind === "Car") {
    const miles = milesValue(e.miles);
    return miles === null ? 0 : miles * MILE_CENTS;
  }
  const cents = amountCents(e.amount);
  if (cents === null || (e.kind === "Meals" && cents > MEALS_MAX)) return 0;
  return cents;
}

function totalCents(s: State): number {
  return s.expenses.reduce((sum, e) => sum + expenseCents(e), 0);
}

function problems(s: State): Problems {
  const expenses: Record<number, ExpenseProblems> = {};
  for (const e of s.expenses) {
    const p: ExpenseProblems = { for: "", amount: "", miles: "" };
    if (e.what.trim() === "") p.for = "Please say what it was for";
    if (e.kind === "Car") {
      if (milesValue(e.miles) === null) p.miles = "Please enter the miles";
    } else {
      const cents = amountCents(e.amount);
      if (cents === null) p.amount = "Please enter an amount";
      else if (e.kind === "Meals" && cents > MEALS_MAX) p.amount = "Meals are at most $40.00";
    }
    expenses[e.id] = p;
  }
  return {
    name: s.name.trim() === "" ? "Please enter your name" : "",
    account: /^\d{8,12}$/.test(s.account.trim()) ? "" : "Please enter 8 to 12 digits",
    reason: totalCents(s) > REASON_ABOVE && s.reason.trim() === "" ? "Please give a reason" : "",
    expenses,
  };
}

// Messages stay only on fields that are still wrong. Called after every change.
function reconcile(s: State): Partial<State> {
  const p = problems(s);
  return {
    nameShown: s.nameShown && p.name !== "",
    accountShown: s.accountShown && p.account !== "",
    reasonShown: s.reasonShown && p.reason !== "",
    expenses: s.expenses.map((e) => {
      const ep = p.expenses[e.id];
      return {
        ...e,
        shown: {
          for: !!e.shown.for && ep.for !== "",
          amount: !!e.shown.amount && ep.amount !== "",
          miles: !!e.shown.miles && ep.miles !== "",
        },
      };
    }),
  };
}

const money = (cents: number): string => `$${(cents / 100).toFixed(2)}`;
const join = (a: string, b: string): string => (a ? `${a} ${b}` : b);

// ---------------------------------------------------------------------------
// The state (jods)
// ---------------------------------------------------------------------------

let nextExpenseId = 1;
function newExpense(): Expense {
  return { id: nextExpenseId++, kind: "Train", what: "", amount: "", miles: "", shown: {}, errors: {} };
}

const claim = store<State>({
  name: "",
  account: "",
  reason: "",
  nameShown: false,
  accountShown: false,
  reasonShown: false,
  nameError: "",
  accountError: "",
  reasonError: "",
  expenses: [newExpense()],
  sending: false,
  result: "",
  sendError: "",
});

// Every change goes through here: the new state is checked, then written.
function update(change: (s: State) => Partial<State>): void {
  const current = claim.getState() as State;
  const patch = change(current);
  claim.setState({ ...patch, ...reconcile({ ...current, ...patch }) });
}

function patchExpense(s: State, id: number, change: (e: Expense) => Partial<Expense>): Partial<State> {
  return { expenses: s.expenses.map((e) => (e.id === id ? { ...e, ...change(e) } : e)) };
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

let uid = 0;
const newId = (base: string): string => `${base}-${++uid}`;

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  el.append(...children);
  return el;
}

type Control = HTMLInputElement | HTMLSelectElement;
type Labeled<C extends Control> = { wrap: HTMLDivElement; control: C; msg: HTMLSpanElement };

function labeled<C extends Control>(text: string, control: C): Labeled<C> {
  const id = newId("field");
  const msgId = `${id}-msg`;
  control.id = id;
  control.setAttribute("aria-describedby", msgId);
  const msg = make("span", { id: msgId, class: "error" });
  const wrap = make("div", { class: "field" }, make("label", { for: id }, text), control, msg);
  return { wrap, control, msg };
}

function textInput(attrs: Record<string, string> = {}): HTMLInputElement {
  return make("input", { type: "text", ...attrs });
}

function show(f: { control: Control; msg: HTMLSpanElement }, text: string): void {
  f.msg.textContent = text;
  f.control.setAttribute("aria-invalid", text ? "true" : "false");
}

const nameInput = textInput({ autocomplete: "name" });
const nameField = labeled("Your name", nameInput);
const accountInput = textInput({ inputmode: "numeric", autocomplete: "off" });
const accountField = labeled("Account number", accountInput);
const reasonInput = textInput();
const reasonField = labeled("Reason", reasonInput);
const list = make("ul", { "aria-label": "Expenses" });
const addButton = make("button", { type: "button" }, "Add an expense");
const totalEl = make("p", { class: "total" });
const sendButton = make("button", { type: "submit" }, "Send");
const fieldset = make(
  "fieldset",
  {},
  nameField.wrap,
  accountField.wrap,
  list,
  addButton,
  totalEl,
  reasonField.wrap,
  sendButton,
);
const sendError = make("p", { class: "error", role: "alert" });
const result = make("p", { class: "result", role: "status" });
const form = make("form", { novalidate: "" }, fieldset, sendError, result);

type Row = {
  li: HTMLLIElement;
  kind: Labeled<HTMLSelectElement>;
  what: Labeled<HTMLInputElement>;
  amount: Labeled<HTMLInputElement>;
  miles: Labeled<HTMLInputElement>;
  worth: HTMLSpanElement;
  remove: HTMLButtonElement;
};
const rows = new Map<number, Row>();

function buildRow(id: number): Row {
  const kind = make("select", {}, ...KINDS.map((k) => make("option", { value: k }, k)));
  const what = textInput();
  const amount = textInput({ inputmode: "decimal" });
  const miles = textInput({ inputmode: "numeric" });
  const kindF = labeled("Kind", kind);
  const whatF = labeled("What for", what);
  const amountF = labeled("Amount", amount);
  const milesF = labeled("Miles", miles);
  const worth = make("span", { class: "worth" });
  milesF.msg.before(worth);
  const remove = make("button", { type: "button" }, "Remove");
  const li = make("li", {}, kindF.wrap, whatF.wrap, amountF.wrap, milesF.wrap, remove);

  kind.addEventListener("change", () =>
    update((s) =>
      patchExpense(s, id, (e) => ({
        kind: kind.value as Kind,
        errors: { ...e.errors, kind: "" },
        shown: { ...e.shown, amount: false, miles: false },
      })),
    ),
  );
  what.addEventListener("input", () =>
    update((s) => patchExpense(s, id, (e) => ({ what: what.value, errors: { ...e.errors, for: "" } }))),
  );
  what.addEventListener("blur", () =>
    update((s) => patchExpense(s, id, (e) => ({ shown: { ...e.shown, for: true } }))),
  );
  amount.addEventListener("input", () =>
    update((s) => patchExpense(s, id, (e) => ({ amount: amount.value, errors: { ...e.errors, amount: "" } }))),
  );
  amount.addEventListener("blur", () =>
    update((s) => patchExpense(s, id, (e) => ({ shown: { ...e.shown, amount: true } }))),
  );
  miles.addEventListener("input", () =>
    update((s) => patchExpense(s, id, (e) => ({ miles: miles.value, errors: { ...e.errors, miles: "" } }))),
  );
  miles.addEventListener("blur", () =>
    update((s) => patchExpense(s, id, (e) => ({ shown: { ...e.shown, miles: true } }))),
  );
  remove.addEventListener("click", () =>
    update((s) => ({ expenses: s.expenses.filter((e) => e.id !== id) })),
  );

  return { li, kind: kindF, what: whatF, amount: amountF, miles: milesF, worth, remove };
}

function updateRow(row: Row, e: Expense, count: number, p: ExpenseProblems): void {
  const car = e.kind === "Car";
  if (row.kind.control.value !== e.kind) row.kind.control.value = e.kind;
  row.amount.wrap.hidden = car;
  row.miles.wrap.hidden = !car;
  row.worth.textContent = car ? money(expenseCents(e)) : "";
  show(row.kind, e.errors.kind ?? "");
  show(row.what, e.errors.for || (e.shown.for ? p.for : ""));
  show(row.amount, e.errors.amount || (e.shown.amount ? p.amount : ""));
  show(row.miles, e.errors.miles || (e.shown.miles ? p.miles : ""));
  row.remove.disabled = count <= 1;
}

// Draws the state. Inputs are not written here, so typing and focus are kept.
function render(s: State): void {
  const p = problems(s);
  const total = totalCents(s);

  show(nameField, s.nameError || (s.nameShown ? p.name : ""));
  show(accountField, s.accountError || (s.accountShown ? p.account : ""));
  reasonField.wrap.hidden = total <= REASON_ABOVE;
  show(reasonField, s.reasonError || (s.reasonShown ? p.reason : ""));
  totalEl.textContent = `Total: ${money(total)}`;

  const alive = new Set(s.expenses.map((e) => e.id));
  for (const [id, row] of rows) {
    if (!alive.has(id)) {
      row.li.remove();
      rows.delete(id);
    }
  }
  s.expenses.forEach((e, index) => {
    let row = rows.get(e.id);
    if (!row) {
      row = buildRow(e.id);
      rows.set(e.id, row);
    }
    if (list.children[index] !== row.li) list.insertBefore(row.li, list.children[index] ?? null);
    updateRow(row, e, s.expenses.length, p.expenses[e.id]);
  });

  fieldset.disabled = s.sending;
  sendButton.disabled = s.sending;
  sendError.textContent = s.sendError;
  result.textContent = s.result;
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

type ApiBody = { number?: unknown; error?: unknown; errors?: unknown };

async function readBody(response: Response): Promise<ApiBody | null> {
  try {
    const data: unknown = await response.json();
    return typeof data === "object" && data !== null ? (data as ApiBody) : null;
  } catch {
    return null;
  }
}

// What the server refused: each named field gets its text; the rest goes near Send.
// `ids` are the expenses as they were when the claim was sent.
function refusal(s: State, body: ApiBody | null, ids: number[]): Partial<State> {
  const present = new Set(s.expenses.map((e) => e.id));
  const top = { name: "", account: "", reason: "" };
  const placed = new Map<number, Partial<Record<ExpenseKey, string>>>();
  const loose: string[] = [];
  let named = 0;

  const raw = body?.errors;
  const items: unknown[] = Array.isArray(raw) ? raw : [];
  for (const item of items) {
    const { field, expense, text } = (typeof item === "object" && item !== null ? item : {}) as {
      field?: unknown;
      expense?: unknown;
      text?: unknown;
    };
    const message = typeof text === "string" ? text.trim() : "";
    if (!message) continue;
    if (field === "name" || field === "account" || field === "reason") {
      top[field] = join(top[field], message);
      named++;
    } else if (isExpenseKey(field) && typeof expense === "number" && present.has(ids[expense])) {
      const id = ids[expense];
      const entry = placed.get(id) ?? {};
      entry[field] = join(entry[field] ?? "", message);
      placed.set(id, entry);
      named++;
    } else {
      loose.push(message);
    }
  }

  const errorText = typeof body?.error === "string" ? body.error.trim() : "";
  const sendError =
    named === 0 && loose.length === 0 ? errorText || "The claim could not be sent" : loose.join(" ");

  return {
    sending: false,
    nameError: top.name,
    accountError: top.account,
    reasonError: top.reason,
    sendError,
    expenses: s.expenses.map((e) => ({ ...e, errors: placed.get(e.id) ?? {} })),
  };
}

async function send(): Promise<void> {
  const s = claim.getState() as State;
  if (s.sending) return;
  const p = problems(s);

  // Every wrong field shows its message; the first one gets the focus.
  const targets: HTMLElement[] = [];
  if (p.name) targets.push(nameField.control);
  if (p.account) targets.push(accountField.control);
  for (const e of s.expenses) {
    const row = rows.get(e.id);
    const ep = p.expenses[e.id];
    if (!row) continue;
    if (ep.for) targets.push(row.what.control);
    if (ep.amount) targets.push(row.amount.control);
    if (ep.miles) targets.push(row.miles.control);
  }
  if (p.reason) targets.push(reasonField.control);

  if (targets.length > 0) {
    update((cur) => ({
      nameShown: cur.nameShown || p.name !== "",
      accountShown: cur.accountShown || p.account !== "",
      reasonShown: cur.reasonShown || p.reason !== "",
      expenses: cur.expenses.map((e) => {
        const ep = p.expenses[e.id];
        return {
          ...e,
          shown: {
            for: !!e.shown.for || ep.for !== "",
            amount: !!e.shown.amount || ep.amount !== "",
            miles: !!e.shown.miles || ep.miles !== "",
          },
        };
      }),
    }));
    targets[0].focus();
    return;
  }

  // Everything is right: send. The values are the trimmed texts, amounts in cents.
  const total = totalCents(s);
  const ids = s.expenses.map((e) => e.id);
  const payload = {
    name: s.name.trim(),
    account: s.account.trim(),
    expenses: s.expenses.map((e) =>
      e.kind === "Car"
        ? { kind: e.kind, for: e.what.trim(), miles: milesValue(e.miles) ?? 0 }
        : { kind: e.kind, for: e.what.trim(), amount: amountCents(e.amount) ?? 0 },
    ), // the ?? 0 never applies: every value was checked above
    ...(total > REASON_ABOVE ? { reason: s.reason.trim() } : {}),
  };

  // Old server messages go when the claim is sent again.
  update((cur) => ({
    sending: true,
    result: "",
    sendError: "",
    nameError: "",
    accountError: "",
    reasonError: "",
    expenses: cur.expenses.map((e) => ({ ...e, errors: {} })),
  }));

  let response: Response | undefined;
  let body: ApiBody | null = null;
  try {
    response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    body = await readBody(response);
  } catch {
    // No answer: the claim is not lost, and it can be sent again.
  }

  if (response?.ok) {
    const number = typeof body?.number === "string" ? body.number : "";
    claim.setState({
      reason: "",
      nameShown: false,
      accountShown: false,
      reasonShown: false,
      nameError: "",
      accountError: "",
      reasonError: "",
      expenses: [newExpense()],
      sending: false,
      result: number ? `Claim ${number} was sent` : "Claim was sent",
      sendError: "",
    });
    reasonInput.value = ""; // name and account stay; the rest starts again
    return;
  }

  update((cur) => refusal(cur, body, ids));
}

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------

nameInput.addEventListener("input", () => update(() => ({ name: nameInput.value, nameError: "" })));
nameInput.addEventListener("blur", () => update(() => ({ nameShown: true })));
accountInput.addEventListener("input", () =>
  update(() => ({ account: accountInput.value, accountError: "" })),
);
accountInput.addEventListener("blur", () => update(() => ({ accountShown: true })));
reasonInput.addEventListener("input", () =>
  update(() => ({ reason: reasonInput.value, reasonError: "" })),
);
reasonInput.addEventListener("blur", () => update(() => ({ reasonShown: true })));

addButton.addEventListener("click", () =>
  update((s) => ({ expenses: [...s.expenses, newExpense()] })),
);

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void send();
});

document.querySelector<HTMLDivElement>("#app")!.replaceChildren(make("h1", {}, "Expense claim"), form);
claim.subscribe(render);
