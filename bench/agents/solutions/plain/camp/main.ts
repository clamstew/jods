const CHILD = 0, CAMP = 1, CONTACT = 2, CHECK = 3, SENT = 4;
const fromAge: Record<string, number> = { Painting: 0, Swimming: 0, Climbing: 10, Sailing: 12 };

document.querySelector("#app")!.innerHTML = `
  <h1>Summer camp</h1>
  <form novalidate>
    <p id="progress"></p>
    <fieldset>
      <legend>Child</legend>
      <p><label for="name">Name</label> <input id="name" /> <span class="error" id="name-error"></span></p>
      <p><label for="age">Age</label> <input id="age" type="number" /> <span class="error" id="age-error"></span></p>
    </fieldset>
    <fieldset>
      <legend>Camp</legend>
      <p>
        ${["July 5", "July 12", "July 19"].map((week) => `<label><input type="radio" name="week" value="${week}" /> ${week}</label>`).join(" ")}
        <span class="error" id="week-error"></span>
      </p>
      <p><label for="activity">Activity</label> <select id="activity"></select> <span class="error" id="activity-error"></span></p>
      <p id="swim-line"><label><input id="swim" type="checkbox" /> Can swim 200 metres</label> <span class="error" id="swim-error"></span></p>
    </fieldset>
    <fieldset>
      <legend>Contact</legend>
      <p><label for="email">Email address</label> <input id="email" /> <span class="error" id="email-error"></span></p>
      <p>
        <label><input type="radio" name="by" value="email" checked /> By email</label>
        <label><input type="radio" name="by" value="phone" /> By phone</label>
      </p>
      <p id="phone-line"><label for="phone">Phone number</label> <input id="phone" /> <span class="error" id="phone-error"></span></p>
    </fieldset>
    <fieldset>
      <legend>Check</legend>
      <ul id="answers"></ul>
      <button type="button" data-to="${CHILD}">Change child</button>
      <button type="button" data-to="${CAMP}">Change camp</button>
      <button type="button" data-to="${CONTACT}">Change contact</button>
      <p class="error" id="send-error"></p>
    </fieldset>
    <button type="button" id="back">Back</button>
    <button id="next">Next</button>
  </form>
  <div id="sent">
    <p>Thank you! The number of this sign-up is <strong id="number"></strong>.</p>
    <button type="button" id="again">Sign up another child</button>
  </div>`;

const at = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const form = document.querySelector("form")!;
const steps = [...form.querySelectorAll("fieldset")];
const input = (id: string) => at<HTMLInputElement>(id);
const activity = at<HTMLSelectElement>("activity");
const nextButton = at<HTMLButtonElement>("next");
const text = (id: string) => input(id).value.trim();
const radio = (name: string) => (form.elements.namedItem(name) as RadioNodeList).value;
const age = () => (text("age") === "" ? NaN : Number(input("age").value));

/** The message of each field, if it is wrong now. */
const checks: { step: number; field: string; focus?: () => HTMLElement; wrong: () => string | false }[] = [
  { step: CHILD, field: "name", wrong: () => !text("name") && "Please enter a name" },
  {
    step: CHILD,
    field: "age",
    wrong: () => !(Number.isInteger(age()) && age() >= 6 && age() <= 17) && "Please enter an age from 6 to 17",
  },
  {
    step: CAMP,
    field: "week",
    focus: () => form.querySelector<HTMLElement>("[name=week]")!,
    wrong: () => !radio("week") && "Please choose a week",
  },
  { step: CAMP, field: "activity", wrong: () => !activity.value && "Please choose an activity" },
  {
    step: CAMP,
    field: "swim",
    wrong: () => activity.value === "Sailing" && !input("swim").checked && "Sailing is only for children who can swim",
  },
  { step: CONTACT, field: "email", wrong: () => !/^[^@\s]+@[^@\s]+$/.test(text("email")) && "Please enter an email address" },
  {
    step: CONTACT,
    field: "phone",
    wrong: () => radio("by") === "phone" && text("phone").replace(/\D/g, "").length < 7 && "Please enter a phone number",
  },
];

