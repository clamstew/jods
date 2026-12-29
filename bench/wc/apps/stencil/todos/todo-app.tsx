import { Component, Host, State, h } from "@stencil/core";
import { add, components, remove, set, state, toggle } from "./state";

@Component({ tag: "todo-app", shadow: true })
export class TodoApp {
  @State() now = state;

  connectedCallback() {
    components.add(this);
  }
  disconnectedCallback() {
    components.delete(this);
  }

  private submit = (event: Event) => {
    event.preventDefault();
    const field = (event.target as HTMLFormElement).elements.namedItem("text") as HTMLInputElement;
    const text = field.value.trim();
    if (text) add(text);
    field.value = "";
  };

  render() {
    const { todos, filter } = this.now;
    const shown = todos.filter((todo) => filter === "all" || todo.done === (filter === "done"));
    return (
      <Host>
        <form onSubmit={this.submit}>
          <input name="text" />
          <button>Add</button>
        </form>
        <nav>
          {["all", "active", "done"].map((name) => (
            <button class={name === filter ? "on" : ""} onClick={() => set({ filter: name })}>
              {name}
            </button>
          ))}
        </nav>
        <ul>
          {shown.map((todo) => (
            <li key={todo.id} class={todo.done ? "done" : ""}>
              <input type="checkbox" checked={todo.done} onChange={() => toggle(todo.id)} />
              <span>{todo.text}</span>
              <button onClick={() => remove(todo.id)}>×</button>
            </li>
          ))}
        </ul>
      </Host>
    );
  }
}
