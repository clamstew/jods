import { Component, State, h } from "@stencil/core";
import { bus } from "./state";

@Component({ tag: "todo-count", shadow: true })
export class TodoCount {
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

  render() {
    void this.tick;
    return <span>{bus.remaining()} left</span>;
  }
}
