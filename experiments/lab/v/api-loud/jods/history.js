import { history as real, History } from "../../../../../src/history/index.ts"; import { say } from "./say.js";
if (process.env.NODE_ENV !== "production") { History.prototype.undo = () => say("past.back()"); History.prototype.redo = () => say("past.forward()"); }
export { real as history, History };
