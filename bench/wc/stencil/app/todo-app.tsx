import { Component, Host, State, h } from "@stencil/core";
import {
  add,
  changes,
  remaining,
  remove,
  toggle,
  update,
  visible,
} from "./todos";

@Component({ tag: "todo-app", shadow: true })
export class TodoApp {
  @State() version = 0;
  refresh = () => this.version++;

  connectedCallback() {
    changes.addEventListener("change", this.refresh);
  }

  disconnectedCallback() {
    changes.removeEventListener("change", this.refresh);
  }

  render() {
    return (
      <Host>
        <form onSubmit={add}>
          <input name="text" />
          <button>Add</button>
        </form>
        <nav>
          {["all", "active", "done"].map((filter) => (
            <button key={filter} onClick={() => update({ filter })}>
              {filter}
            </button>
          ))}
        </nav>
        <ul>
          {visible().map((item) => (
            <li key={item.id}>
              <input
                type="checkbox"
                checked={item.done}
                onChange={() => toggle(item.id)}
              />
              <span>{item.text}</span>
              <button onClick={() => remove(item.id)}>Remove</button>
            </li>
          ))}
        </ul>
        <p>{remaining()} left</p>
      </Host>
    );
  }
}
