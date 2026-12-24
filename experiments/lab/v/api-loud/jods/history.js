import { history as real, History } from "../../../../../src/history/index.ts"; import { dev, say } from "./say.js";
if (dev) { History.prototype.undo = () => say("past.back()"); History.prototype.redo = () => say("past.forward()"); }
export { real as history, History };
