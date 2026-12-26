import { html, mount, store } from "jods/web";
import { form, FormError } from "jods/form";

const WEEKS = ["July 5", "July 12", "July 19"];
const ACTIVITIES = ["Painting", "Swimming", "Climbing", "Sailing"];
const MIN_AGE = new Map<string, number>([
  ["Painting", 6],
  ["Swimming", 6],
  ["Climbing", 10],
  ["Sailing", 12],
]);
const FALLBACK = "Could not send. Please try again.";

const ui = store({ step: 1, done: false, number: "" });
const child = store({ name: "", age: null as number | null });
const camp = store({ week: "", activity: "", canSwim: false });
const contact = store({ email: "", how: "email" as "email" | "phone", phone: "" });

// A text from the server for one field. It stays until the field has another value.
const server = store({ key: "", text: "", value: null as unknown });

function serverMsg(key: string, value: unknown): string | null {
  return server.key === key && server.value === value ? server.text : null;
}

function allowed(activity: string, age: number | null): boolean {
  const min = MIN_AGE.get(activity);
  return min !== undefined && age !== null && age >= min;
}

const nameMissing = () => child.name.trim() === "";
const ageWrong = () =>
  !(child.age !== null && Number.isInteger(child.age) && child.age >= 6 && child.age <= 17);
const emailWrong = () => !/^.+@.+$/.test(contact.email.trim());
const phoneWrong = () => (contact.phone.match(/\d/g) ?? []).length < 7;

// Next of each step. Back and "Change ..." check nothing.
const childForm = form({
  show: "send",
  check: () => [
    [child, "name", serverMsg("name", child.name) || (nameMissing() && "Please enter a name")],
    [
      child,
      "age",
      serverMsg("age", child.age) || (ageWrong() && "Please enter an age from 6 to 17"),
    ],
  ],
  send: () => {
    // The activity stays only if it is possible for the new age.
    if (!allowed(camp.activity, child.age)) camp.activity = "";
    ui.step = 2;
  },
});

const campForm = form({
  show: "send",
  check: () => [
    [camp, "week", serverMsg("week", camp.week) || (!camp.week && "Please choose a week")],
    [
      camp,
      "activity",
      serverMsg("activity", camp.activity) ||
        (!allowed(camp.activity, child.age) && "Please choose an activity"),
    ],
    [
      camp,
      "canSwim",
      camp.activity === "Sailing" &&
        !camp.canSwim &&
        "Sailing is only for children who can swim",
    ],
  ],
  send: () => {
    ui.step = 3;
  },
});

const contactForm = form({
  show: "send",
  check: () => [
    [
      contact,
      "email",
      serverMsg("email", contact.email) || (emailWrong() && "Please enter an email address"),
    ],
    [
      contact,
      "phone",
      contact.how === "phone" &&
        (serverMsg("phone", contact.phone) || (phoneWrong() && "Please enter a phone number")),
    ],
  ],
  send: () => {
    ui.step = 4;
  },
});

// Where a field of the server's answer goes: its step, its input, and its current value.
const fieldInfo = new Map<string, { step: number; input: string; value: () => unknown }>([
  ["name", { step: 1, input: "#name", value: () => child.name }],
  ["age", { step: 1, input: "#age", value: () => child.age }],
  ["week", { step: 2, input: 'input[name="week"]', value: () => camp.week }],
  ["activity", { step: 2, input: "#activity", value: () => camp.activity }],
  ["email", { step: 3, input: "#email", value: () => contact.email }],
  ["phone", { step: 3, input: "#phone", value: () => contact.phone }],
]);

