import { render } from "preact";
import { useState } from "preact/hooks";
import {
  format, held, move, next, pauseOrResume, pauseOrResumeAll, plus, remove, removed, rename, sort,
  start, timeLeft, timers, undoRemove,
  type Timer,
} from "./state";

function Row({ timer }: { timer: Timer }) {
  const left = timeLeft(timer);
  return (
    <li data-testid="timer">
      <input
        aria-label="Name"
        data-testid="name"
        value={timer.name}
        onInput={(event) => rename(timer.id, event.currentTarget.value)}
      />
      <span data-testid="time-left">{format(left)}</span>
      {left > 0 ? (
        <button data-testid="pause" onClick={() => pauseOrResume(timer)}>
          {timer.endsAt === null ? "Resume" : "Pause"}
        </button>
      ) : (
        <strong data-testid="done">Done</strong>
      )}
      <button data-testid="plus" onClick={() => plus(timer)}>+1 minute</button>
      <button data-testid="up" onClick={() => move(timer.id, -1)}>Up</button>
      <button data-testid="down" onClick={() => move(timer.id, 1)}>Down</button>
      <button data-testid="remove" onClick={() => remove(timer)}>Remove</button>
    </li>
  );
}

function NewTimer() {
  const [name, setName] = useState("");
  const [minutes, setMinutes] = useState("");

  function submit(event: Event) {
    event.preventDefault();
    if (!name.trim() || !(Number(minutes) > 0)) return;
    start(name.trim(), Number(minutes));
    setName("");
    setMinutes("");
  }

  return (
    <form onSubmit={submit}>
      <input
        aria-label="Name"
        data-testid="new-name"
        value={name}
        onInput={(event) => setName(event.currentTarget.value)}
      />
      <input
        type="number"
        step="any"
        aria-label="Minutes"
        data-testid="new-minutes"
        value={minutes}
        onInput={(event) => setMinutes(event.currentTarget.value)}
      />
      <button data-testid="start">Start</button>
    </form>
  );
}

function App() {
  const first = next.value;
  return (
    <main>
      <h1>Kitchen timers</h1>
      <NewTimer />
      <p data-testid="next">
        {first ? `Next: ${first.name} in ${format(timeLeft(first))}` : "Nothing is running"}
      </p>
      <button data-testid="pause-all" disabled={!first && !held.value} onClick={pauseOrResumeAll}>
        {!first && held.value ? "Resume all" : "Pause all"}
      </button>
      <button data-testid="sort" onClick={sort}>Sort</button>
      {removed.value && (
        <button data-testid="undo-remove" onClick={undoRemove}>
          Undo: remove {removed.value.timer.name}
        </button>
      )}
      <ul>
        {timers.value.map((timer) => (
          <Row key={timer.id} timer={timer} />
        ))}
      </ul>
    </main>
  );
}

render(<App />, document.querySelector("#app")!);
