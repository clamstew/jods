import { lazy } from "../lazy.js";
import { store } from "jods"; import { JodsElement } from "jods/element"; import { html } from "jods/html";
const nav = store({ page: "packing" });
class MyApp extends JodsElement { render() { return html`<nav>${["packing", "orders", "timers"].map((p) => html`<button @click=${() => (nav.page = p)}>${p}</button>`)}</nav>
  ${nav.page === "packing" ? html`<packing-list></packing-list>` : nav.page === "orders" ? html`<order-page></order-page>` : html`<kitchen-timers></kitchen-timers>`}`; } }
MyApp.define("my-app");
lazy({ "packing-list": () => import("./packing/main"), "order-page": () => import("./orders/main"), "kitchen-timers": () => import("./timers/main") });
