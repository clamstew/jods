import { StrictMode, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

const weeks = ["July 5", "July 12", "July 19"];
const activities = [
  { name: "Painting", from: 0 },
  { name: "Swimming", from: 0 },
  { name: "Climbing", from: 10 },
  { name: "Sailing", from: 12 },
];

const empty = { name: "", age: "", week: "", activity: "", canSwim: false };
const start = { ...empty, email: "", by: "email" as "email" | "phone", phone: "" };
type Answers = typeof start;
type Field = keyof Answers;
type Messages = Partial<Record<Field, string>>;

const isPossible = (activity: string, age: string) =>
  activities.some(({ name, from }) => name === activity && Number(age) >= from);

/** What is wrong in each step. */
const checks: ((a: Answers) => Messages)[] = [
  ({ name, age }) => ({
    ...(name.trim() ? {} : { name: "Please enter a name" }),
    ...(/^\d+$/.test(age.trim()) && Number(age) >= 6 && Number(age) <= 17
      ? {}
      : { age: "Please enter an age from 6 to 17" }),
  }),
  ({ week, activity, canSwim }) => ({
    ...(week ? {} : { week: "Please choose a week" }),
    ...(activity ? {} : { activity: "Please choose an activity" }),
    ...(activity === "Sailing" && !canSwim ? { canSwim: "Sailing is only for children who can swim" } : {}),
  }),
  ({ email, by, phone }) => ({
    ...(/.@./.test(email.trim()) ? {} : { email: "Please enter an email address" }),
    ...(by === "email" || (phone.match(/\d/g)?.length ?? 0) >= 7 ? {} : { phone: "Please enter a phone number" }),
  }),
];
const stepOf: Record<string, number> = { name: 0, age: 0, week: 1, activity: 1, email: 2, phone: 2 };

function toSend({ name, age, week, activity, email, by, phone }: Answers) {
  const all = { name: name.trim(), age: Number(age), week, activity, email: email.trim() };
  return by === "phone" ? { ...all, phone: phone.trim() } : all;
}

function App() {
  const [answers, setAnswers] = useState<Answers>(start);
  const [step, setStep] = useState(0);
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState<Messages>({});
  const [failure, setFailure] = useState("");
  const [sending, setSending] = useState(false);
  const [number, setNumber] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const [focusWrong, setFocusWrong] = useState(0);

  const messages: Messages = { ...(tried ? checks[step]?.(answers) : {}), ...refused };

  useEffect(() => {
    if (focusWrong) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [focusWrong]);

  function set(values: Partial<Answers>) {
    setAnswers((old) => ({ ...old, ...values }));
    setRefused((old) => {
      const rest = { ...old };
      for (const key of Object.keys(values)) delete rest[key as Field];
      return rest;
    });
  }

  function go(to: number) {
    setStep(to);
    setTried(false);
    setFailure("");
  }

  async function send() {
    setSending(true);
    setFailure("");
    try {
      const response = await fetch("/api/signups", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(toSend(answers)),
      });
      const body = await response.json().catch(() => null);
      if (response.ok) setNumber(body.number);
      else if (body?.field in stepOf) {
        go(stepOf[body.field]);
        setRefused({ [body.field]: body.error });
      } else setFailure(body?.error ?? "Could not send. Please try again.");
    } catch {
      setFailure("Could not send. Please try again.");
    } finally {
      setSending(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (step === 3) {
      if (!sending) void send();
      return;
    }
    if (Object.keys(checks[step](answers)).length) {
      setTried(true);
      setFocusWrong((n) => n + 1);
      return;
    }
    if (step === 0 && !isPossible(answers.activity, answers.age)) set({ activity: "", canSwim: false });
    setRefused({});
    go(step + 1);
  }

  if (number) {
    const another = () => {
      setAnswers((old) => ({ ...old, ...empty }));
      setNumber("");
      go(0);
    };
    return (
      <main>
        <p>Thank you! Your number is {number}.</p>
        <button onClick={another}>Sign up another child</button>
      </main>
    );
  }

  const message = (field: Field) => messages[field] && <strong> {messages[field]}</strong>;
  const textField = (field: "name" | "age" | "email" | "phone", label: string, type = "text"): ReactNode => (
    <p>
      <label>
        {label}{" "}
        <input
          type={type}
          value={answers[field]}
          aria-invalid={Boolean(messages[field])}
          onChange={(event) => set({ [field]: event.target.value })}
        />
      </label>
      {message(field)}
    </p>
  );
  const all = toSend(answers);

  return (
    <form ref={form} onSubmit={submit} noValidate>
      <p>Step {step + 1} of 4</p>
      {step === 0 && (
        <>
          <h2>Child</h2>
          {textField("name", "Name")}
          {textField("age", "Age", "number")}
        </>
      )}
      {step === 1 && (
        <>
          <h2>Camp</h2>
          <p>
            {weeks.map((week) => (
              <label key={week}>
                <input
                  type="radio"
                  name="week"
                  checked={answers.week === week}
                  aria-invalid={Boolean(messages.week)}
                  onChange={() => set({ week })}
                />
                {week}
              </label>
            ))}
            {message("week")}
          </p>
          <p>
            <label>
              Activity{" "}
              <select
                value={answers.activity}
                aria-invalid={Boolean(messages.activity)}
                onChange={(event) => set({ activity: event.target.value, canSwim: false })}
              >
                <option value="" />
                {activities
                  .filter(({ name }) => isPossible(name, answers.age))
                  .map(({ name }) => (
                    <option key={name}>{name}</option>
                  ))}
              </select>
            </label>
            {message("activity")}
          </p>
          {answers.activity === "Sailing" && (
            <p>
              <label>
                <input
                  type="checkbox"
                  checked={answers.canSwim}
                  aria-invalid={Boolean(messages.canSwim)}
                  onChange={(event) => set({ canSwim: event.target.checked })}
                />
                Can swim 200 metres
              </label>
              {message("canSwim")}
            </p>
          )}
        </>
      )}
      {step === 2 && (
        <>
          <h2>Contact</h2>
          {textField("email", "Email address")}
          <p>
            {(["email", "phone"] as const).map((by) => (
              <label key={by}>
                <input type="radio" name="by" checked={answers.by === by} onChange={() => set({ by })} />
                By {by}
              </label>
            ))}
          </p>
          {answers.by === "phone" && textField("phone", "Phone number")}
        </>
      )}
      {step === 3 && (
        <>
          <h2>Check</h2>
          <dl>
            {[
              ["Name", all.name],
              ["Age", all.age],
              ["Week", all.week],
              ["Activity", all.activity],
              ["Email address", all.email],
              ...("phone" in all ? [["Phone number", all.phone]] : []),
            ].map(([name, value]) => (
              <div key={name}>
                <dt>{name}:</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {["child", "camp", "contact"].map((name, i) => (
            <button key={name} type="button" onClick={() => go(i)}>
              Change {name}
            </button>
          ))}
          {failure && <p role="alert">{failure}</p>}
        </>
      )}
      <p>
        {step > 0 && (
          <button type="button" onClick={() => go(step - 1)}>
            Back
          </button>
        )}
        <button disabled={sending}>{step === 3 ? "Send" : "Next"}</button>
      </p>
    </form>
  );
}

createRoot(document.querySelector("#app")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
