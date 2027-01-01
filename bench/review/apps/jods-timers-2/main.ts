import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { persist } from "jods/live";

type Status = "running" | "paused" | "done";

interface Timer {
  id: string;
  name: string;
  status: Status;
  endAt: number; // while running: the time (ms since epoch) when it ends
  left: number; // while paused or done: the ms left
}

interface Removed {
  timer: Timer;
  index: number;
  until: number; // the undo offer ends at this time (ms since epoch)
}

const UNDO_MS = 5000;

// Saved timers. Only this store is persisted.
const board = store({ items: [] as Timer[] });
// Text in the form. Not saved.
const draft = store({ name: "", minutes: "" });
// Current time, moved forward by `tick`, so that the page draws again.
const clock = store({ now: Date.now() });
// The last removed timer, while it can still be brought back. Not saved.
const removed = store({ last: null as Removed | null });

function isTimer(value: any): boolean {
  return (
    value !== null &&
    typeof value === "object" &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    (value.status === "running" || value.status === "paused" || value.status === "done") &&
    Number.isFinite(value.endAt) &&
    Number.isFinite(value.left)
  );
}

// Load the saved data only when it is whole. Otherwise the page starts empty and saves again.
function isValid(stored: any): boolean {
  if (!stored || !Array.isArray(stored.items)) return false;
  const ids = new Set<string>();
  for (const item of stored.items) {
    if (!isTimer(item) || ids.has(item.id)) return false;
    ids.add(item.id);
  }
  return true;
}

persist(board, "kitchen-timers");
if (!isValid(board)) board.items = [];

// A running timer whose end has come is done, even before `tick` has saved it.
function stateOf(timer: Timer, now: number): Status {
  return timer.status === "running" && timer.endAt <= now ? "done" : timer.status;
}

function leftOf(timer: Timer, now: number): number {
  const state = stateOf(timer, now);
  if (state === "running") return timer.endAt - now;
  if (state === "paused") return timer.left;
  return 0;
}

// Rounds up to whole seconds, so that 0:00 shows only when the time is really up.
function format(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function find(id: string): Timer | undefined {
  return board.items.find((item) => item.id === id);
}

function startTimer() {
  const name = draft.name.trim();
  const minutes = Number(draft.minutes);
  const ms = minutes * 60000;
  if (!name || !(minutes > 0) || !Number.isFinite(ms)) return;
  board.items.push({ id: newId(), name, status: "running", endAt: Date.now() + ms, left: ms });
  draft.name = "";
  draft.minutes = "";
}

function togglePause(id: string) {
  const timer = find(id);
  if (!timer) return;
  const now = Date.now();
  const state = stateOf(timer, now);
  if (state === "running") {
    timer.left = timer.endAt - now;
    timer.status = "paused";
  } else if (state === "paused") {
    timer.endAt = now + timer.left;
    timer.status = "running";
  }
}

function move(id: string, step: number) {
  const from = board.items.findIndex((item) => item.id === id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= board.items.length) return;
  const [moved] = board.items.splice(from, 1);
  board.items.splice(to, 0, { ...moved });
}

function remove(id: string) {
  const index = board.items.findIndex((item) => item.id === id);
  if (index < 0) return;
  const [timer] = board.items.splice(index, 1);
  removed.last = { timer: { ...timer }, index, until: Date.now() + UNDO_MS };
}

function undoRemove() {
  const last = removed.last;
  removed.last = null;
  if (!last || Date.now() >= last.until) return;
  board.items.splice(Math.min(last.index, board.items.length), 0, { ...last.timer });
}

// Runs every 200 ms: moves the clock, marks finished timers as done, ends the undo offer.
function tick() {
  const now = Date.now();
  clock.now = now;
  for (const item of board.items) {
    if (stateOf(item, now) === "done" && item.status !== "done") {
      item.status = "done";
      item.left = 0;
    }
  }
  if (removed.last && now >= removed.last.until) removed.last = null;
}

class KitchenTimers extends JodsElement {
  ticker = 0;

  onconnect() {
    tick();
    this.ticker = window.setInterval(tick, 200);
  }

  ondisconnect() {
    clearInterval(this.ticker);
  }

  render() {
    const now = clock.now;

    let next: Timer | null = null;
    for (const item of board.items) {
      if (stateOf(item, now) === "running" && (!next || item.endAt < next.endAt)) next = item;
    }
    const nextText = next ? `Next: ${next.name} in ${format(next.endAt - now)}` : "Nothing is running";

    return html`
      <form
        novalidate
        @submit=${(event: Event) => {
          event.preventDefault();
          startTimer();
        }}
      >
        <input
          data-testid="new-name"
          placeholder="Name"
          .value=${draft.name}
          @input=${(event: Event) => (draft.name = (event.target as HTMLInputElement).value)}
        />
        <input
          data-testid="new-minutes"
          type="number"
          step="any"
          placeholder="Minutes"
          .value=${draft.minutes}
          @input=${(event: Event) => (draft.minutes = (event.target as HTMLInputElement).value)}
        />
        <button data-testid="start" type="submit">Start</button>
      </form>

      <p data-testid="next">${nextText}</p>

      <ul>
        ${board.items.map((item) => {
          const state = stateOf(item, now);
          return html`<li key=${item.id} data-testid="timer" class="${state}">
            <input
              data-testid="name"
              .value=${item.name}
              @input=${(event: Event) => {
                const timer = find(item.id);
                if (timer) timer.name = (event.target as HTMLInputElement).value;
              }}
            />
            <span data-testid="time-left">${format(leftOf(item, now))}</span>
            ${state === "done" ? html`<span data-testid="done">Done</span>` : null}
            ${state !== "done"
              ? html`<button data-testid="pause" @click=${() => togglePause(item.id)}>${state === "running" ? "Pause" : "Resume"}</button>`
              : null}
            <button data-testid="up" @click=${() => move(item.id, -1)}>Up</button>
            <button data-testid="down" @click=${() => move(item.id, 1)}>Down</button>
            <button data-testid="remove" @click=${() => remove(item.id)}>Remove</button>
          </li>`;
        })}
      </ul>

      ${removed.last && now < removed.last.until
        ? html`<button data-testid="undo-remove" @click=${undoRemove}>Undo remove</button>`
        : null}
    `;
  }
}
KitchenTimers.define("kitchen-timers");

document.querySelector("#app")!.append(document.createElement("kitchen-timers"));
