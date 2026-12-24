import { store } from "jods"; import { html, render } from "jods/html";
import { getCurrentSubscriber, setCurrentSubscriber } from "../../../../src/core/store/subscriber-bag";
/** Runs `fn` again, once, in a microtask, after something it read changed. Returns a stop. */
export const watch = (fn) => {
  let queued, stopped;
  const forget = () => { for (const set of again._fx || []) set.delete(again); again._fx = 0; };
  const run = () => {
    if (stopped) return;
    const outer = getCurrentSubscriber(); forget(); setCurrentSubscriber(again); queued = 1; // a write while drawing does not loop
    try { fn(); } catch (e) { console.error(e); } finally { setCurrentSubscriber(outer); queued = 0; }
  };
  const again = () => { if (!queued) { queued = 1; queueMicrotask(run); } };
  again._j = 1; run();
  return () => { stopped = 1; forget(); };
};
/** State, component and drawing in one. An object is one state for the page; a function makes one state per element. */
export const app = (name, state, draw) => {
  const shared = typeof state == "function" ? 0 : store(state);
  customElements.define(name, class extends HTMLElement {
    connectedCallback() { const s = (this.state ||= shared || store(state(this))); this.stop = watch(() => render(this, draw(s, this))); }
    disconnectedCallback() { this.stop(); }
  });
  return shared;
};
export { html, store };
