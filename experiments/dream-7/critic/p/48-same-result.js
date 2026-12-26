// computed() that gives the same answer again: does the page draw? 500 rows read "is anything selected"
import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
const s = store({ count: 5 }), many = computed(() => s.count > 3); let draws = 0;
class X extends JodsElement { render() { draws++; return html`${many() ? "many" : "few"}`; } }
X.define("x-app"); app.innerHTML = "<x-app></x-app>".repeat(500); draws = 0;
for (let i = 0; i < 10; i++) { s.count++; await new Promise((r) => setTimeout(r)); }
app.textContent = ""; console.log("drawn", draws, "times for 10 changes that nobody can see");
