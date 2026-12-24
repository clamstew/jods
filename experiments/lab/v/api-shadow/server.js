import { toString } from "../api-wake/server.js";
/** The element with its shadow root, and its state. `<` is written as \u003c, so text in the state cannot end the script. */
export const page = (name, state, draw, id = name + "-state") => `<${name} state="${id}"><template shadowrootmode="open"><!--[-->${toString(draw(state))}<!--]--></template></${name}><script type="application/json" id="${id}">${JSON.stringify(state).replace(/</g, "\\u003c")}</script>`;
