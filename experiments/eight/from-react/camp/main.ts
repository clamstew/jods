import { computed, define, flush, html, store } from "jods/web";

type Field = "name" | "age" | "week" | "activity" | "canSwim" | "email" | "phone";
type Messages = Partial<Record<Field, string>>;

const weeks = ["July 5", "July 12", "July 19"];
const activities = [
  { name: "Painting", from: 0 },
  { name: "Swimming", from: 0 },
  { name: "Climbing", from: 10 },
  { name: "Sailing", from: 12 },
];
const noChild = { name: "", age: "", week: "", activity: "", canSwim: false };

const answers = store({ ...noChild, email: "", by: "email" as "email" | "phone", phone: "" });

const page = store({
  step: 0,
  tried: false, // to leave this step, with something wrong in it
  refused: {} as Messages, // by the server
  messages: computed((): Messages => ({ ...(page.tried && checks[page.step]()), ...page.refused })),
  sending: false,
  failure: "",
  number: "",
});

/** What is wrong in each step. */
const checks: (() => Messages)[] = [
  () => ({
    name: answers.name.trim() ? "" : "Please enter a name",
    age:
      /^\d+$/.test(answers.age) && Number(answers.age) >= 6 && Number(answers.age) <= 17
        ? ""
        : "Please enter an age from 6 to 17",
  }),
  () => ({
    week: answers.week ? "" : "Please choose a week",
    activity: answers.activity ? "" : "Please choose an activity",
    canSwim: answers.activity === "Sailing" && !answers.canSwim ? "Sailing is only for children who can swim" : "",
  }),
  () => ({
    email: /.@./.test(answers.email.trim()) ? "" : "Please enter an email address",
    phone: answers.by === "phone" && answers.phone.replace(/\D/g, "").length < 7 ? "Please enter a phone number" : "",
  }),
];
const stepOf: Record<string, number> = { name: 0, age: 0, week: 1, activity: 1, email: 2, phone: 2 };

const possibleActivities = () =>
  activities.filter(({ from }) => Number(answers.age) >= from).map(({ name }) => name);

/** What the server gets. JSON leaves out a phone that is undefined. */
const signup = () => ({
  name: answers.name.trim(),
  age: Number(answers.age),
  week: answers.week,
  activity: answers.activity,
  email: answers.email.trim(),
  phone: answers.by === "phone" ? answers.phone.trim() : undefined,
});

function go(step: number) {
  page.step = step;
  page.tried = false;
  page.failure = "";
}

function submit(event: Event) {
  event.preventDefault();
  if (page.step === 3) {
    if (!page.sending) void send();
    return;
  }
  if (Object.values(checks[page.step]()).some(Boolean)) {
    page.tried = true;
    flush(); // the messages are in the page now
    (event.currentTarget as HTMLElement).querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
    return;
  }
  // The age can be another one now
  if (!possibleActivities().includes(answers.activity)) {
    answers.activity = "";
    answers.canSwim = false;
  }
  page.refused = {};
  go(page.step + 1);
}

async function send() {
  page.sending = true;
  page.failure = "";
  try {
    const response = await fetch("/api/signups", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(signup()),
    });
    const body = await response.json().catch(() => null);
    if (response.ok) page.number = body.number;
    else if (body?.field in stepOf) {
      go(stepOf[body.field]);
      page.refused = { [body.field]: body.error };
    } else page.failure = body?.error ?? "Could not send. Please try again.";
  } catch {
    page.failure = "Could not send. Please try again.";
  } finally {
    page.sending = false;
  }
}

function signUpAnother() {
  Object.assign(answers, noChild);
  page.number = "";
  go(0);
}

// No spaces between inputs, labels and buttons in a line: they would be seen.

const message = (field: Field) => page.messages[field] && html`<strong> ${page.messages[field]}</strong>`;

const textField = (field: "name" | "age" | "email" | "phone", label: string, type = "text") => html`
  <p>
    <label>${label} <input
      type=${type}
      aria-invalid=${!!page.messages[field]}
      .value=${answers[field]}
      @input=${e => {
        answers[field] = e.target.value;
        delete page.refused[field];
      }}
    ></label>${message(field)}
  </p>`;

const child = () => html`
  <h2>Child</h2>
  ${textField("name", "Name")}
  ${textField("age", "Age", "number")}`;

const camp = () => html`
  <h2>Camp</h2>
  <p>
    ${weeks.map(week => html`<label><input
      type="radio"
      name="week"
      aria-invalid=${!!page.messages.week}
      .checked=${answers.week === week}
      @change=${() => {
        answers.week = week;
        delete page.refused.week;
      }}
    >${week}</label>`)}${message("week")}
  </p>
  <p>
    <label>Activity <select
      aria-invalid=${!!page.messages.activity}
      .value=${answers.activity}
      @change=${e => {
        answers.activity = e.target.value;
        answers.canSwim = false;
        delete page.refused.activity;
      }}
    >
      <option></option>
      ${possibleActivities().map(name => html`<option>${name}</option>`)}
    </select></label>${message("activity")}
  </p>
  ${answers.activity === "Sailing" && html`
    <p>
      <label><input
        type="checkbox"
        aria-invalid=${!!page.messages.canSwim}
        .checked=${answers.canSwim}
        @change=${e => answers.canSwim = e.target.checked}
      >Can swim 200 metres</label>${message("canSwim")}
    </p>`}`;

const contact = () => html`
  <h2>Contact</h2>
  ${textField("email", "Email address")}
  <p>
    ${(["email", "phone"] as const).map(by => html`<label><input
      type="radio"
      name="by"
      .checked=${answers.by === by}
      @change=${() => answers.by = by}
    >By ${by}</label>`)}
  </p>
  ${answers.by === "phone" && textField("phone", "Phone number")}`;

const row = (name: string, value: string | number) => html`<div><dt>${name}:</dt><dd>${value}</dd></div>`;

const check = () => {
  const { name, age, week, activity, email, phone } = signup();
  return html`
    <h2>Check</h2>
    <dl>
      ${row("Name", name)}
      ${row("Age", age)}
      ${row("Week", week)}
      ${row("Activity", activity)}
      ${row("Email address", email)}
      ${phone && row("Phone number", phone)}
    </dl>
    ${["child", "camp", "contact"].map((name, step) =>
      html`<button type="button" @click=${() => go(step)}>Change ${name}</button>`)}
    ${page.failure && html`<p role="alert">${page.failure}</p>`}`;
};

const steps = [child, camp, contact, check];

define("camp-signup", () => page.number
  ? html`
    <main>
      <p>Thank you! Your number is ${page.number}.</p>
      <button @click=${signUpAnother}>Sign up another child</button>
    </main>`
  : html`
    <form novalidate @submit=${submit}>
      <p>Step ${page.step + 1} of 4</p>
      ${steps[page.step]()}
      <p>
        ${page.step > 0 && html`<button type="button" @click=${() => go(page.step - 1)}>Back</button>`}<button
          ?disabled=${page.sending}
        >${page.step === 3 ? "Send" : "Next"}</button>
      </p>
    </form>`);

document.querySelector("#app")!.append(document.createElement("camp-signup"));