let step = CHILD;
let sending = false;
/** Steps where "Next" was pressed, and what the server said about a field. */
const tried = new Set<number>();
let refused: { field: string; text: string } | null = null;

function answers() {
  return {
    name: text("name"),
    age: age(),
    week: radio("week"),
    activity: activity.value,
    email: text("email"),
    ...(radio("by") === "phone" ? { phone: text("phone") } : {}),
  };
}

/** Offers what is for this age, and keeps the choice if it is still there. */
function offerActivities() {
  const before = activity.value;
  const names = Object.keys(fromAge).filter((name) => age() >= fromAge[name]);
  activity.replaceChildren(new Option("Please choose", ""), ...names.map((name) => new Option(name, name)));
  activity.value = names.includes(before) ? before : "";
}

function draw() {
  form.hidden = step === SENT;
  at("sent").hidden = step !== SENT;
  steps.forEach((part, i) => (part.hidden = i !== step));
  at("progress").textContent = `Step ${step + 1} of 4`;
  at("back").hidden = step === CHILD;
  nextButton.textContent = step === CHECK ? "Send" : "Next";
  nextButton.disabled = sending;
  at("swim-line").hidden = activity.value !== "Sailing";
  at("phone-line").hidden = radio("by") !== "phone";
  for (const { step, field, wrong } of checks) {
    const message = refused?.field === field ? refused.text : tried.has(step) && wrong();
    at(`${field}-error`).textContent = message || "";
  }
  const { name, age, week, activity: chosen, email, phone } = answers();
  const lines = [`Name: ${name}`, `Age: ${age}`, `Week: ${week}`, `Activity: ${chosen}`, `Email address: ${email}`];
  if (phone) lines.push(`Phone number: ${phone}`);
  at("answers").replaceChildren(
    ...lines.map((line) => Object.assign(document.createElement("li"), { textContent: line }))
  );
}

function go(to: number) {
  if (to === CAMP) offerActivities();
  step = to;
  draw();
}

form.addEventListener("input", (event) => {
  const { id, name } = event.target as HTMLInputElement;
  if (refused && (id === refused.field || name === refused.field)) refused = null;
  if (id === "activity" && activity.value !== "Sailing") input("swim").checked = false;
  draw();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (sending) return;
  if (step === CHECK) return void send();
  tried.add(step);
  refused = null;
  const first = checks.find((check) => check.step === step && check.wrong());
  if (first) {
    draw();
    (first.focus?.() ?? at(first.field)).focus();
  } else {
    tried.delete(step);
    go(step + 1);
  }
});

at("back").addEventListener("click", () => go(step - 1));
for (const button of form.querySelectorAll<HTMLElement>("[data-to]")) {
  button.addEventListener("click", () => go(Number(button.dataset.to)));
}

async function send() {
  sending = true;
  at("send-error").textContent = "";
  draw();
  try {
    const response = await fetch("/api/signups", { method: "POST", body: JSON.stringify(answers()) });
    const body = await response.json().catch(() => null);
    if (response.ok) {
      at("number").textContent = body.number;
      step = SENT;
    } else {
      const check = checks.find(({ field }) => field === body?.field);
      if (check) {
        refused = { field: check.field, text: body.error };
        go(check.step);
      } else at("send-error").textContent = body?.error ?? "Could not send. Please try again.";
    }
  } catch {
    at("send-error").textContent = "Could not send. Please try again.";
  }
  sending = false;
  draw();
}

at("again").addEventListener("click", () => {
  input("name").value = "";
  input("age").value = "";
  input("swim").checked = false;
  activity.value = "";
  for (const week of form.querySelectorAll<HTMLInputElement>("[name=week]")) week.checked = false;
  go(CHILD);
});

draw();
