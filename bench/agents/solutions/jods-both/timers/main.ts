import { store } from "jods";
import { html } from "jods/html";
import { define } from "../lib/define";
import {
  format, kitchen, move, next, pauseOrResume, remove, start, timeLeft, trash, undoRemove,
  type Timer,
} from "./state";

const value = (event: Event) => (event.target as HTMLInputElement).value;

const form = store({ name: "", minutes: "" });

function submit() {
  if (!form.name.trim() || !(Number(form.minutes) > 0)) return;
  start(form.name.trim(), Number(form.minutes));
  form.name = "";
  form.minutes = "";
}

function row(timer: Timer) {
  const left = timeLeft(timer);
  return html`
    <li key=${timer.id} data-testid="timer">
      <input
        aria-label="Name"
        data-testid="name"
        .value=${timer.name}
        @input=${(event: Event) => (timer.name = value(event))}
      />
      <span data-testid="time-left">${format(left)}</span>
      ${left > 0
        ? html`<button data-testid="pause" @click=${() => pauseOrResume(timer)}>
            ${timer.endsAt === null ? "Resume" : "Pause"}
          </button>`
        : html`<strong data-testid="done">Done</strong>`}
      <button data-testid="up" @click=${() => move(timer.id, -1)}>Up</button>
      <button data-testid="down" @click=${() => move(timer.id, 1)}>Down</button>
      <button data-testid="remove" @click=${() => remove(timer.id)}>Remove</button>
    </li>
  `;
}

define("kitchen-timers", () => {
  const first = next();
  return html`
    <h1>Kitchen timers</h1>
    <form @submit=${() => submit()}>
      <input
        aria-label="Name"
        data-testid="new-name"
        .value=${form.name}
        @input=${(event: Event) => (form.name = value(event))}
      />
      <input
        type="number"
        step="any"
        aria-label="Minutes"
        data-testid="new-minutes"
        .value=${form.minutes}
        @input=${(event: Event) => (form.minutes = value(event))}
      />
      <button data-testid="start">Start</button>
    </form>
    <p data-testid="next">
      ${first ? `Next: ${first.name} in ${format(timeLeft(first))}` : "Nothing is running"}
    </p>
    ${trash.timer &&
    html`<button data-testid="undo-remove" @click=${undoRemove}>
      Undo: remove ${trash.timer.name}
    </button>`}
    <ul>
      ${kitchen.timers.map(row)}
    </ul>
  `;
});

document.querySelector("#app")!.append(document.createElement("kitchen-timers"));
