import { Component, State, h } from "@stencil/core";

@Component({ tag: "my-counter", shadow: true })
export class MyCounter {
  @State() count = 0;

  render() {
    return <button onClick={() => this.count++}>{this.count}</button>;
  }
}
