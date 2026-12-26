import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const WEEKS = ["July 5", "July 12", "July 19"] as const;
type Week = (typeof WEEKS)[number];

const ACTIVITIES = ["Painting", "Swimming", "Climbing", "Sailing"] as const;
type Activity = (typeof ACTIVITIES)[number];
const MIN_AGE: Record<Activity, number> = { Painting: 0, Swimming: 0, Climbing: 10, Sailing: 12 };

const TITLES = ["Child", "Camp", "Contact", "Check"];

const FIELDS = ["name", "age", "week", "activity", "canSwim", "email", "phone"] as const;
type Field = (typeof FIELDS)[number];

// The six names the server may use in its "field" answer.
const SERVER_FIELDS: readonly string[] = ["name", "age", "week", "activity", "email", "phone"];

const STEP_FIELDS: Field[][] = [
  ["name", "age"],
  ["week", "activity", "canSwim"],
  ["email", "phone"],
];

const FIELD_STEP: Record<Field, number> = {
  name: 0, age: 0, week: 1, activity: 1, canSwim: 1, email: 2, phone: 2,
};

const MESSAGES: Record<Field, string> = {
  name: "Please enter a name",
  age: "Please enter an age from 6 to 17",
  week: "Please choose a week",
  activity: "Please choose an activity",
  canSwim: "Sailing is only for children who can swim",
  email: "Please enter an email address",
  phone: "Please enter a phone number",
};

const GENERIC_ERROR = "Could not send. Please try again.";

function noErrors(): Record<Field, string> {
  return { name: "", age: "", week: "", activity: "", canSwim: "", email: "", phone: "" };
}

// Everything the parent types or chooses. Not saved: a reload starts again.
const form = store({
  step: 0,
  name: "",
  age: "",
  week: "" as Week | "",
  activity: "" as Activity | "",
  canSwim: false,
  email: "",
  contact: "email" as "email" | "phone",
  phone: "",
  // Messages from "Next" or "Send", shown at their field.
  errors: noErrors(),
  // Messages from the server, shown at their field until that field changes.
  serverErrors: noErrors(),
  sendError: "",
  sending: false,
  done: false,
  number: "",
});

function isActivity(value: string): value is Activity {
  return (ACTIVITIES as readonly string[]).includes(value);
}

function ageValue(): number | null {
  const text = form.age.trim();
  if (text === "") return null;
  const n = Number(text);
  return Number.isInteger(n) && n >= 6 && n <= 17 ? n : null;
}

// With no valid age yet, every activity is allowed; the age is checked on its own step.
function activityAllowed(activity: Activity, age: number | null): boolean {
  return age === null || age >= MIN_AGE[activity];
}

function digitCount(text: string): number {
  return (text.match(/\d/g) ?? []).length;
}

// "" when the field is right, otherwise its message.
function validateField(field: Field): string {
  switch (field) {
    case "name":
      return form.name.trim() ? "" : MESSAGES.name;
    case "age":
      return ageValue() === null ? MESSAGES.age : "";
    case "week":
      return form.week ? "" : MESSAGES.week;
    case "activity":
      return form.activity && activityAllowed(form.activity, ageValue()) ? "" : MESSAGES.activity;
    case "canSwim":
      return form.activity === "Sailing" && !form.canSwim ? MESSAGES.canSwim : "";
    case "email":
      return /^.+@.+$/.test(form.email.trim()) ? "" : MESSAGES.email;
    case "phone":
      return form.contact === "phone" && digitCount(form.phone) < 7 ? MESSAGES.phone : "";
  }
}

// A message goes away as soon as its field is right. The others stay.
function refreshErrors() {
  for (const field of FIELDS) {
    if (form.errors[field]) form.errors[field] = validateField(field);
  }
}

// A field changed: its server message goes, and the shown messages are checked again.
function touch(...fields: Field[]) {
  for (const field of fields) form.serverErrors[field] = "";
  refreshErrors();
}

function errorOf(field: Field): string {
  return form.errors[field] || form.serverErrors[field];
}

