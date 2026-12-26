import { bind, html, mount, store } from "jods/web";

type Key = "name" | "age" | "week" | "activity" | "canSwim" | "email" | "phone";

const weeks = ["July 5", "July 12", "July 19"];
const activities = ["Painting", "Swimming", "Climbing", "Sailing"];
const minAge: Record<string, number> = { Painting: 0, Swimming: 0, Climbing: 10, Sailing: 12 };
const KEYS = ["name", "age", "week", "activity", "canSwim", "email", "phone"] as Key[];
const stepOf: Record<Key, number> = {
  name: 1, age: 1, week: 2, activity: 2, canSwim: 2, email: 3, phone: 3,
};
const stepKeys: Record<number, Key[]> = {
  1: ["name", "age"],
  2: ["week", "activity", "canSwim"],
  3: ["email", "phone"],
};
const fieldId: Record<Key, string> = {
  name: "name", age: "age", week: "week-0", activity: "activity",
  canSwim: "can-swim", email: "email", phone: "phone",
};

const signup = store({
  step: 1,
  done: false,
  number: "",
  name: "",
  age: null as number | null,
  week: "",
  activity: "",
  canSwim: false,
  contact: "email" as "email" | "phone",
  email: "",
  phone: "",
  // Messages that may show: set by a failed "Next" or "Send" (not by a single keystroke).
  shown: {} as Record<string, boolean>,
  // Texts from the server for one field; they stay until the field is changed.
  server: {} as Record<string, string>,
  problem: "",
  sending: false,
});

function isAge(age: number | null): boolean {
  return age !== null && Number.isInteger(age) && age >= 6 && age <= 17;
}

function allowed(activity: string, age: number | null): boolean {
  const min = minAge[activity];
  return min !== undefined && min <= (age ?? 0);
}

function validEmail(text: string): boolean {
  const e = text.trim();
  const at = e.indexOf("@");
  return at > 0 && at < e.length - 1;
}

function digitCount(text: string): number {
  return text.replace(/\D/g, "").length;
}

// The message for a field right now, or null when it is right.
function fieldError(k: Key): string | null {
  switch (k) {
    case "name":
      return signup.name.trim() ? null : "Please enter a name";
    case "age":
      return isAge(signup.age) ? null : "Please enter an age from 6 to 17";
    case "week":
      return signup.week ? null : "Please choose a week";
    case "activity":
      return allowed(signup.activity, signup.age) ? null : "Please choose an activity";
    case "canSwim":
      return signup.activity === "Sailing" && !signup.canSwim
        ? "Sailing is only for children who can swim"
        : null;
    case "email":
      return validEmail(signup.email) ? null : "Please enter an email address";
    case "phone":
      return signup.contact !== "phone" || digitCount(signup.phone) >= 7
        ? null
        : "Please enter a phone number";
  }
}

function message(k: Key): string | null {
  return signup.server[k] || (signup.shown[k] ? fieldError(k) : null);
}

function clearServer(k: Key) {
  signup.server[k] = "";
}

function showWrong(keys: Key[]) {
  for (const k of keys) signup.shown[k] = true;
}

function wrongIn(step: number): Key[] {
  return stepKeys[step].filter((k) => fieldError(k) !== null);
}

function focusField(k: Key) {
  setTimeout(() => document.getElementById(fieldId[k])?.focus(), 0);
}

function next() {
  const bad = wrongIn(signup.step);
  if (bad.length > 0) {
    showWrong(bad);
    focusField(bad[0]);
    return;
  }
  signup.step += 1;
}

function back() {
  signup.step -= 1;
}

function ageChanged() {
  clearServer("age");
  // Keep the activity only if it is possible for the new age.
  if (typeof signup.age === "number" && signup.activity && !allowed(signup.activity, signup.age)) {
    signup.activity = "";
  }
}

