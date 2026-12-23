// Sets up jsdom globals so html.ts can run in Node.
import { JSDOM } from "jsdom";
const dom = new JSDOM("<!doctype html><body></body>");
const g = globalThis as any;
g.window = dom.window;
for (const k of ["document", "Node", "HTMLElement", "customElements", "Event", "Comment", "Text"]) g[k] = (dom.window as any)[k];
export const window = dom.window;
