import { Component, State, h } from "@stencil/core";
import { components, state } from "./state";

@Component({ tag: "todo-count", shadow: true })
export class TodoCount {
  @State() now = state;

  connectedCallback() {
    components.add(this);
  }
  disconnectedCallback() {
    components.delete(this);
  }
  render() {
    return <b>{this.now.todos.filter((todo) => !todo.done).length} left</b>;
  }
}
