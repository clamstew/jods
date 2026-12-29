import { Component, State, h } from "@stencil/core";

@Component({ tag: "my-counter", shadow: true })
export class MyCounter {
  @State() count: number = 0;

  private inc = () => {
    this.count = this.count + 1;
  };

  render() {
    return (
      <button onClick={this.inc}>
        + <b>{this.count}</b>
      </button>
    );
  }
}
