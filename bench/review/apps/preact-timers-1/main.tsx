import { render } from "preact";
import { useState } from "preact/hooks";
import {
  addTimer,
  formatTime,
  move,
  nextTimer,
  now,
  remainingOf,
  remove,
  removed,
  rename,
  timers,
  togglePause,
  undoRemove,
  type Timer,
} from "./store";

function TimerRow({
  timer,
  index,
  count,
  at,
}: {
  timer: Timer;
  index: number;
  count: number;
  at: number;
}) {
  return (
    <li data-testid="timer" class={`timer ${timer.status}`}>
      <input
        data-testid="name"
        value={timer.name}
        onInput={(event) => rename(timer.id, event.currentTarget.value)}
      />
      <span data-testid="time-left">{formatTime(remainingOf(timer, at))}</span>
      {timer.status === "done" && <span data-testid="done">Done</span>}
      {timer.status !== "done" && (
        <button data-testid="pause" type="button" onClick={() => togglePause(timer.id)}>
          {timer.status === "running" ? "Pause" : "Resume"}
        </button>
      )}
      <button
        data-testid="up"
        type="button"
        disabled={index === 0}
        onClick={() => move(timer.id, -1)}
      >
        Up
      </button>
      <button
        data-testid="down"
        type="button"
        disabled={index === count - 1}
        onClick={() => move(timer.id, 1)}
      >
        Down
      </button>
      <button data-testid="remove" type="button" onClick={() => remove(timer.id)}>
        Remove
      </button>
    </li>
  );
}

function App() {
  const at = now.value; // redraw on every clock tick
  const list = timers.value;
  const next = nextTimer.value;
  const undo = removed.value;

  const [newName, setNewName] = useState("");
  const [newMinutes, setNewMinutes] = useState("");

  function submit(event: Event) {
    event.preventDefault();
    if (addTimer(newName, Number(newMinutes.trim()))) {
      setNewName("");
      setNewMinutes("");
    }
  }

  return (
    <main>
      <h1>Kitchen timers</h1>

      <form onSubmit={submit}>
        <label>
          Name{" "}
          <input
            data-testid="new-name"
            type="text"
            value={newName}
            onInput={(event) => setNewName(event.currentTarget.value)}
          />
        </label>{" "}
        <label>
          Minutes{" "}
          <input
            data-testid="new-minutes"
            type="text"
            inputMode="decimal"
            value={newMinutes}
            onInput={(event) => setNewMinutes(event.currentTarget.value)}
          />
        </label>{" "}
        <button data-testid="start" type="submit">
          Start
        </button>
      </form>

      <p data-testid="next">
        {next ? `Next: ${next.name} in ${formatTime(remainingOf(next, at))}` : "Nothing is running"}
      </p>

      <ul class="timers">
        {list.map((timer, index) => (
          <TimerRow key={timer.id} timer={timer} index={index} count={list.length} at={at} />
        ))}
      </ul>

      {undo && (
        <p>
          <button data-testid="undo-remove" type="button" onClick={undoRemove}>
            Undo remove
          </button>
        </p>
      )}
    </main>
  );
}

render(<App />, document.querySelector("#app")!);
