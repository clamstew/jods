import { Component, State, h } from "@stencil/core";
import { changes, remaining } from "./todos";

@Component({ tag: "todo-count", shadow: true })
export class TodoCount {
  @State() version = 0;
  refresh = () => this.version++;

  connectedCallback() {
    changes.addEventListener("change", this.refresh);
  }

  disconnectedCallback() {
    changes.removeEventListener("change", this.refresh);
  }

  render() {
    return <span>{remaining()} left</span>;
  }
}
