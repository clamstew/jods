import { Component, h } from "@stencil/core";
import { state } from "./state";

@Component({ tag: "todo-count", shadow: true })
export class TodoCount {
  render() {
    return <b>{state.todos.filter((todo) => !todo.done).length} left</b>;
  }
}
