import { say, defineLine } from "./say.js";
export const html = () => say('import { html } from "jods/html"', "there is no jods/web");
export const define = (name) => say(defineLine(name), "there is no jods/web"), defineComponent = define, component = define;
