import { Component, Host, State, h } from "@stencil/core";

@Component({ tag: "my-counter", shadow: true })
export class MyCounter {
  @State() count = 0;

  render() {
    return (
      <Host>
        <button onClick={() => this.count++}>+</button>
        <b>{this.count}</b>
      </Host>
    );
  }
}
