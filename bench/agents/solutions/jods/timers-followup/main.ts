import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import {
  format, held, kitchen, move, next, pauseOrResume, pauseOrResumeAll, plus, remove, sort, start,
  timeLeft, trash, undoRemove,
  type Timer,
} from "./state";

const value = (event: Event) => (event.target as HTMLInputElement).value;

class KitchenTimers extends JodsElement {
  form = store({ name: "", minutes: "" });

  submit() {
    const { form } = this;
    if (!form.name.trim() || !(Number(form.minutes) > 0)) return;
    start(form.name.trim(), Number(form.minutes));
    form.name = "";
    form.minutes = "";
  }

  row(timer: Timer) {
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
        <button data-testid="plus" @click=${() => plus(timer)}>+1 minute</button>
        <button data-testid="up" @click=${() => move(timer.id, -1)}>Up</button>
        <button data-testid="down" @click=${() => move(timer.id, 1)}>Down</button>
        <button data-testid="remove" @click=${() => remove(timer.id)}>Remove</button>
      </li>
    `;
  }

  render() {
    const { form } = this;
    const first = next();
    return html`
      <h1>Kitchen timers</h1>
      <form @submit=${() => this.submit()}>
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
      <button data-testid="pause-all" ?disabled=${!first && !held()} @click=${pauseOrResumeAll}>
        ${!first && held() ? "Resume all" : "Pause all"}
      </button>
      <button data-testid="sort" @click=${sort}>Sort</button>
      ${trash.timer &&
      html`<button data-testid="undo-remove" @click=${undoRemove}>
        Undo: remove ${trash.timer.name}
      </button>`}
      <ul>
        ${kitchen.timers.map((timer) => this.row(timer))}
      </ul>
    `;
  }
}
KitchenTimers.define("kitchen-timers");

document.querySelector("#app")!.append(document.createElement("kitchen-timers"));