const sendForm = form({
  show: "send",
  check: () => [],
  async send() {
    server.key = "";
    const body: Record<string, unknown> = {
      name: child.name.trim(),
      age: child.age,
      week: camp.week,
      activity: camp.activity,
      email: contact.email.trim(),
    };
    if (contact.how === "phone") body.phone = contact.phone.trim();

    let answer: Response;
    try {
      answer = await fetch("/api/signups", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch {
      throw new FormError(FALLBACK);
    }
    const data = (await answer.json().catch(() => null)) as {
      number?: unknown;
      error?: unknown;
      field?: unknown;
    } | null;

    if (answer.status >= 400) {
      const text = (typeof data?.error === "string" ? data.error : "") || FALLBACK;
      const field = typeof data?.field === "string" ? data.field : "";
      const info = fieldInfo.get(field);
      if (info) {
        server.key = field;
        server.text = text;
        server.value = info.value();
        ui.step = info.step;
        setTimeout(() => document.querySelector<HTMLElement>(info.input)?.focus(), 0);
        throw new FormError("", [[server, "text", text]]);
      }
      throw new FormError(text);
    }

    ui.number = data?.number == null ? "" : String(data.number);
    ui.done = true;
  },
});

function anotherChild() {
  child.name = "";
  child.age = null;
  camp.week = "";
  camp.activity = "";
  camp.canSwim = false;
  server.key = "";
  for (const f of [childForm, campForm, contactForm, sendForm]) f.clear();
  ui.done = false;
  ui.number = "";
  ui.step = 1;
}

// The radio buttons do not take focus from the form, so the first week gets it here.
function nextCamp() {
  void campForm.send();
  if (campForm.message(camp, "week")) {
    document.querySelector<HTMLInputElement>('input[name="week"]')?.focus();
  }
}

function weekRadio(week: string) {
  return html`<label>
    <input type="radio" name="week" .checked=${camp.week === week} @change=${() => (camp.week = week)} />
    ${week}
  </label>`;
}

function activityOption(activity: string) {
  return html`<option value=${activity} ?disabled=${!allowed(activity, child.age)}>${activity}</option>`;
}

function childStep() {
  return html`
    <h2>Child</h2>
    <form novalidate @submit=${() => childForm.send()}>
      <p>
        <label for="name">Name</label>
        <input id="name" value=${childForm.bind(child, "name")} />
        <span class="error">${serverMsg("name", child.name) ?? childForm.message(child, "name")}</span>
      </p>
      <p>
        <label for="age">Age</label>
        <input id="age" type="number" value=${childForm.bind(child, "age")} />
        <span class="error">${serverMsg("age", child.age) ?? childForm.message(child, "age")}</span>
      </p>
      <button>Next</button>
    </form>
  `;
}

function campStep() {
  return html`
    <h2>Camp</h2>
    <form novalidate @submit=${nextCamp}>
      <div>${WEEKS.map(weekRadio)}</div>
      <p class="error">${serverMsg("week", camp.week) ?? campForm.message(camp, "week")}</p>
      <p>
        <label for="activity">Activity</label>
        <select id="activity" value=${campForm.bind(camp, "activity")}>
          <option value="">Choose</option>
          ${ACTIVITIES.map(activityOption)}
        </select>
        <span class="error">${serverMsg("activity", camp.activity) ?? campForm.message(camp, "activity")}</span>
      </p>
      ${camp.activity === "Sailing"
        ? html`<p>
            <label><input type="checkbox" checked=${campForm.bind(camp, "canSwim")} /> Can swim 200 metres</label>
            <span class="error">${campForm.message(camp, "canSwim")}</span>
          </p>`
        : null}
      <button type="button" @click=${() => (ui.step = 1)}>Back</button>
      <button>Next</button>
    </form>
  `;
}

function contactStep() {
  return html`
    <h2>Contact</h2>
    <form novalidate @submit=${() => contactForm.send()}>
      <p>
        <label for="email">Email address</label>
        <input id="email" value=${contactForm.bind(contact, "email")} />
        <span class="error">${serverMsg("email", contact.email) ?? contactForm.message(contact, "email")}</span>
      </p>
      <p>
        <label>
          <input type="radio" name="how" .checked=${contact.how === "email"} @change=${() => (contact.how = "email")} />
          By email
        </label>
        <label>
          <input type="radio" name="how" .checked=${contact.how === "phone"} @change=${() => (contact.how = "phone")} />
          By phone
        </label>
      </p>
      ${contact.how === "phone"
        ? html`<p>
            <label for="phone">Phone number</label>
            <input id="phone" value=${contactForm.bind(contact, "phone")} />
            <span class="error">${serverMsg("phone", contact.phone) ?? contactForm.message(contact, "phone")}</span>
          </p>`
        : null}
      <button type="button" @click=${() => (ui.step = 2)}>Back</button>
      <button>Next</button>
    </form>
  `;
}

function checkStep() {
  return html`
    <h2>Check</h2>
    <p>Name: ${child.name.trim()}</p>
    <p>Age: ${child.age}</p>
    <p>Week: ${camp.week}</p>
    <p>Activity: ${camp.activity}</p>
    <p>Email address: ${contact.email.trim()}</p>
    ${contact.how === "phone" ? html`<p>Phone number: ${contact.phone.trim()}</p>` : null}
    <p>
      <button type="button" @click=${() => (ui.step = 1)}>Change child</button>
      <button type="button" @click=${() => (ui.step = 2)}>Change camp</button>
      <button type="button" @click=${() => (ui.step = 3)}>Change contact</button>
    </p>
    <form novalidate @submit=${() => sendForm.send()}>
      <button type="button" @click=${() => (ui.step = 3)}>Back</button>
      <button ?disabled=${sendForm.busy}>Send</button>
      <span class="error">${sendForm.problem}</span>
    </form>
  `;
}

function stepView() {
  return html`
    <p>Step ${ui.step} of 4</p>
    ${ui.step === 1 ? childStep() : null}
    ${ui.step === 2 ? campStep() : null}
    ${ui.step === 3 ? contactStep() : null}
    ${ui.step === 4 ? checkStep() : null}
  `;
}

function doneView() {
  return html`
    <p>Signed up. Your number is ${ui.number}.</p>
    <button type="button" @click=${anotherChild}>Sign up another child</button>
  `;
}

mount("#app", () => html`
  <h1>Summer camp sign-up</h1>
  ${ui.done ? doneView() : stepView()}
`);
