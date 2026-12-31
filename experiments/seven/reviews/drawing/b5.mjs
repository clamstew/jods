import { both, end } from "./br.mjs";
await both("hint: a subscriber that changes what it reads (dev)", async ({ store, onUpdate, tick }) => {
  const s = store({ n: 0 });
  onUpdate(s, () => { s.n = s.n + 1; });
  await tick();
  return s.n;
}, { dev: true });
await both("raf twice + hint in render", async ({ store, html, JodsElement, tick }) => {
  const s = store({ n: 0 });
  class T extends JodsElement { render() { s.n++; return html`${s.n}`; } }
  T.define("x-t"); document.body.append(document.createElement("x-t"));
  await tick();
  return s.n;
}, { dev: true });
end();
