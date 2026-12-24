import { computed as real, onUpdate as update } from "../../../../../src/index.ts"; import { say, isStore, persistLine, defineLine } from "./say.js";
export { store, isComputed, diff, json } from "../../../../../src/index.ts";
export const computed = process.env.NODE_ENV === "production" ? real : (fn) => Object.defineProperty(real(fn), "value", { get() { say("left() for a computed on its own, or store.left = computed(...) and then store.left", "a computed has no .value"); } });
export const onUpdate = process.env.NODE_ENV === "production" ? update : (s, fn) => { if (!isStore(s)) say("onUpdate(store, (state) => { ... })"); return update(s, fn); };
export const persist = (key) => say(persistLine(typeof key == "string" ? key : undefined));
export const history = () => say('import { history } from "jods/history"; const past = history(store)');
export const html = () => say('import { html } from "jods/html"');
export const define = (name) => say(defineLine(name)), defineComponent = define, component = define;
export const sync = () => say('import { sync } from "jods/sync"; sync(new BroadcastChannel("my-app"), store)');
