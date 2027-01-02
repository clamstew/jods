import { store } from "jods";
import { JodsElement } from "jods/element";
import { h } from "jods/h";

const page = store({ title: "Hello" });

class MyApp extends JodsElement {
  heading = h("h1");
  build(root: ParentNode) {
    root.append(this.heading);
  }
  render() {
    this.heading.textContent = page.title;
  }
}
MyApp.define("my-app");

document.querySelector("#app")!.append(document.createElement("my-app"));