function setName(value: string) {
  form.name = value;
  touch("name");
}

function setAge(value: string) {
  form.age = value;
  const age = ageValue();
  if (age !== null && form.activity && !activityAllowed(form.activity, age)) form.activity = "";
  touch("age", "activity");
}

function setWeek(week: Week) {
  form.week = week;
  touch("week");
}

function setActivity(value: string) {
  if (value === "") {
    form.activity = "";
  } else if (isActivity(value) && activityAllowed(value, ageValue())) {
    form.activity = value;
  }
  touch("activity");
}

function setCanSwim(value: boolean) {
  form.canSwim = value;
  touch("canSwim");
}

function setEmail(value: string) {
  form.email = value;
  touch("email");
}

function setContact(value: "email" | "phone") {
  form.contact = value;
  touch("phone");
}

function setPhone(value: string) {
  form.phone = value;
  touch("phone");
}

function focusField(field: Field) {
  // After the render, which runs right after the handler.
  setTimeout(() => document.querySelector<HTMLElement>(`[data-focus="${field}"]`)?.focus(), 0);
}

function goTo(step: number) {
  form.step = step;
  if (step < 3) focusField(STEP_FIELDS[step][0]);
}

function next() {
  if (form.step > 2) return;
  let first: Field | null = null;
  for (const field of STEP_FIELDS[form.step]) {
    form.errors[field] = validateField(field);
    if (form.errors[field] && first === null) first = field;
  }
  if (first !== null) {
    focusField(first);
    return;
  }
  goTo(form.step + 1);
}

function back() {
  if (form.step > 0) goTo(form.step - 1);
}

async function send() {
  if (form.sending) return;
  form.sendError = "";

  // Check every field again: the Check step's "Change" buttons do not check anything.
  let firstStep = -1;
  let firstField: Field | null = null;
  for (let step = 0; step < 3; step++) {
    for (const field of STEP_FIELDS[step]) {
      form.errors[field] = validateField(field);
      if (form.errors[field] && firstStep < 0) {
        firstStep = step;
        firstField = field;
      }
    }
  }
  if (firstField !== null) {
    form.step = firstStep;
    focusField(firstField);
    return;
  }

  const age = ageValue();
  if (age === null) return;
  const body = {
    name: form.name.trim(),
    age,
    week: form.week,
    activity: form.activity,
    email: form.email.trim(),
    ...(form.contact === "phone" ? { phone: form.phone.trim() } : {}),
  };

  form.sending = true;
  try {
    const response = await fetch("/api/signups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const parsed: unknown = await response.json().catch(() => null);
    const data: Record<string, unknown> =
      typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};

    if (response.ok) {
      form.number = String(data.number ?? "");
      form.done = true;
    } else {
      const error = data.error;
      const text = typeof error === "string" && error.trim() !== "" ? error : GENERIC_ERROR;
      const field = data.field;
      if (typeof field === "string" && SERVER_FIELDS.includes(field)) {
        const serverField = field as Field;
        form.serverErrors[serverField] = text;
        form.step = FIELD_STEP[serverField];
        focusField(serverField);
      } else {
        form.sendError = text;
      }
    }
  } catch {
    form.sendError = GENERIC_ERROR;
  } finally {
    form.sending = false;
  }
}

function anotherChild() {
  form.name = "";
  form.age = "";
  form.week = "";
  form.activity = "";
  form.canSwim = false;
  for (const field of FIELDS) {
    form.errors[field] = "";
    form.serverErrors[field] = "";
  }
  form.sendError = "";
  form.number = "";
  form.done = false;
  form.step = 0;
  focusField("name");
}

function onSubmit(event: Event) {
  // Enter in a text field does what "Next" does; on the last step it sends.
  event.preventDefault();
  if (form.step < 3) next();
  else void send();
}

function message(field: Field) {
  const text = errorOf(field);
  return text ? html`<p class="error">${text}</p>` : null;
}

