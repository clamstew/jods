import { both, end } from "./br.mjs";
const raf = async ({ store, html, JodsElement, tick }) => {
  const s = store({ list: [{ id: 1, name: "A", price: 1 }] });
  let renders = 0, updates = 0;
  class T extends JodsElement {
    update() { updates++; this.frame ||= requestAnimationFrame(() => { this.frame = 0; super.update(); }); }
    render() { renders++; return html`${s.list.map(x => html`<p key=${x.id}>${x.name} ${x.price}</p>`)}`; }
  }
  T.define("stock-table");
  const el = document.createElement("stock-table"); document.body.append(el);
  const log = [];
  for (let i = 0; i < 5; i++) { s.list[0].price++; await tick(); }
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 20)));
  log.push(renders, updates, el.textContent);
  s.list[0].price++; await new Promise(r => requestAnimationFrame(() => setTimeout(r, 20)));
  log.push(renders, updates, el.textContent);
  return log;
};
await both("raf recipe, development build", raf, { dev: true });
await both("raf recipe, published build", raf);
end();
