import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type Field = "name" | "age" | "week" | "activity" | "email" | "phone";
// canSwim is the checkbox; it has no server field name.
type Checked = Field | "canSwim";

const FIELD_NAMES: Field[] = ["name", "age", "week", "activity", "email", "phone"];
const WEEKS = ["July 5", "July 12", "July 19"];
const ACTIVITIES = ["Painting", "Swimming", "Climbing", "Sailing"];
const STEP_TITLES = ["Child", "Camp", "Contact", "Check"];
const GENERIC_ERROR = "Could not send. Please try again.";

const STEP_OF: Record<Checked, number> = {
  name: 1,
  age: 1,
  week: 2,
  activity: 2,
  canSwim: 2,
  email: 3,
  phone: 3,
};
const ELEMENT_ID: Record<Checked, string> = {
  name: "name",
  age: "age",
  week: "week-1",
  activity: "activity",
  canSwim: "can-swim",
  email: "email",
  phone: "phone",
};
const FIELDS_OF_STEP: Record<number, Checked[]> = {
  1: ["name", "age"],
  2: ["week", "activity", "canSwim"],
  3: ["email", "phone"],
};

// What the parent types or chooses. Kept here, so it stays when the parent goes back.
const form = store({
  step: 1,
  done: false,
  number: "",
  name: "",
  age: "",
  week: "",
  activity: "",
  canSwim: false,
  contact: "email" as "email" | "phone",
  email: "",
  phone: "",
  // tried[step] is true after the first "Next" (or "Send") on that step.
  tried: [false, false, false, false],
  sending: false,
  sendError: "",
  // A message from the server for one field. It stays until that field's value changes.
  serverField: "" as "" | Field,
  serverValue: "",
  serverText: "",
});

function isField(value: unknown): value is Field {
  return typeof value === "string" && (FIELD_NAMES as string[]).includes(value);
}

function fieldValue(field: Field): string {
  switch (field) {
    case "name":
      return form.name;
    case "age":
      return form.age;
    case "week":
      return form.week;
    case "activity":
      return form.activity;
    case "email":
      return form.email;
    case "phone":
      return form.phone;
  }
}

// The age as a number, or null when it is not a whole number from 6 to 17.
function ageValue(): number | null {
  const text = form.age.trim();
  if (!/^\d+$/.test(text)) return null;
  const n = Number(text);
  return n >= 6 && n <= 17 ? n : null;
}

function activityAllowed(activity: string, age: number | null): boolean {
  if (activity === "Painting" || activity === "Swimming") return true;
  if (activity === "Climbing") return age !== null && age >= 10;
  if (activity === "Sailing") return age !== null && age >= 12;
  return false;
}

// Clears the activity when the child's age no longer allows it.
function fixActivity() {
  if (form.activity !== "" && !activityAllowed(form.activity, ageValue())) {
    form.activity = "";
  }
}

// The client-side message for a field, or "" when the field is right.
function clientError(field: Checked): string {
  switch (field) {
    case "name":
      return form.name.trim() !== "" ? "" : "Please enter a name";
    case "age":
      return ageValue() !== null ? "" : "Please enter an age from 6 to 17";
    case "week":
      return form.week !== "" ? "" : "Please choose a week";
    case "activity":
      return activityAllowed(form.activity, ageValue()) ? "" : "Please choose an activity";
    case "canSwim":
      return form.activity === "Sailing" && !form.canSwim
        ? "Sailing is only for children who can swim"
        : "";
    case "email":
      return /^[^@]+@[^@]+$/.test(form.email.trim()) ? "" : "Please enter an email address";
    case "phone": {
      if (form.contact !== "phone") return "";
      const digits = (form.phone.match(/\d/g) ?? []).length;
      return digits >= 7 ? "" : "Please enter a phone number";
    }
  }
}

// The text shown at a field: the server's message while its value is unchanged,
// otherwise the client's message once the parent has pressed Next on that step.
function messageFor(field: Checked): string {
  if (field !== "canSwim" && form.serverField === field && fieldValue(field) === form.serverValue) {
    return form.serverText;
  }
  return form.tried[STEP_OF[field]] ? clientError(field) : "";
}

function msg(field: Checked) {
  const text = messageFor(field);
  return text ? html`<p class="error">${text}</p>` : null;
}

// Puts the focus on a field after the page has been drawn again.
function focusField(field: Checked) {
  setTimeout(() => document.getElementById(ELEMENT_ID[field])?.focus(), 0);
}

function next() {
  const step = form.step;
  form.tried[step] = true;
  const wrong = FIELDS_OF_STEP[step].filter((field) => clientError(field) !== "");
  if (wrong.length > 0) {
    focusField(wrong[0]);
    return;
  }
  if (step === 1) fixActivity();
  form.step = step + 1;
}

function back() {
  if (form.step > 1) form.step = form.step - 1;
}

function onSubmit() {
  if (form.done) return;
  if (form.step === 4) send();
  else next();
}

function failed(text: string, field: Field | null) {
  if (field !== null) {
    form.serverField = field;
    form.serverValue = fieldValue(field);
    form.serverText = text;
    form.sendError = "";
    form.step = STEP_OF[field];
  } else {
    form.serverField = "";
    form.sendError = text;
  }
}

