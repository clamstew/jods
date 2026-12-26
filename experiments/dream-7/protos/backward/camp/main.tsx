import { action, fetchJson, focus, HttpError, mount, state } from "back";

const weeks = ["July 5", "July 12", "July 19"];
/** Each activity with the age from which it is possible. */
const activities: Record<string, number> = { Painting: 6, Swimming: 6, Climbing: 10, Sailing: 12 };
const emptyChild = { name: "", age: null as number | null, week: "", activity: "", canSwim: false };

const form = state({ ...emptyChild, email: "", contact: "email", phone: "" });
const page = state({ step: 0, tried: {} as Record<number, boolean> });
/** The field that the server did not take, and its text. */
const refused = state({ field: "", text: "" });

const age = () => form.age ?? 0;
const isAgeRight = () => Number.isInteger(age()) && age() >= 6 && age() <= 17;

/** For each step, whether its fields are right, and the message if not. */
const steps = [
  () => ({
    name: form.name.trim() ? "" : "Please enter a name",
    age: isAgeRight() ? "" : "Please enter an age from 6 to 17",
  }),
  () => ({
    week: form.week ? "" : "Please choose a week",
    activity: form.activity ? "" : "Please choose an activity",
    canSwim:
      form.activity !== "Sailing" || form.canSwim
        ? ""
        : "Sailing is only for children who can swim",
  }),
  () => ({
    email: /^[^@]+@[^@]+$/.test(form.email.trim()) ? "" : "Please enter an email address",
    phone:
      form.contact === "email" || form.phone.replace(/\D/g, "").length >= 7
        ? ""
        : "Please enter a phone number",
  }),
];

function messageOf(field: string) {
  if (refused.field === field) return refused.text;
  const problems: Record<string, string> = steps[page.step]();
  return page.tried[page.step] ? problems[field] : "";
}

function next() {
  if (page.step === 3) return sending.run();
  page.tried[page.step] = true;
  const problems = Object.entries(steps[page.step]());
  const wrong = problems.find(([field, text]) => text || refused.field === field);
  if (wrong) return focus(`#${wrong[0]}`);
  if (activities[form.activity] > age()) form.activity = "";
  page.step++;
}

const sending = action(async () => {
  try {
    const { number } = await fetchJson<{ number: string }>("/api/signups", {
      method: "POST",
      body: {
        name: form.name.trim(),
        age: form.age,
        week: form.week,
        activity: form.activity,
        email: form.email.trim(),
        phone: form.contact === "phone" ? form.phone.trim() : undefined,
      },
    });
    return number;
  } catch (error) {
    const answer = error instanceof HttpError ? error.body : undefined;
    const field = answer?.field ?? "";
    const step = steps.findIndex((problems) => field in problems());
    if (step >= 0) {
      Object.assign(refused, { field, text: answer.error });
      page.step = step;
      focus(`#${field}`);
    }
    throw error;
  }
});

function startAgain() {
  Object.assign(form, emptyChild);
  Object.assign(page, { step: 0, tried: {} });
  sending.data = undefined;
}

const changed = (field: string) => () => {
  if (refused.field === field) refused.field = "";
};

const Message = ({ field }: { field: string }) => (
  <strong id={`${field}-message`}>{messageOf(field)}</strong>
);

const Child = () => (
  <>
    <label for="name">Name</label>
    <input
      id="name"
      aria-describedby="name-message"
      bind={() => form.name}
      onInput={changed("name")}
    />
    <Message field="name" />
    <label for="age">Age</label>
    <input
      type="number"
      id="age"
      aria-describedby="age-message"
      bind={() => form.age}
      onInput={changed("age")}
    />
    <Message field="age" />
  </>
);

const Camp = () => (
  <>
    <fieldset aria-describedby="week-message" onInput={changed("week")}>
      <legend>Week</legend>
      {weeks.map((week, i) => (
        <label key={week}>
          <input
            type="radio"
            name="week"
            id={i ? undefined : "week"}
            value={week}
            bind={() => form.week}
          />
          {week}
        </label>
      ))}
    </fieldset>
    <Message field="week" />
    <label for="activity">Activity</label>
    <select
      id="activity"
      aria-describedby="activity-message"
      bind={() => form.activity}
      onInput={changed("activity")}
    >
      <option value="">Please choose</option>
      {Object.entries(activities).map(([activity, from]) => (
        <option key={activity} disabled={from > age()}>
          {activity}
        </option>
      ))}
    </select>
    <Message field="activity" />
    {form.activity === "Sailing" && (
      <>
        <label>
          <input
            type="checkbox"
            id="canSwim"
            aria-describedby="canSwim-message"
            bind={() => form.canSwim}
          />
          Can swim 200 metres
        </label>
        <Message field="canSwim" />
      </>
    )}
  </>
);

const Contact = () => (
  <>
    <label for="email">Email address</label>
    <input
      id="email"
      aria-describedby="email-message"
      bind={() => form.email}
      onInput={changed("email")}
    />
    <Message field="email" />
    <label>
      <input type="radio" name="contact" value="email" bind={() => form.contact} />
      By email
    </label>
    <label>
      <input type="radio" name="contact" value="phone" bind={() => form.contact} />
      By phone
    </label>
    {form.contact === "phone" && (
      <>
        <label for="phone">Phone number</label>
        <input
          id="phone"
          aria-describedby="phone-message"
          bind={() => form.phone}
          onInput={changed("phone")}
        />
        <Message field="phone" />
      </>
    )}
  </>
);

const Check = () => (
  <>
    <p>Name: {form.name.trim()}</p>
    <p>Age: {form.age}</p>
    <p>Week: {form.week}</p>
    <p>Activity: {form.activity}</p>
    <p>Email address: {form.email.trim()}</p>
    {form.contact === "phone" && <p>Phone number: {form.phone.trim()}</p>}
    {["child", "camp", "contact"].map((name, step) => (
      <button key={name} type="button" onClick={() => (page.step = step)}>
        Change {name}
      </button>
    ))}
    {sending.error && !refused.field && (
      <p role="alert">{sending.error.body?.error ?? "Could not send. Please try again."}</p>
    )}
  </>
);

const Form = () => {
  const Step = [Child, Camp, Contact, Check][page.step];
  return (
    <form noValidate onSubmit={next}>
      <p>Step {page.step + 1} of 4</p>
      <Step key={page.step} />
      {page.step > 0 && (
        <button type="button" onClick={() => page.step--}>
          Back
        </button>
      )}
      <button disabled={sending.busy}>{page.step === 3 ? "Send" : "Next"}</button>
    </form>
  );
};

mount("#app", () => (
  <>
    <h1>Summer camp sign-up</h1>
    {sending.data ? (
      <>
        <p role="status">Thank you! Your number is {sending.data}.</p>
        <button onClick={startAgain}>Sign up another child</button>
      </>
    ) : (
      <Form />
    )}
  </>
));
