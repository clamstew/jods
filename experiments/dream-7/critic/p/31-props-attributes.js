// Attributes that are empty, not a number, or missing for a boolean that is true
import { JodsElement } from "jods/element";
import { html } from "jods/html";
class X extends JodsElement { static props = { size: 40, open: true }; render({ size, open }) { return html`[${size} ${open}] `; } }
X.define("x-app"); app.innerHTML = '<x-app size=""></x-app><x-app size="big"></x-app><x-app size="5" open></x-app>';
