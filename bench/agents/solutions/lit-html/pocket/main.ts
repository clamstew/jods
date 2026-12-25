import { html, nothing, render } from "lit-html";

const KEY = "pocket-money-2";
const OLD_KEY = "pocket-money"; // The old page still uses it. It is only read here.

/** Amounts are in cents, and below 0 when money was spent. The newest entry is the last. */
type Entry = { id: string; what: string; amount: number };
type Child = { id: string; name: string; entries: Entry[] };

const newId = () => crypto.randomUUID().slice(0, 8);
const read = (key: string) => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};

function takeOver(): Child[] {
  const old = read(OLD_KEY);
  if (!old || typeof old !== "object" || Array.isArray(old)) return [];
  return Object.entries(old).map(([name, entries]) => ({
    id: newId(),
    name,
    entries: (Array.isArray(entries) ? entries : []).map(([what, amount]) => ({
      id: newId(),
      what: String(what),
      amount: Math.round(Number(amount) * 100) || 0,
    })),
  }));
}

const children: Child[] = read(KEY) ?? takeOver();
save(); // The ids of the children must stay the same from now on.

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(children));
  } catch {
    // Storage is full or blocked: the page goes on without saving.
  }
}

const balance = ({ entries }: Child) => entries.reduce((sum, { amount }) => sum + amount, 0);
const money = (cents: number, plus = "") => `${cents < 0 ? "-" : plus}$${(Math.abs(cents) / 100).toFixed(2)}`;

/** Goes back to the child. The form does not stay in the history of the browser. */
const leaveForm = (child: Child) => location.replace(`#/child/${child.id}`);

let wrong = false; // the form was saved with an empty field

function all() {
  const add = (event: SubmitEvent) => {
    event.preventDefault();
    const field = (event.target as HTMLFormElement).querySelector("input")!;
    const name = field.value.trim();
    if (!name || children.some((child) => child.name === name)) return;
    children.push({ id: newId(), name, entries: [] });
    field.value = "";
    save();
    draw();
  };
  return html`
    <h1>Pocket money</h1>
    <ul aria-label="Children">
      ${children.map((child) => html`<li><a href="#/child/${child.id}">${child.name}</a> ${money(balance(child))}</li>`)}
    </ul>
    <p>All together: ${money(children.reduce((sum, child) => sum + balance(child), 0))}</p>
    <form @submit=${add}>
      <label>New child <input /></label>
      <button>Add</button>
    </form>
  `;
}

const toAll = html`<p><a href="#/">All children</a></p>`;

function one(child: Child) {
  const remove = (entry: Entry) => {
    child.entries = child.entries.filter((other) => other !== entry);
    save();
    draw();
  };
  return html`
    ${toAll}
    <h1>${child.name}</h1>
    <p>Balance: ${money(balance(child))}</p>
    <a href="#/child/${child.id}/new">New entry</a>
    <ul aria-label="Entries">
      ${child.entries.toReversed().map(
        (entry) => html`<li>
          ${entry.what} ${money(entry.amount, "+")}
          <a href="#/child/${child.id}/entry/${entry.id}">Change</a>
          <button @click=${() => remove(entry)}>Remove</button>
        </li>`
      )}
    </ul>
  `;
}

function form(child: Child, entry?: Entry) {
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const data = new FormData(event.target as HTMLFormElement);
    const what = String(data.get("what")).trim();
    const cents = Math.round(Number(data.get("amount")) * 100);
    wrong = !what || !(cents > 0);
    if (wrong) return draw();
    const values = { what, amount: data.get("kind") === "spends" ? -cents : cents };
    if (entry) Object.assign(entry, values);
    else child.entries.push({ id: newId(), ...values });
    save();
    leaveForm(child);
  };
  const spends = Boolean(entry && entry.amount < 0);
  return html`
    ${toAll}
    <h1>${entry ? "Change an entry" : "New entry"} for ${child.name}</h1>
    <form @submit=${submit} novalidate>
      <label><input type="radio" name="kind" value="gets" ?checked=${!spends} /> Gets</label>
      <label><input type="radio" name="kind" value="spends" ?checked=${spends} /> Spends</label>
      <label>What for <input name="what" value=${entry?.what ?? ""} /></label>
      <label>Amount <input name="amount" value=${entry ? (Math.abs(entry.amount) / 100).toFixed(2) : ""} /></label>
      <button>Save</button>
      <button type="button" @click=${() => leaveForm(child)}>Cancel</button>
      ${wrong ? html`<p role="alert">Please fill in both fields</p>` : nothing}
    </form>
  `;
}

const missing = html`${toAll}<p>There is nothing here</p>`;

function view() {
  const [, first, childId, second, entryId, ...more] = location.hash.replace(/^#/, "").split("/");
  if (!first) return all();
  const child = children.find(({ id }) => id === childId);
  if (first !== "child" || !child || more.length) return missing;
  if (!second) return one(child);
  if (second === "new" && !entryId) return form(child);
  const entry = child.entries.find(({ id }) => id === entryId);
  return second === "entry" && entry ? form(child, entry) : missing;
}

const app = document.querySelector<HTMLElement>("#app")!;
const draw = () => render(view(), app);

addEventListener("hashchange", () => {
  wrong = false;
  render(nothing, app); // so that a form never keeps what was typed for another one
  draw();
});
draw();
