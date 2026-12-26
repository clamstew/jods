// A computed value fails until the data is there (faq.md#nothing-shows: "It fails on data that is not there yet")
import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
const page = store({ user: null });
const name = computed(() => page.user.name.toUpperCase());
class X extends JodsElement { render() { let n; try { n = name(); } catch { n = "Loading"; } return html`<p>${n}</p>`; } }
X.define("x-app"); app.append(document.createElement("x-app"));
setTimeout(() => { page.user = { name: "Ann" }; }, 20);
