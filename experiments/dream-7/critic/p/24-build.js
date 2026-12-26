// build() with jods/h (docs/docs/api-reference.md: "Coding agents should default to jods/h")
import { store } from "jods";
import { JodsElement } from "jods/element";
import { h } from "jods/h";
const s = store({ count: 1 });
class X extends JodsElement {
  build(root) { this.out = h("b", null); root.append(h("button", { onclick: () => s.count++ }, "+"), this.out); }
  render() { this.out.textContent = String(s.count); }
}
X.define("x-app"); app.append(document.createElement("x-app"));
/*play
await page.click("button", { timeout: 1000 }).catch(() => say("no button")); await sleep(30); say("page:", await text());
*/