function childStep() {
  return html`
    <label>Name <input data-focus="name" .value=${form.name} aria-invalid=${errorOf("name") ? "true" : null} @input=${e => setName(e.target.value)} /></label>
    ${message("name")}
    <label>Age <input data-focus="age" type="number" .value=${form.age} aria-invalid=${errorOf("age") ? "true" : null} @input=${e => setAge(e.target.value)} /></label>
    ${message("age")}
  `;
}

function campStep() {
  return html`
    ${WEEKS.map(week => html`<label key=${week}><input type="radio" name="week" data-focus="week" value=${week} .checked=${form.week === week} @change=${() => setWeek(week)} /> ${week}</label>`)}
    ${message("week")}
    <label for="activity">Activity</label>
    <select id="activity" data-focus="activity" aria-invalid=${errorOf("activity") ? "true" : null} @change=${e => setActivity(e.target.value)}>
      <option value="" .selected=${form.activity === ""}>Choose an activity</option>
      ${ACTIVITIES.map(a => html`<option key=${a} value=${a} .selected=${form.activity === a} ?disabled=${!activityAllowed(a, ageValue())}>${a}</option>`)}
    </select>
    ${message("activity")}
    ${form.activity === "Sailing"
      ? html`<label><input type="checkbox" data-focus="canSwim" .checked=${form.canSwim} aria-invalid=${errorOf("canSwim") ? "true" : null} @change=${e => setCanSwim(e.target.checked)} /> Can swim 200 metres</label>${message("canSwim")}`
      : null}
  `;
}

function contactStep() {
  return html`
    <label>Email address <input data-focus="email" .value=${form.email} aria-invalid=${errorOf("email") ? "true" : null} @input=${e => setEmail(e.target.value)} /></label>
    ${message("email")}
    <label><input type="radio" name="contact" .checked=${form.contact === "email"} @change=${() => setContact("email")} /> By email</label>
    <label><input type="radio" name="contact" .checked=${form.contact === "phone"} @change=${() => setContact("phone")} /> By phone</label>
    ${form.contact === "phone"
      ? html`<label>Phone number <input data-focus="phone" type="tel" .value=${form.phone} aria-invalid=${errorOf("phone") ? "true" : null} @input=${e => setPhone(e.target.value)} /></label>${message("phone")}`
      : null}
  `;
}

function checkStep() {
  return html`
    <ul>
      <li>Name: ${form.name.trim()}</li>
      <li>Age: ${form.age.trim()}</li>
      <li>Week: ${form.week}</li>
      <li>Activity: ${form.activity}</li>
      <li>Email address: ${form.email.trim()}</li>
      ${form.contact === "phone" ? html`<li>Phone number: ${form.phone.trim()}</li>` : null}
    </ul>
    <button type="button" @click=${() => goTo(0)}>Change child</button>
    <button type="button" @click=${() => goTo(1)}>Change camp</button>
    <button type="button" @click=${() => goTo(2)}>Change contact</button>
  `;
}

function stepBody() {
  if (form.step === 0) return childStep();
  if (form.step === 1) return campStep();
  if (form.step === 2) return contactStep();
  return checkStep();
}

class CampSignup extends JodsElement {
  render() {
    if (form.done) {
      return html`
        <p>Signed up. Your number is ${form.number}.</p>
        <button type="button" @click=${anotherChild}>Sign up another child</button>
      `;
    }
    return html`
      <form novalidate @submit=${onSubmit}>
        <p>Step ${form.step + 1} of 4</p>
        <h2>${TITLES[form.step]}</h2>
        ${stepBody()}
        <div>
          ${form.step > 0 ? html`<button type="button" @click=${back}>Back</button>` : null}
          ${form.step < 3
            ? html`<button type="submit">Next</button>`
            : html`<button type="submit" ?disabled=${form.sending}>Send</button>`}
        </div>
        ${form.sendError ? html`<p class="error">${form.sendError}</p>` : null}
      </form>
    `;
  }
}
CampSignup.define("camp-signup");

document.querySelector("#app")!.append(document.createElement("camp-signup"));