async function send() {
  if (signup.sending) return;
  for (const s of [1, 2, 3]) {
    const bad = wrongIn(s);
    if (bad.length > 0) {
      signup.step = s;
      showWrong(bad);
      focusField(bad[0]);
      return;
    }
  }

  signup.sending = true;
  signup.problem = "";
  const body: Record<string, unknown> = {
    name: signup.name.trim(),
    age: signup.age,
    week: signup.week,
    activity: signup.activity,
    email: signup.email.trim(),
  };
  if (signup.contact === "phone") body.phone = signup.phone.trim();

  let answer: Response | null = null;
  let data: any = null;
  try {
    answer = await fetch("/api/signups", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    data = await answer.json().catch(() => null);
  } catch {
    answer = null;
  }
  signup.sending = false;

  if (answer?.ok) {
    signup.number = typeof data?.number === "string" ? data.number : "";
    signup.done = true;
    return;
  }

  const error =
    typeof data?.error === "string" && data.error ? data.error : "Could not send. Please try again.";
  const field = typeof data?.field === "string" ? data.field : "";
  if (KEYS.includes(field as Key)) {
    const k = field as Key;
    signup.server[k] = error;
    signup.step = stepOf[k];
    focusField(k);
  } else {
    signup.problem = error;
  }
}

function onSubmit() {
  if (signup.step < 4) next();
  else void send();
}

function anotherChild() {
  signup.done = false;
  signup.number = "";
  signup.step = 1;
  signup.name = "";
  signup.age = null;
  signup.week = "";
  signup.activity = "";
  signup.canSwim = false;
  signup.shown = {};
  signup.server = {};
  signup.problem = "";
}

function fieldMessage(k: Key) {
  const text = message(k);
  return text ? html`<p class="error">${text}</p>` : null;
}

function childStep() {
  return html`
    <label for="name">Name</label>
    <input id="name" value=${bind(signup, "name")} @input=${() => clearServer("name")} />
    ${fieldMessage("name")}
    <label for="age">Age</label>
    <input id="age" type="number" value=${bind(signup, "age")} @input=${ageChanged} />
    ${fieldMessage("age")}
  `;
}

function campStep() {
  return html`
    ${weeks.map((w, i) => html`<label><input type="radio" name="week" id=${"week-" + i} .checked=${signup.week === w} @change=${() => {
      signup.week = w;
      clearServer("week");
    }} /> ${w}</label><br />`)}
    ${fieldMessage("week")}
    <label for="activity">Activity</label>
    <select id="activity" value=${bind(signup, "activity")} @change=${() => clearServer("activity")}>
      <option value="">Choose one</option>
      ${activities.map((a) => html`<option value=${a} ?disabled=${!allowed(a, signup.age)}>${a}</option>`)}
    </select>
    ${fieldMessage("activity")}
    ${signup.activity === "Sailing"
      ? html`<label><input type="checkbox" id="can-swim" checked=${bind(signup, "canSwim")} @change=${() => clearServer("canSwim")} /> Can swim 200 metres</label>`
      : null}
    ${fieldMessage("canSwim")}
  `;
}

function contactStep() {
  return html`
    <label><input type="radio" name="contact" .checked=${signup.contact === "email"} @change=${() => {
      signup.contact = "email";
    }} /> By email</label>
    <label><input type="radio" name="contact" .checked=${signup.contact === "phone"} @change=${() => {
      signup.contact = "phone";
    }} /> By phone</label>
    <label for="email">Email address</label>
    <input id="email" value=${bind(signup, "email")} @input=${() => clearServer("email")} />
    ${fieldMessage("email")}
    ${signup.contact === "phone"
      ? html`<label for="phone">Phone number</label>
          <input id="phone" value=${bind(signup, "phone")} @input=${() => clearServer("phone")} />
          ${fieldMessage("phone")}`
      : null}
  `;
}

function checkStep() {
  return html`
    <p>Name: ${signup.name.trim()}</p>
    <p>Age: ${signup.age}</p>
    <p>Week: ${signup.week}</p>
    <p>Activity: ${signup.activity}</p>
    <p>Email address: ${signup.email.trim()}</p>
    ${signup.contact === "phone" ? html`<p>Phone number: ${signup.phone.trim()}</p>` : null}
    <button type="button" @click=${() => { signup.step = 1; }}>Change child</button>
    <button type="button" @click=${() => { signup.step = 2; }}>Change camp</button>
    <button type="button" @click=${() => { signup.step = 3; }}>Change contact</button>
    <button ?disabled=${signup.sending}>Send</button>
    ${signup.problem ? html`<p class="error">${signup.problem}</p>` : null}
  `;
}

mount("#app", () => {
  if (signup.done) {
    return html`
      <h1>Summer camp sign-up</h1>
      <p>Thank you. Your number is ${signup.number}.</p>
      <button type="button" @click=${anotherChild}>Sign up another child</button>
    `;
  }
  const s = signup.step;
  return html`
    <h1>Summer camp sign-up</h1>
    <form novalidate @submit=${onSubmit}>
      <p>Step ${s} of 4</p>
      ${s === 1 ? childStep() : s === 2 ? campStep() : s === 3 ? contactStep() : checkStep()}
      ${s < 4
        ? html`${s > 1 ? html`<button type="button" @click=${back}>Back</button>` : null}
            <button>Next</button>`
        : null}
    </form>
  `;
});