async function send() {
  if (form.sending) return;
  // Check the first three steps again, in case the parent went back and changed something.
  for (const step of [1, 2, 3]) {
    const wrong = FIELDS_OF_STEP[step].filter((field) => clientError(field) !== "");
    if (wrong.length > 0) {
      form.tried[step] = true;
      form.step = step;
      focusField(wrong[0]);
      return;
    }
  }

  form.sendError = "";
  form.sending = true;
  const body: Record<string, unknown> = {
    name: form.name.trim(),
    age: ageValue(),
    week: form.week,
    activity: form.activity,
    email: form.email.trim(),
  };
  if (form.contact === "phone") body.phone = form.phone.trim();

  try {
    const response = await fetch("/api/signups", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data: Record<string, unknown> = await response.json().catch(() => ({}));
    if (response.ok) {
      form.number = String(data.number ?? "");
      form.done = true;
    } else {
      const text =
        typeof data.error === "string" && data.error !== "" ? data.error : GENERIC_ERROR;
      const field = isField(data.field) ? data.field : null;
      // A phone field error is only shown when the phone is the way to be reached.
      const usable = field !== null && (field !== "phone" || form.contact === "phone");
      failed(text, usable ? field : null);
    }
  } catch {
    failed(GENERIC_ERROR, null);
  } finally {
    form.sending = false;
  }
}

function signUpAnother() {
  form.done = false;
  form.number = "";
  form.step = 1;
  form.name = "";
  form.age = "";
  form.week = "";
  form.activity = "";
  form.canSwim = false;
  form.tried = [false, false, false, false];
  form.serverField = "";
  form.serverValue = "";
  form.serverText = "";
  form.sendError = "";
  // The contact stays filled in.
}

function backAndNext() {
  return html`<button type="button" @click=${back}>Back</button>
    <button>Next</button>`;
}

function childStep() {
  return html`
    <label for="name">Name</label>
    <input id="name" .value=${form.name} @input=${(e) => (form.name = e.target.value)} />
    ${msg("name")}
    <label for="age">Age</label>
    <input
      id="age"
      type="number"
      .value=${form.age}
      @input=${(e) => (form.age = e.target.value)}
      @change=${fixActivity}
    />
    ${msg("age")}
    <div><button>Next</button></div>
  `;
}

function campStep() {
  const age = ageValue();
  return html`
    ${WEEKS.map(
      (week, i) => html`<label key=${week}>
        <input
          type="radio"
          name="week"
          id=${"week-" + (i + 1)}
          .checked=${form.week === week}
          @change=${() => (form.week = week)}
        />
        ${week}
      </label>`,
    )}
    ${msg("week")}
    <label for="activity">Activity</label>
    <select id="activity" @change=${(e) => (form.activity = e.target.value)}>
      <option value="" .selected=${form.activity === ""}>Choose an activity</option>
      ${ACTIVITIES.map(
        (activity) => html`<option
          key=${activity}
          value=${activity}
          ?disabled=${!activityAllowed(activity, age)}
          .selected=${form.activity === activity}
        >${activity}</option>`,
      )}
    </select>
    ${msg("activity")}
    ${form.activity === "Sailing"
      ? html`<label>
            <input
              id="can-swim"
              type="checkbox"
              .checked=${form.canSwim}
              @change=${(e) => (form.canSwim = e.target.checked)}
            />
            Can swim 200 metres
          </label>
          ${msg("canSwim")}`
      : null}
    ${backAndNext()}
  `;
}

function contactStep() {
  return html`
    <label for="email">Email address</label>
    <input
      id="email"
      autocomplete="email"
      .value=${form.email}
      @input=${(e) => (form.email = e.target.value)}
    />
    ${msg("email")}
    <label>
      <input
        type="radio"
        name="contact"
        .checked=${form.contact === "email"}
        @change=${() => (form.contact = "email")}
      />
      By email
    </label>
    <label>
      <input
        type="radio"
        name="contact"
        .checked=${form.contact === "phone"}
        @change=${() => (form.contact = "phone")}
      />
      By phone
    </label>
    ${form.contact === "phone"
      ? html`<label for="phone">Phone number</label>
          <input id="phone" .value=${form.phone} @input=${(e) => (form.phone = e.target.value)} />
          ${msg("phone")}`
      : null}
    ${backAndNext()}
  `;
}

function checkStep() {
  return html`
    <ul>
      <li>Name: ${form.name.trim()}</li>
      <li>Age: ${ageValue() ?? ""}</li>
      <li>Week: ${form.week}</li>
      <li>Activity: ${form.activity}</li>
      <li>Email address: ${form.email.trim()}</li>
      ${form.contact === "phone" ? html`<li>Phone number: ${form.phone.trim()}</li>` : null}
    </ul>
    <button type="button" @click=${() => (form.step = 1)}>Change child</button>
    <button type="button" @click=${() => (form.step = 2)}>Change camp</button>
    <button type="button" @click=${() => (form.step = 3)}>Change contact</button>
    <button type="button" @click=${back}>Back</button>
    <button ?disabled=${form.sending}>Send</button>
    ${form.sendError ? html`<p class="error">${form.sendError}</p>` : null}
  `;
}

class CampSignup extends JodsElement {
  render() {
    if (form.done) {
      return html`
        <h1>Summer camp sign-up</h1>
        <p>Signed up. Your number is <strong>${form.number}</strong></p>
        <button type="button" @click=${signUpAnother}>Sign up another child</button>
      `;
    }
    const step = form.step;
    return html`
      <h1>Summer camp sign-up</h1>
      <p>${`Step ${step} of 4`}</p>
      <h2>${STEP_TITLES[step - 1]}</h2>
      <form novalidate @submit=${onSubmit}>
        ${step === 1 ? childStep() : null}
        ${step === 2 ? campStep() : null}
        ${step === 3 ? contactStep() : null}
        ${step === 4 ? checkStep() : null}
      </form>
    `;
  }
}
CampSignup.define("camp-signup");

document.querySelector("#app")!.append(document.createElement("camp-signup"));
