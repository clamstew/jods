import { Component, State, h, Host } from "@stencil/core";
import { bus } from "./state";

@Component({ tag: "todo-app", shadow: true })
export class TodoApp {
  @State() tick: number = 0;
  private unsub?: () => void;

  connectedCallback() {
    this.unsub = bus.subscribe(() => {
      this.tick = this.tick + 1;
    });
  }

  disconnectedCallback() {
    this.unsub?.();
  }

  private onSubmit = (e: Event) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const input = form.querySelector("input") as HTMLInputElement;
    bus.add(input.value);
    input.value = "";
  };

  render() {
    void this.tick;
    return (
      <Host>
        <form onSubmit={this.onSubmit}>
          <input name="text" placeholder="What needs doing?" />
          <button type="submit">Add</button>
        </form>
        <div>
          <button onClick={() => bus.setFilter("all")}>All</button>
          <button onClick={() => bus.setFilter("active")}>Active</button>
          <button onClick={() => bus.setFilter("completed")}>Completed</button>
        </div>
        <ul>
          {bus.visible().map((t) => (
            <li key={t.id}>
              <label>
                <input
                  type="checkbox"
                  checked={t.done}
                  onChange={() => bus.toggle(t.id)}
                />
                {t.text}
              </label>
              <button onClick={() => bus.remove(t.id)}>Remove</button>
            </li>
          ))}
        </ul>
        <p>{bus.remaining()} left</p>
      </Host>
    );
  }
}
