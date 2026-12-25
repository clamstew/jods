import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { persist } from "jods/persist/local";

type Timer = {
  id: string;
  name: string;
  // Milliseconds left while paused or done (0 when done).
  ms: number;
  // Absolute end time while running, otherwise null.
  endAt: number | null;
};

type Removed = { timer: Timer; index: number; until: number };

const UNDO_MS = 5000;

// Saved and shared state. Only `state` is saved.
const state = store({ timers: [] as Timer[] });

// The form for a new timer.
const form = store({ name: "", minutes: "" });

// Removal undo, and the clock that redraws the page.
const ui = store({ removed: null as Removed | null });
const clock = store({ now: Date.now() });

function isTimer(x: any): boolean {
  return (
    typeof x?.id === "string" &&
    typeof x?.name === "string" &&
    Number.isFinite(x?.ms) &&
    x.ms >= 0 &&
    (x.endAt === null || Number.isFinite(x.endAt))
  );
}

persist(state, "kitchen-timers", {
  validate: (data: any) => {
    if (!Array.isArray(data?.timers) || !data.timers.every(isTimer)) return false;
    const ids = new Set(data.timers.map((t: Timer) => t.id));
    return ids.size === data.timers.length;
  },
});

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function copyTimer(t: Timer): Timer {
  return { id: t.id, name: t.name, ms: t.ms, endAt: t.endAt };
}

// Time left in ms, from the real clock while running.
function left(t: Timer, now: number): number {
  return t.endAt === null ? t.ms : Math.max(0, t.endAt - now);
}

// "12:05", "0:09". Rounds up, so 0:00 only shows when nothing is left.
function fmt(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const val = (e: Event) => (e.target as HTMLInputElement).value;

function start() {
  const name = form.name.trim();
  const minutes = Number(form.minutes.trim());
  if (name === "" || !Number.isFinite(minutes) || !(minutes > 0)) return;
  const ms = Math.max(1, Math.round(minutes * 60000));
  const now = Date.now();
  if (!Number.isSafeInteger(now + ms)) return;
  state.timers.push({ id: newId(), name, ms, endAt: now + ms });
  form.name = "";
  form.minutes = "";
}

function togglePause(id: string) {
  const t = state.timers.find((x) => x.id === id);
  if (!t) return;
  const now = Date.now();
  if (t.endAt !== null) {
    t.ms = Math.max(0, t.endAt - now);
    t.endAt = null;
  } else if (t.ms > 0) {
    t.endAt = now + t.ms;
  }
}

function move(id: string, delta: number) {
  const i = state.timers.findIndex((x) => x.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= state.timers.length) return;
  const [t] = state.timers.splice(i, 1);
  state.timers.splice(j, 0, copyTimer(t));
}

function removeTimer(id: string) {
  const index = state.timers.findIndex((x) => x.id === id);
  if (index < 0) return;
  const t = state.timers[index];
  ui.removed = { timer: copyTimer(t), index, until: Date.now() + UNDO_MS };
  state.timers.splice(index, 1);
}

function undoRemove() {
  const r = ui.removed;
  if (!r || Date.now() >= r.until) return;
  const at = Math.min(r.index, state.timers.length);
  state.timers.splice(at, 0, copyTimer(r.timer));
  ui.removed = null;
}

// Runs every 250 ms: marks running timers that reached 0 as done, and redraws.
function tick() {
  const now = Date.now();
  clock.now = now;
  for (const t of state.timers) {
    if (t.endAt !== null && t.endAt <= now) {
      t.ms = 0;
      t.endAt = null;
    }
  }
  if (ui.removed && now >= ui.removed.until) ui.removed = null;
}
setInterval(tick, 250);

class KitchenTimers extends JodsElement {
  render() {
    clock.now; // redraw on every tick
    const now = Date.now();

    let nextName = "";
    let nextLeft = 0;
    let hasNext = false;
    for (const t of state.timers) {
      const l = left(t, now);
      if (t.endAt !== null && l > 0 && (!hasNext || l < nextLeft)) {
        hasNext = true;
        nextLeft = l;
        nextName = t.name;
      }
    }

    const r = ui.removed;

    return html`
      <h1>Kitchen timers</h1>
      <form @submit=${(e: Event) => { e.preventDefault(); start(); }}>
        <input
          data-testid="new-name"
          placeholder="Name"
          .value=${form.name}
          @input=${(e: Event) => (form.name = val(e))}
        />
        <input
          data-testid="new-minutes"
          placeholder="Minutes"
          inputmode="decimal"
          .value=${form.minutes}
          @input=${(e: Event) => (form.minutes = val(e))}
        />
        <button type="submit" data-testid="start">Start</button>
      </form>

      <p data-testid="next">
        ${hasNext ? `Next: ${nextName} in ${fmt(nextLeft)}` : "Nothing is running"}
      </p>

      <ol>
        ${state.timers.map((t) => {
          const l = left(t, now);
          const done = l === 0;
          const running = t.endAt !== null;
          return html`<li key=${t.id} data-testid="timer">
            <input
              data-testid="name"
              .value=${t.name}
              @input=${(e: Event) => (t.name = val(e))}
            />
            <span data-testid="time-left">${fmt(l)}</span>
            ${done ? html`<span data-testid="done">Done</span>` : null}
            ${done
              ? null
              : html`<button data-testid="pause" @click=${() => togglePause(t.id)}>
                  ${running ? "Pause" : "Resume"}
                </button>`}
            <button data-testid="up" @click=${() => move(t.id, -1)}>Up</button>
            <button data-testid="down" @click=${() => move(t.id, 1)}>Down</button>
            <button data-testid="remove" @click=${() => removeTimer(t.id)}>Remove</button>
          </li>`;
        })}
      </ol>

      ${r && now < r.until
        ? html`<button data-testid="undo-remove" @click=${undoRemove}>Undo remove</button>`
        : null}
    `;
  }
}
KitchenTimers.define("kitchen-timers");

document.querySelector("#app")!.append(document.createElement("kitchen-timers"));
